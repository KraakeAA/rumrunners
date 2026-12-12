"use client";

import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import { useGame } from "@/components/GameContext";
import { FELTS, useFelt } from "@/components/FeltPicker";
import PlayingCard, { CARD_BACK_SRC, cardSrc } from "@/components/PlayingCard";
import { commas } from "@/lib/commas";

type Lobby = {
  rooms: { id: string; name: string; bigBlind: number; smallBlind: number; minBuyIn: number; maxBuyIn: number; seated: number; mine: boolean; here: boolean }[];
  here: string | null;
  blinds: number[];
};

type Legal = { toCall: number; canCheck: boolean; canRaise: boolean; minRaiseTo: number; maxRaiseTo: number };
type Seat = {
  index: number;
  name: string;
  stack: number;
  bet: number;
  folded: boolean;
  allIn: boolean;
  sittingOut: boolean;
  inHand: boolean;
  isButton: boolean;
  isMe: boolean;
  toAct: boolean;
  hole: number[] | null;
  hasCards: boolean;
};
type Result = {
  handNo: number;
  pot: number;
  rake: number;
  winners: { seat: number; name: string; amount: number; label: string | null }[];
};
type TableData = {
  handNo: number;
  stage: "waiting" | "preflop" | "flop" | "turn" | "river";
  board: number[];
  pot: number;
  currentBet: number;
  seats: (Seat | null)[];
  legal: Legal | null;
  lastResult: Result | null;
  rev: number;
  clockMsLeft: number | null;
  nextHandInMs: number | null;
  mySeat: number;
};
type RoomInfo = { id: string; name: string; bigBlind: number; smallBlind: number; minBuyIn: number; maxBuyIn: number };
type Snapshot = { room: RoomInfo; table: TableData; cash: number };

const bar: CSSProperties = {
  padding: "4px 8px",
  textAlign: "center",
  fontFamily: "Arial, sans-serif",
  fontWeight: 700,
  fontSize: 15,
  color: "#fff",
  background: "linear-gradient(180deg,#8a7038,#4d3d1c)",
  border: "1px solid #6b5d3a",
  borderBottom: "1px solid #b0904a"
};
const panel: CSSProperties = { background: "#1a1f1c", border: "1px solid #3d4a41", borderTop: 0, padding: 8, color: "#f1e8d3", fontSize: 13 };
const input: CSSProperties = { background: "#fff", color: "#111", border: 0, borderRadius: 8, padding: "5px 8px", fontSize: 16, minWidth: 0 };
const btn: CSSProperties = {
  border: 0,
  borderRadius: 8,
  padding: "5px 12px",
  fontSize: 13,
  fontWeight: 700,
  color: "#fff",
  background: "linear-gradient(180deg,#8a7038,#4d3d1c)",
  cursor: "pointer"
};

const gbp = (n: number) => "£" + Math.round(n).toLocaleString("en-GB");
// Short form for the small seats: 1.5k, 2m, 1b.
function short(n: number): string {
  const a = Math.abs(n);
  const f = (v: number, s: string) => (v >= 100 ? Math.round(v) : Math.round(v * 10) / 10) + s;
  if (a >= 1e9) return "£" + f(n / 1e9, "b");
  if (a >= 1e6) return "£" + f(n / 1e6, "m");
  if (a >= 1e4) return "£" + f(n / 1e3, "k");
  return "£" + Math.round(n).toLocaleString("en-GB");
}

const SUIT_SYMBOLS = ["♠", "♥", "♦", "♣"];
const RANK_LETTERS = ["", "", "2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K", "A"];

function Card({ c, w }: { c: number | null; w: number }) {
  const h = Math.round(w * 1.4);
  if (c === null) {
    return (
      <PlayingCard src={CARD_BACK_SRC} style={{ position: "relative", width: w, height: h, borderRadius: 3, background: "#7a1f2b", border: "1px solid #d9c9a0", flexShrink: 0 }} />
    );
  }
  const rank = (c % 13) + 2;
  const suit = Math.floor(c / 13);
  const red = suit === 1 || suit === 2;
  return (
    <PlayingCard
      src={cardSrc(rank === 14 ? 1 : rank, suit)}
      style={{ position: "relative", width: w, height: h, borderRadius: 3, background: "#fff", flexShrink: 0, color: red ? "#c0202a" : "#111", fontWeight: 700, fontSize: Math.round(w * 0.5), textAlign: "center", lineHeight: 1.1, paddingTop: 2 }}
    >
      {RANK_LETTERS[rank]}
      <br />
      {SUIT_SYMBOLS[suit]}
    </PlayingCard>
  );
}

// Where each seat sits on the screen, counting round from the bottom centre (that is always you).
const SPOTS: [number, number][] = [
  [50, 88],
  [20, 79],
  [10, 58],
  [12, 34],
  [30, 13],
  [70, 13],
  [88, 34],
  [90, 58],
  [80, 79]
];

async function call(url: string, body?: unknown) {
  const res = await fetch(url, body === undefined ? { cache: "no-store" } : { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const data = await res.json().catch(() => ({}));
  return { ok: res.ok, status: res.status, data };
}

export default function PokerRooms() {
  const [lobby, setLobby] = useState<Lobby | null>(null);
  const [roomId, setRoomId] = useState<string | null>(null);
  const [msg, setMsg] = useState("");
  const [name, setName] = useState("");
  const [bb, setBb] = useState(100);
  const [busy, setBusy] = useState(false);
  const { setMoney } = useGame();
  const entered = useRef(false);

  const load = useCallback(async () => {
    const r = await call("/api/poker");
    if (!r.ok) return;
    const d = r.data as Lobby;
    setLobby(d);
    // Coming back to the page puts you straight back at the table you are sitting at.
    if (!entered.current && d.here) {
      entered.current = true;
      setRoomId(d.here);
    }
  }, []);

  useEffect(() => {
    if (roomId) return;
    load();
    const t = setInterval(() => {
      if (!document.hidden) load();
    }, 5000);
    return () => clearInterval(t);
  }, [roomId, load]);

  async function create() {
    setBusy(true);
    setMsg("");
    const r = await call("/api/poker", { name, bigBlind: bb });
    setBusy(false);
    if (!r.ok) return setMsg(String(r.data.error ?? "Could not open the room."));
    setName("");
    setRoomId(String(r.data.id));
  }

  if (roomId) {
    return (
      <PokerTable
        id={roomId}
        onCash={setMoney}
        onExit={() => {
          entered.current = true;
          setRoomId(null);
        }}
      />
    );
  }

  return (
    <div style={{ fontFamily: "Arial, sans-serif" }}>
      <div style={bar}>Poker Rooms</div>
      <div style={panel}>
        <div style={{ opacity: 0.8, marginBottom: 6 }}>No-limit Texas Hold&apos;em. Nine seats. You play with your cash on hand. The house takes 3% of pots that see a flop.</div>
        {msg && <div style={{ color: "#ff9d8f", marginBottom: 6 }}>{msg}</div>}
        {!lobby && <div>Loading…</div>}
        {lobby && lobby.rooms.length === 0 && <div style={{ opacity: 0.7 }}>No rooms are open. Open one below.</div>}
        {lobby?.rooms.map((r) => (
          <div key={r.id} style={{ display: "flex", alignItems: "center", gap: 8, padding: "6px 0", borderTop: "1px solid #2c362f" }}>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontWeight: 700, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{r.name}</div>
              <div style={{ fontSize: 12, opacity: 0.8 }}>
                Blinds {short(r.smallBlind)}/{short(r.bigBlind)} · buy-in {short(r.minBuyIn)}–{short(r.maxBuyIn)} · {r.seated}/9 seated
              </div>
            </div>
            <button style={btn} onClick={() => setRoomId(r.id)}>
              {r.here ? "Return" : "View"}
            </button>
          </div>
        ))}
      </div>

      <div style={{ ...bar, marginTop: 8 }}>Open a room</div>
      <div style={{ ...panel, display: "grid", gap: 6 }}>
        <input value={name} onChange={(e) => setName(e.target.value)} maxLength={24} placeholder="Room name" style={input} />
        <select value={bb} onChange={(e) => setBb(Number(e.target.value))} style={input}>
          {(lobby?.blinds ?? [100]).map((b) => (
            <option key={b} value={b}>
              Blinds {short(b / 2)} / {short(b)} · buy-in {short(b * 20)} to {short(b * 100)}
            </option>
          ))}
        </select>
        <button style={{ ...btn, opacity: busy || name.trim().length < 3 ? 0.6 : 1 }} disabled={busy || name.trim().length < 3} onClick={create}>
          Open room
        </button>
      </div>
    </div>
  );
}

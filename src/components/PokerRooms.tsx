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
function PokerTable({ id, onExit, onCash }: { id: string; onExit: () => void; onCash: (n: number) => void }) {
  const [snap, setSnap] = useState<Snapshot | null>(null);
  const [error, setError] = useState("");
  const [closed, setClosed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [sitAt, setSitAt] = useState<number | null>(null);
  const [topUp, setTopUp] = useState(false);
  const [amount, setAmount] = useState("");
  const [raiseTo, setRaiseTo] = useState(0);
  const [now, setNow] = useState(() => Date.now());
  const [felt] = useFelt("poker");
  const rev = useRef(-1);
  const gotAt = useRef(Date.now());
  const stop = useRef(false);

  const take = useCallback(
    (s: Snapshot) => {
      rev.current = s.table.rev;
      gotAt.current = Date.now();
      setSnap(s);
      onCash(s.cash);
    },
    [onCash]
  );

  // Keep the table up to date while this screen is open.
  useEffect(() => {
    stop.current = false;
    let timer: ReturnType<typeof setTimeout>;
    async function poll() {
      if (stop.current) return;
      try {
        const r = await call(`/api/poker/${id}?v=${rev.current}`);
        if (r.status === 404) {
          setClosed(true);
          return;
        }
        if (r.ok) {
          const d = r.data;
          if (d.same) {
            gotAt.current = Date.now();
            setSnap((s) => (s ? { ...s, cash: d.cash, table: { ...s.table, clockMsLeft: d.clockMsLeft, nextHandInMs: d.nextHandInMs } } : s));
            onCash(d.cash);
          } else take(d as Snapshot);
        }
      } catch {
        /* a dropped connection just tries again */
      }
      timer = setTimeout(poll, document.hidden ? 5000 : 1200);
    }
    poll();
    return () => {
      stop.current = true;
      clearTimeout(timer);
    };
  }, [id, take, onCash]);

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(t);
  }, []);

  const legal = snap?.table.legal ?? null;
  const myTurn = !!snap && snap.table.mySeat >= 0 && snap.table.seats[snap.table.mySeat]?.toAct === true && !!legal;
  useEffect(() => {
    if (legal && myTurn) setRaiseTo(legal.minRaiseTo);
  }, [myTurn, legal?.minRaiseTo, legal?.maxRaiseTo, snap?.table.handNo, snap?.table.currentBet]); // eslint-disable-line react-hooks/exhaustive-deps

  async function send(body: unknown) {
    setBusy(true);
    setError("");
    const r = await call(`/api/poker/${id}`, body);
    setBusy(false);
    if (!r.ok) {
      setError(String(r.data.error ?? "That did not work."));
      if (r.status === 404) setClosed(true);
      return false;
    }
    take(r.data as Snapshot);
    return true;
  }

  if (closed) {
    return (
      <div>
        <div style={bar}>Poker</div>
        <div style={panel}>
          That room has closed.{" "}
          <button style={btn} onClick={onExit}>
            Back to the rooms
          </button>
        </div>
      </div>
    );
  }
  if (!snap) {
    return (
      <div>
        <div style={bar}>Poker</div>
        <div style={panel}>Loading…</div>
      </div>
    );
  }

  const { room, table: t } = snap;
  const me = t.mySeat >= 0 ? t.seats[t.mySeat] : null;
  const elapsed = now - gotAt.current;
  const clock = t.clockMsLeft === null ? null : Math.max(0, Math.ceil((t.clockMsLeft - elapsed) / 1000));
  const nextIn = t.nextHandInMs === null ? null : Math.max(0, Math.ceil((t.nextHandInMs - elapsed) / 1000));
  const feltColour = FELTS.find((f) => f.key === felt)?.swatch ?? "#1f6b3a";
  const rot = t.mySeat >= 0 ? t.mySeat : 0;
  const spot = (i: number) => SPOTS[(i - rot + 9) % 9];
  const seated = t.mySeat >= 0;
  const toCall = legal ? Math.min(legal.toCall, me?.stack ?? 0) : 0;
  const pot = t.stage === "waiting" ? 0 : t.pot;
  const res = t.stage === "waiting" ? t.lastResult : null;

  const sitMin = room.minBuyIn;
  const sitMax = room.maxBuyIn;
  const typed = Number(amount.replace(/[^0-9]/g, "")) || 0;
  const topMax = me ? Math.max(0, sitMax - me.stack) : 0;

  return (
    <div style={{ fontFamily: "Arial, sans-serif" }}>
      <div style={{ ...bar, display: "flex", justifyContent: "space-between", alignItems: "center", gap: 6 }}>
        <button style={{ ...btn, padding: "2px 8px", fontSize: 12 }} onClick={onExit}>
          ‹ Rooms
        </button>
        <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{room.name}</span>
        <span style={{ fontSize: 12, whiteSpace: "nowrap" }}>
          {short(room.smallBlind)}/{short(room.bigBlind)}
        </span>
      </div>

      <div style={{ position: "relative", height: 430, background: "#0f1411", borderLeft: "1px solid #3d4a41", borderRight: "1px solid #3d4a41", overflow: "hidden" }}>
        <div
          style={{
            position: "absolute",
            left: "9%",
            right: "9%",
            top: "6%",
            bottom: "8%",
            borderRadius: 999,
            background: `radial-gradient(ellipse at center, ${feltColour} 0%, #0c2314 130%)`,
            border: "5px solid #4a3a1c",
            boxShadow: "inset 0 0 30px rgba(0,0,0,.6)"
          }}
        />

        <div style={{ position: "absolute", left: 0, right: 0, top: "30%", textAlign: "center", color: "#f7efdb", fontSize: 12, fontWeight: 700 }}>
          {pot > 0 ? `Pot ${short(pot)}` : ""}
        </div>
        <div style={{ position: "absolute", left: 0, right: 0, top: "38%", display: "flex", justifyContent: "center", gap: 3 }}>
          {t.board.map((c, i) => (
            <Card key={i} c={c} w={32} />
          ))}
        </div>
        <div style={{ position: "absolute", left: 10, right: 10, top: "55%", textAlign: "center", color: "#f7efdb", fontSize: 12, lineHeight: 1.3 }}>
          {res ? (
            <>
              {res.winners.map((w, i) => (
                <div key={i} style={{ fontWeight: 700 }}>
                  {w.name} wins {short(w.amount)}
                  {w.label ? ` · ${w.label}` : ""}
                </div>
              ))}
            </>
          ) : t.stage === "waiting" ? (
            <span style={{ opacity: 0.85 }}>{nextIn !== null ? `Next hand in ${nextIn}s` : "Waiting for players"}</span>
          ) : null}
        </div>

        {t.seats.map((s, i) => {
          const [x, y] = spot(i);
          if (!s) {
            if (seated) return null;
            return (
              <button
                key={i}
                onClick={() => {
                  setSitAt(i);
                  setAmount(String(sitMin));
                }}
                style={{ position: "absolute", left: `${x}%`, top: `${y}%`, transform: "translate(-50%,-50%)", width: 44, height: 26, borderRadius: 13, border: "1px dashed #b0904a", background: "rgba(0,0,0,.35)", color: "#f7efdb", fontSize: 11, cursor: "pointer" }}
              >
                Sit
              </button>
            );
          }
          const mine = s.isMe;
          const cw = mine ? 30 : 20;
          return (
            <div key={i}>
              {s.bet > 0 && (
                <div
                  style={{
                    position: "absolute",
                    left: `${x + (50 - x) * 0.38}%`,
                    top: `${y + (46 - y) * 0.38}%`,
                    transform: "translate(-50%,-50%)",
                    background: "rgba(0,0,0,.55)",
                    color: "#f5d36a",
                    borderRadius: 10,
                    padding: "1px 6px",
                    fontSize: 11,
                    fontWeight: 700
                  }}
                >
                  {short(s.bet)}
                </div>
              )}
              <div style={{ position: "absolute", left: `${x}%`, top: `${y}%`, transform: "translate(-50%,-50%)", width: 72, textAlign: "center", opacity: s.folded || s.sittingOut ? 0.55 : 1 }}>
                <div style={{ display: "flex", justifyContent: "center", gap: 2, height: Math.round(cw * 1.4) - 8, marginBottom: -8, position: "relative", zIndex: 0 }}>
                  {s.hasCards && !s.folded ? (s.hole ? s.hole.map((c, k) => <Card key={k} c={c} w={cw} />) : [0, 1].map((k) => <Card key={k} c={null} w={cw} />)) : null}
                </div>
                <div
                  style={{
                    position: "relative",
                    zIndex: 1,
                    background: s.toAct ? "linear-gradient(180deg,#8a7038,#4d3d1c)" : "rgba(10,14,12,.92)",
                    border: `1px solid ${mine ? "#e0c070" : "#3d4a41"}`,
                    borderRadius: 8,
                    padding: "2px 3px",
                    color: "#fff",
                    lineHeight: 1.25
                  }}
                >
                  <div style={{ fontSize: 10, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{s.name}</div>
                  <div style={{ fontSize: 11, fontWeight: 700 }}>{s.allIn ? "All in" : s.sittingOut ? "Sitting out" : short(s.stack)}</div>
                  {s.toAct && clock !== null && <div style={{ fontSize: 10, color: "#ffe9a8" }}>{clock}s</div>}
                  {s.isButton && (
                    <div style={{ position: "absolute", top: -7, right: -7, width: 16, height: 16, borderRadius: 8, background: "#fff", color: "#111", fontSize: 10, fontWeight: 700, lineHeight: "16px" }}>D</div>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      <div style={{ ...panel, borderTop: "1px solid #3d4a41" }}>
        {error && <div style={{ color: "#ff9d8f", marginBottom: 6 }}>{error}</div>}

        {sitAt !== null && !seated && (
          <div style={{ display: "grid", gap: 6 }}>
            <div>
              Buy in at seat {sitAt + 1}: {gbp(sitMin)} to {gbp(sitMax)}. You have {gbp(snap.cash)}.
            </div>
            <input inputMode="numeric" value={commas(amount)} onChange={(e) => setAmount(e.target.value.replace(/[^0-9]/g, ""))} style={input} />
            <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
              <button style={btn} onClick={() => setAmount(String(sitMin))}>
                Min
              </button>
              <button style={btn} onClick={() => setAmount(String(Math.min(sitMax, Math.floor(snap.cash))))}>
                Max
              </button>
              <button style={{ ...btn, background: "linear-gradient(180deg,#3f7a4a,#245230)" }} disabled={busy || typed < sitMin} onClick={async () => (await send({ action: "sit", seat: sitAt, amount: typed })) && setSitAt(null)}>
                Sit down
              </button>
              <button style={{ ...btn, background: "#3a3a3a" }} onClick={() => setSitAt(null)}>
                Cancel
              </button>
            </div>
          </div>
        )}

        {seated && me && myTurn && legal && (
          <div style={{ display: "grid", gap: 6 }}>
            <div style={{ display: "flex", gap: 6 }}>
              <button style={{ ...btn, flex: 1, background: "linear-gradient(180deg,#a03a32,#6a211c)" }} disabled={busy} onClick={() => send({ action: "act", move: { type: "fold" } })}>
                Fold
              </button>
              <button style={{ ...btn, flex: 1 }} disabled={busy} onClick={() => send({ action: "act", move: { type: legal.canCheck ? "check" : "call" } })}>
                {legal.canCheck ? "Check" : `Call ${short(toCall)}`}
              </button>
              <button style={{ ...btn, flex: 1, background: "linear-gradient(180deg,#3f7a4a,#245230)" }} disabled={busy} onClick={() => send({ action: "act", move: { type: "allin" } })}>
                All in
              </button>
            </div>
            {legal.canRaise && (
              <div style={{ display: "grid", gap: 6 }}>
                <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
                  <input
                    type="range"
                    min={legal.minRaiseTo}
                    max={legal.maxRaiseTo}
                    step={Math.max(1, room.smallBlind)}
                    value={Math.min(Math.max(raiseTo, legal.minRaiseTo), legal.maxRaiseTo)}
                    onChange={(e) => setRaiseTo(Number(e.target.value))}
                    style={{ flex: 1, minWidth: 0 }}
                  />
                  <input
                    inputMode="numeric"
                    value={commas(String(raiseTo))}
                    onChange={(e) => setRaiseTo(Number(e.target.value.replace(/[^0-9]/g, "")) || 0)}
                    style={{ ...input, width: 110 }}
                  />
                </div>
                <div style={{ display: "flex", gap: 6 }}>
                  <button style={{ ...btn, padding: "4px 8px" }} onClick={() => setRaiseTo(legal.minRaiseTo)}>
                    Min
                  </button>
                  <button style={{ ...btn, padding: "4px 8px" }} onClick={() => setRaiseTo(Math.min(legal.maxRaiseTo, Math.max(legal.minRaiseTo, Math.round(t.currentBet + (pot + t.currentBet) / 2))))}>
                    ½ pot
                  </button>
                  <button style={{ ...btn, padding: "4px 8px" }} onClick={() => setRaiseTo(Math.min(legal.maxRaiseTo, Math.max(legal.minRaiseTo, Math.round(t.currentBet + pot + toCall))))}>
                    Pot
                  </button>
                  <button
                    style={{ ...btn, flex: 1, background: "linear-gradient(180deg,#3f7a4a,#245230)" }}
                    disabled={busy}
                    onClick={() => send({ action: "act", move: { type: "raise", amount: Math.min(Math.max(raiseTo, legal.minRaiseTo), legal.maxRaiseTo) } })}
                  >
                    {t.currentBet > 0 ? "Raise to" : "Bet"} {short(Math.min(Math.max(raiseTo, legal.minRaiseTo), legal.maxRaiseTo))}
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {seated && me && !myTurn && (
          <div style={{ opacity: 0.85 }}>
            {me.sittingOut
              ? me.stack > 0
                ? "You are sitting out. Stay on this screen to be dealt in."
                : "You are out of chips. Top up to play on."
              : t.stage === "waiting"
                ? "Waiting for the next hand."
                : me.folded
                  ? "You have folded."
                  : "Waiting for the others."}
          </div>
        )}

        {!seated && sitAt === null && <div style={{ opacity: 0.85 }}>Tap an empty seat to sit down. You have {gbp(snap.cash)}.</div>}

        {seated && me && topUp && (
          <div style={{ display: "grid", gap: 6, marginTop: 8 }}>
            <div>
              Add chips (up to {gbp(topMax)} more). You have {gbp(snap.cash)}.
            </div>
            <input inputMode="numeric" value={commas(amount)} onChange={(e) => setAmount(e.target.value.replace(/[^0-9]/g, ""))} style={input} />
            <div style={{ display: "flex", gap: 6 }}>
              <button style={btn} onClick={() => setAmount(String(Math.min(topMax, Math.floor(snap.cash))))}>
                Max
              </button>
              <button style={{ ...btn, background: "linear-gradient(180deg,#3f7a4a,#245230)" }} disabled={busy || typed <= 0} onClick={async () => (await send({ action: "rebuy", amount: typed })) && setTopUp(false)}>
                Add chips
              </button>
              <button style={{ ...btn, background: "#3a3a3a" }} onClick={() => setTopUp(false)}>
                Cancel
              </button>
            </div>
          </div>
        )}

        {seated && me && !topUp && (
          <div style={{ display: "flex", gap: 6, marginTop: 8 }}>
            <button
              style={{ ...btn, background: "#3a3a3a", padding: "4px 10px", fontSize: 12 }}
              onClick={() => {
                setTopUp(true);
                setAmount(String(Math.min(topMax, Math.floor(snap.cash))));
              }}
            >
              Add chips
            </button>
            <button
              style={{ ...btn, background: "linear-gradient(180deg,#a03a32,#6a211c)", padding: "4px 10px", fontSize: 12 }}
              disabled={busy}
              onClick={async () => {
                if (me.inHand && !me.folded && t.stage !== "waiting" && !window.confirm("Leave now? You will fold this hand.")) return;
                await send({ action: "leave" });
              }}
            >
              Leave table
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

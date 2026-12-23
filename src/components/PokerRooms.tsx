"use client";

import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import { useGame } from "@/components/GameContext";
import { FELTS, useFelt } from "@/components/FeltPicker";
import PlayingCard, { CARD_BACK_SRC, cardSrc } from "@/components/PlayingCard";
import { commas } from "@/lib/commas";
import { RUNOUT_FIRST_MS, RUNOUT_STEP_MS, runoutMs } from "@/lib/holdem/engine";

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
  runoutFrom?: number | null;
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
  borderBottom: "1px solid #b0904a",
  borderRadius: "9px 9px 0 0"
};
// The room around the poker table: dark wooden floorboards under a warm lamp, darker towards the corners.
// A picture at public/images/poker/room.webp, if one is uploaded, is laid over the top and fills the space instead.
const ROOM_BG: CSSProperties = {
  backgroundColor: "#2a1a0e",
  backgroundImage: [
    'url("/images/poker/room.webp?v=2")',
    "radial-gradient(ellipse 70% 55% at 50% 48%, rgba(255,190,100,.2) 0%, rgba(255,190,100,0) 70%)",
    "radial-gradient(ellipse at 50% 50%, rgba(0,0,0,0) 50%, rgba(0,0,0,.7) 100%)",
    "repeating-linear-gradient(90deg, rgba(0,0,0,.45) 0 2px, transparent 2px 34px)",
    "repeating-linear-gradient(90deg, #4b2f19 0 34px, #57381f 34px 68px, #452a16 68px 102px)"
  ].join(", "),
  backgroundSize: "cover, auto, auto, auto, auto",
  backgroundPosition: "center"
};
const panel: CSSProperties = { background: "#1a1f1c", border: "1px solid #3d4a41", borderTop: 0, borderRadius: "0 0 9px 9px", padding: 8, color: "#f1e8d3", fontSize: 13 };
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

const RN: Record<number, string> = { 2: "Two", 3: "Three", 4: "Four", 5: "Five", 6: "Six", 7: "Seven", 8: "Eight", 9: "Nine", 10: "Ten", 11: "Jack", 12: "Queen", 13: "King", 14: "Ace" };
const RP: Record<number, string> = { 2: "Twos", 3: "Threes", 4: "Fours", 5: "Fives", 6: "Sixes", 7: "Sevens", 8: "Eights", 9: "Nines", 10: "Tens", 11: "Jacks", 12: "Queens", 13: "Kings", 14: "Aces" };

// Score a five card hand: [category, tie-breakers...]. Higher beats lower.
function score5(cs: number[]): number[] {
  const rs = cs.map((c) => (c % 13) + 2).sort((a, b) => b - a);
  const flush = cs.every((c) => Math.floor(c / 13) === Math.floor(cs[0] / 13));
  let straightHigh = 0;
  if (new Set(rs).size === 5) {
    if (rs[0] - rs[4] === 4) straightHigh = rs[0];
    else if (rs[0] === 14 && rs[1] === 5) straightHigh = 5;
  }
  const cnt = new Map<number, number>();
  for (const r of rs) cnt.set(r, (cnt.get(r) || 0) + 1);
  const groups = Array.from(cnt.entries()).sort((a, b) => b[1] - a[1] || b[0] - a[0]);
  const g = groups.map((x) => x[0]);
  const top = groups[0][1];
  const second = groups.length > 1 ? groups[1][1] : 0;
  if (straightHigh && flush) return [8, straightHigh];
  if (top === 4) return [7, ...g];
  if (top === 3 && second === 2) return [6, ...g];
  if (flush) return [5, ...rs];
  if (straightHigh) return [4, straightHigh];
  if (top === 3) return [3, ...g];
  if (top === 2 && second === 2) return [2, ...g];
  if (top === 2) return [1, ...g];
  return [0, ...rs];
}
function cmpScore(a: number[], b: number[]): number {
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const d = (a[i] ?? 0) - (b[i] ?? 0);
    if (d !== 0) return d;
  }
  return 0;
}
// The best five cards out of five to seven.
function best5(cards: number[]): { score: number[]; cards: number[] } | null {
  if (cards.length < 5) return null;
  const hold: { v: { score: number[]; cards: number[] } | null } = { v: null };
  const pick: number[] = [];
  const go = (start: number) => {
    if (pick.length === 5) {
      const sc = score5(pick);
      if (!hold.v || cmpScore(sc, hold.v.score) > 0) hold.v = { score: sc, cards: [...pick] };
      return;
    }
    for (let i = start; i < cards.length; i++) {
      pick.push(cards[i]);
      go(i + 1);
      pick.pop();
    }
  };
  go(0);
  return hold.v;
}
// A plain-English name for your hand, with draws.
function handLabel(hole: number[], board: number[]): string {
  const hr = hole.map((c) => (c % 13) + 2);
  if (board.length === 0) {
    if (hr[0] === hr[1]) return `Pocket ${RP[hr[0]]}`;
    const hi = Math.max(hr[0], hr[1]);
    const lo = Math.min(hr[0], hr[1]);
    const suited = Math.floor(hole[0] / 13) === Math.floor(hole[1] / 13);
    return `${RN[hi]}-${RN[lo]} ${suited ? "suited" : "offsuit"}`;
  }
  const all = [...hole, ...board];
  const b = best5(all);
  if (!b) return "";
  const sc = b.score;
  let out = "";
  switch (sc[0]) {
    case 8:
      out = sc[1] === 14 ? "Royal flush" : `${RN[sc[1]]}-high straight flush`;
      break;
    case 7:
      out = `Four ${RP[sc[1]]}`;
      break;
    case 6:
      out = `Full house, ${RP[sc[1]]} full of ${RP[sc[2]]}`;
      break;
    case 5:
      out = `${RN[sc[1]]}-high flush`;
      break;
    case 4:
      out = `${RN[sc[1]]}-high straight`;
      break;
    case 3:
      out = `Three ${RP[sc[1]]}`;
      break;
    case 2:
      out = `Two pair, ${RP[sc[1]]} and ${RP[sc[2]]}`;
      break;
    case 1:
      out = `Pair of ${RP[sc[1]]}`;
      break;
    default:
      out = `${RN[sc[1]]} high`;
  }
  if (board.length < 5) {
    if (sc[0] < 5) {
      for (let suit = 0; suit < 4; suit++) {
        const n = all.filter((c) => Math.floor(c / 13) === suit).length;
        const h = hole.filter((c) => Math.floor(c / 13) === suit).length;
        if (n === 4 && h >= 1) out += " · flush draw";
      }
    }
    if (sc[0] < 4) {
      const have = new Set(all.map((c) => (c % 13) + 2));
      const mine = new Set(hr);
      if (have.has(14)) have.add(1);
      if (mine.has(14)) mine.add(1);
      for (let lo = 1; lo <= 10; lo++) {
        let k = 0;
        let h = 0;
        for (let v = lo; v < lo + 5; v++) {
          if (have.has(v)) {
            k++;
            if (mine.has(v)) h++;
          }
        }
        if (k === 4 && h >= 1) {
          out += " · straight draw";
          break;
        }
      }
    }
  }
  return out;
}
// Which cards make the winning hand, when the winner's cards are on show.
function winningCards(res: Result | null, t: TableData): Set<number> | null {
  if (!res || t.board.length < 3) return null;
  for (const w of res.winners) {
    const h = t.seats[w.seat]?.hole;
    if (h && h.length === 2) {
      const b = best5([...h, ...t.board]);
      if (b) return new Set(b.cards);
    }
  }
  return null;
}
// A small tag by each seat for what it just did, worked out from one update to the next.
function nextBadges(prev: TableData | null, next: TableData, cur: Record<number, string>): Record<number, string> {
  if (!prev || prev.handNo !== next.handNo || prev.stage !== next.stage) return {};
  const b: Record<number, string> = { ...cur };
  next.seats.forEach((s, i) => {
    const p = prev.seats[i];
    if (!s || !p) return;
    if (s.folded && !p.folded) b[i] = "Fold";
    else if (s.allIn && !p.allIn) b[i] = "All in";
    else if (s.bet > p.bet) b[i] = prev.currentBet === 0 ? "Bet" : s.bet > prev.currentBet ? "Raise" : "Call";
    else if (p.toAct && !s.toAct && !s.folded && s.bet === p.bet) b[i] = "Check";
    else if (s.toAct) delete b[i];
  });
  return b;
}
const BADGE_COL: Record<string, string> = { Fold: "#5b5f5c", Check: "#2f7a52", Call: "#2f6a9a", Bet: "#a8832a", Raise: "#a8832a", "All in": "#b8561f" };

// Chips on their way somewhere: bets swept into the pot, the pot swept to the winner.
type Fly = { id: number; fx: number; fy: number; tx: number; ty: number; label: string; delay: number; big: boolean };
let flyId = 1;
const POT_AT: [number, number] = [50, 30];
function seatAt(table: TableData, i: number): [number, number] {
  const rot = table.mySeat >= 0 ? table.mySeat : 0;
  return SPOTS[(i - rot + 9) % 9];
}
function flyEvents(prev: TableData | null, next: TableData): Fly[] {
  const out: Fly[] = [];
  if (!prev) return out;
  const ended = next.stage === "waiting" && prev.stage !== "waiting";
  const street = !ended && next.stage !== "waiting" && prev.stage !== "waiting" && prev.handNo === next.handNo && prev.stage !== next.stage;
  if (!ended && !street) return out;
  prev.seats.forEach((s, i) => {
    if (!s || s.bet <= 0) return;
    const [x, y] = seatAt(prev, i);
    out.push({ id: flyId++, fx: x + (50 - x) * 0.4, fy: y + (46 - y) * 0.4, tx: POT_AT[0], ty: POT_AT[1], label: short(s.bet), delay: 0, big: false });
  });
  if (ended && next.lastResult) {
    next.lastResult.winners.forEach((w) => {
      const [x, y] = seatAt(next, w.seat);
      out.push({ id: flyId++, fx: POT_AT[0], fy: POT_AT[1], tx: x, ty: y, label: short(w.amount), delay: 0.75, big: true });
    });
  }
  return out;
}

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
      style={{ position: "relative", width: w, height: h, borderRadius: 8, background: "#fff", flexShrink: 0, color: red ? "#c0202a" : "#111", fontWeight: 700, fontSize: Math.round(w * 0.5), textAlign: "center", lineHeight: 1.1, paddingTop: 2 }}
    >
      {RANK_LETTERS[rank]}
      <br />
      {SUIT_SYMBOLS[suit]}
    </PlayingCard>
  );
}

// Where each seat sits on the screen, counting round from the bottom centre (that is always you).
const SPOTS: [number, number][] = [
  [50, 82],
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

// Table talk: a see-through tab in the corner of the table that pops out into the last few lines and a box to type in.
type TalkLine = { id: string; name: string; body: string; mine: boolean; at: number };
function TableChat({ id }: { id: string }) {
  const [open, setOpen] = useState(false);
  const [lines, setLines] = useState<TalkLine[]>([]);
  const [text, setText] = useState("");
  const [note, setNote] = useState("");
  const [unread, setUnread] = useState(false);
  const [sending, setSending] = useState(false);
  const newest = useRef(0);
  const openRef = useRef(false);
  const listRef = useRef<HTMLDivElement | null>(null);
  openRef.current = open;

  useEffect(() => {
    let stopped = false;
    let timer: ReturnType<typeof setTimeout>;
    async function poll() {
      if (stopped) return;
      try {
                const r = await fetch(`/api/poker/${id}/chat?since=${newest.current}`, { cache: "no-store" });
        if (r.ok) {
          const d = await r.json();
          const got: TalkLine[] = d.lines ?? [];
          if (got.length) {
            const first = newest.current === 0;
            newest.current = Math.max(newest.current, ...got.map((l) => l.at));
            setLines((cur) => {
              const seen = new Set(cur.map((l) => l.id));
              return [...cur, ...got.filter((l) => !seen.has(l.id))].slice(-60);
            });
            if (!first && !openRef.current && got.some((l) => !l.mine)) setUnread(true);
          }
        }
      } catch {
        /* try again next time */
      }
      timer = setTimeout(poll, document.hidden ? 10000 : openRef.current ? 2500 : 6000);
    }
    poll();
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [id]);

  useEffect(() => {
    const el = listRef.current;
    if (open && el) el.scrollTop = el.scrollHeight;
  }, [open, lines]);

  async function send() {
    const body = text.trim();
    if (!body || sending) return;
    setSending(true);
    setNote("");
    try {
      const r = await fetch(`/api/poker/${id}/chat`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ body }) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) setNote(String(d.error ?? "That did not send."));
      else {
        setText("");
        newest.current = Math.max(0, newest.current - 1);
      }
    } catch {
      setNote("That did not send.");
    }
    setSending(false);
  }
    // A see-through tab in the bottom left corner of the table. Tap it and the chat pops out.
  return (
    <div style={{ position: "absolute", left: 6, bottom: 6, zIndex: 8, maxWidth: "70%", width: open ? 250 : undefined, fontSize: 12, color: "#f6eedb" }}>
      {!open ? (
        <button
          type="button"
          aria-label="Open chat"
          onClick={() => {
            setOpen(true);
            setUnread(false);
          }}
          style={{ position: "relative", width: 34, height: 28, padding: 0, borderRadius: 14, border: "1px solid rgba(224,192,112,.55)", background: "rgba(0,0,0,.4)", color: "#f1e3b8", fontSize: 14, cursor: "pointer" }}
        >
          💬
          {unread && <span style={{ position: "absolute", top: -2, right: -2, width: 9, height: 9, borderRadius: 5, background: "#f5d36a", border: "1px solid #000" }} />}
        </button>
      ) : (
        <div style={{ borderRadius: 12, border: "1px solid rgba(224,192,112,.45)", background: "rgba(0,0,0,.5)", padding: "4px 6px 6px" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 3, fontSize: 11, color: "#d8d2c0" }}>
            <span>Table chat</span>
            <button type="button" aria-label="Close chat" onClick={() => setOpen(false)} style={{ width: 22, height: 20, padding: 0, border: 0, background: "transparent", color: "#d8d2c0", fontSize: 13, cursor: "pointer" }}>
              ✕
            </button>
          </div>
          <div ref={listRef} style={{ maxHeight: 110, overflowY: "auto", display: "grid", gap: 2, marginBottom: 4, textShadow: "0 1px 2px #000" }}>
            {lines.length === 0 && <div style={{ opacity: 0.65 }}>No one has said anything yet.</div>}
            {lines.map((l) => (
              <div key={l.id} style={{ overflowWrap: "anywhere" }}>
                <b style={{ color: l.mine ? "#f5d36a" : "#cfc6aa" }}>{l.name}:</b> {l.body}
              </div>
            ))}
          </div>
          {note && <div style={{ color: "#ff9d8f", marginBottom: 3 }}>{note}</div>}
          <div style={{ display: "flex", gap: 4 }}>
            <input
              value={text}
              maxLength={200}
              placeholder="Say something"
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") send();
              }}
              style={{ ...input, flex: 1, padding: "3px 8px", background: "rgba(255,255,255,.88)" }}
            />
            <button style={{ ...btn, padding: "3px 10px" }} disabled={sending || !text.trim()} onClick={send}>
              Send
            </button>
          </div>
        </div>
      )}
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
  const [badges, setBadges] = useState<Record<number, string>>({});
  const [preAct, setPreAct] = useState<"cf" | "call" | null>(null);
  const [muted, setMuted] = useState(() => {
    try {
      return typeof window !== "undefined" && localStorage.getItem("rr-poker-mute") === "1";
    } catch {
      return false;
    }
  });
  const mutedRef = useRef(muted);
  const audio = useRef<AudioContext | null>(null);
  const prevTable = useRef<TableData | null>(null);
  const fired = useRef("");
  const sfx = useRef({ turn: false, board: 0, bets: 0, hand: -1, result: -1, stage: "" });
  const [fly, setFly] = useState<Fly[]>([]);
  const [dealFrom, setDealFrom] = useState(0);
  // An all-in run-out being shown: which hand, and how many board cards are out so far.
  const [runout, setRunout] = useState<{ hand: number; show: number } | null>(null);
  const runTimers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const [tableImg, setTableImg] = useState<"try" | "ok" | "no">("try");
  const stageRef = useRef<HTMLDivElement | null>(null);

  const tone = useCallback((freq: number, dur: number, delay = 0, type: OscillatorType = "sine", vol = 0.07) => {
    const ctx = audio.current;
    if (!ctx || mutedRef.current) return;
    try {
      const t0 = ctx.currentTime + delay;
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = type;
      o.frequency.value = freq;
      g.gain.setValueAtTime(vol, t0);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      o.connect(g);
      g.connect(ctx.destination);
      o.start(t0);
      o.stop(t0 + dur + 0.02);
    } catch {
      /* no sound here */
    }
  }, []);

  // A card sliding across felt: a short burst of filtered noise.
  const flick = useCallback((delay = 0, vol = 0.12) => {
    const ctx = audio.current;
    if (!ctx || mutedRef.current) return;
    try {
      const len = Math.floor(ctx.sampleRate * 0.07);
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const d = buf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
      const src = ctx.createBufferSource();
      src.buffer = buf;
      const bp = ctx.createBiquadFilter();
      bp.type = "bandpass";
      bp.frequency.value = 2800;
      bp.Q.value = 0.7;
      const g = ctx.createGain();
      g.gain.value = vol;
      src.connect(bp);
      bp.connect(g);
      g.connect(ctx.destination);
      src.start(ctx.currentTime + delay);
    } catch {
      /* no sound here */
    }
  }, []);

  // Chips clicking together.
  const clack = useCallback(
    (delay = 0) => {
      tone(2200, 0.035, delay, "triangle", 0.08);
      tone(3100, 0.025, delay + 0.012, "square", 0.025);
    },
    [tone]
  );

  // Browsers only allow sound after a tap, so the first tap on the table switches it on.
  function unlockSound() {
    try {
      if (!audio.current) {
        const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (AC) audio.current = new AC();
      }
      if (audio.current && audio.current.state === "suspended") void audio.current.resume();
    } catch {
      /* no sound here */
    }
  }

  const take = useCallback(
    (s: Snapshot) => {
      rev.current = s.table.rev;
      gotAt.current = Date.now();
      const before = prevTable.current;
      prevTable.current = s.table;
      setBadges((cur) => nextBadges(before, s.table, cur));
      const ev = flyEvents(before, s.table);
      const addFly = (list: Fly[]) => {
        if (!list.length) return;
        setFly((cur) => [...cur, ...list]);
        setTimeout(() => setFly((cur) => cur.filter((f) => !list.includes(f))), 2200);
      };

      // Everyone all in with cards to come: like PokerStars, the hands are turned over and the flop, turn
      // and river are dealt one at a time. The winner (and the pot going to them) is only shown at the end.
      const r = s.table.lastResult;
      const from = r && r.runoutFrom !== null && r.runoutFrom !== undefined ? r.runoutFrom : null;
      const watching = !!before && before.stage !== "waiting" && before.handNo === s.table.handNo;
      if (watching && s.table.stage === "waiting" && r && r.handNo === s.table.handNo && from !== null && runoutMs(from) > 0) {
        runTimers.current.forEach(clearTimeout);
        runTimers.current = [];
        const start = Math.min(from, before!.board.length);
        const steps = [start < 3 ? 3 : null, start < 4 ? 4 : null, 5].filter((n): n is number => n !== null);
        setRunout({ hand: s.table.handNo, show: start });
        setDealFrom(start);
        addFly(ev.filter((f) => !f.big)); // bets go into the pot now
        const hand = s.table.handNo;
        steps.forEach((n, k) => {
          const prev = k === 0 ? start : steps[k - 1];
          runTimers.current.push(
            setTimeout(() => {
              setDealFrom(prev); // only the new cards on this street are dealt in
              setRunout({ hand, show: n });
            }, RUNOUT_FIRST_MS + k * RUNOUT_STEP_MS)
          );
        });
        runTimers.current.push(
          setTimeout(() => {
            runTimers.current = [];
            setRunout(null);
            setDealFrom(5);
            addFly(ev.filter((f) => f.big)); // the pot goes to the winner
                      }, runoutMs(from))
        );
      } else if (before && before.handNo === s.table.handNo && s.table.stage === "waiting" && runTimers.current.length > 0) {
        // Something else changed (someone sat down, say) while a run-out is still being shown: let it finish.
      } else {
        runTimers.current.forEach(clearTimeout);
        runTimers.current = [];
        setRunout(null);
        addFly(ev);
        setDealFrom(before && before.handNo === s.table.handNo ? before.board.length : 0);
      }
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
    return () => {
      clearInterval(t);
      runTimers.current.forEach(clearTimeout);
    };
  }, []);

  const legal = snap?.table.legal ?? null;
  const myTurn = !!snap && snap.table.mySeat >= 0 && snap.table.seats[snap.table.mySeat]?.toAct === true && !!legal;
  useEffect(() => {
    if (legal && myTurn) setRaiseTo(legal.minRaiseTo);
  }, [myTurn, legal?.minRaiseTo, legal?.maxRaiseTo, snap?.table.handNo, snap?.table.currentBet]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    mutedRef.current = muted;
    try {
      localStorage.setItem("rr-poker-mute", muted ? "1" : "0");
    } catch {
      /* storage unavailable */
    }
  }, [muted]);

  // Ticked boxes clear when the street or the hand changes.
  useEffect(() => {
    setPreAct(null);
  }, [snap?.table.handNo, snap?.table.stage]);

  // A ticked box acts for you the moment it is your turn.
  useEffect(() => {
    if (!preAct || !myTurn || !legal || busy || !snap) return;
    const key = `${snap.table.handNo}-${snap.table.stage}-${snap.table.currentBet}`;
    if (fired.current === key) return;
    fired.current = key;
    const p = preAct;
    setPreAct(null);
    void send({ action: "act", move: { type: legal.canCheck ? "check" : p === "cf" ? "fold" : "call" } });
  }, [preAct, myTurn, legal, busy, snap?.table.handNo, snap?.table.stage, snap?.table.currentBet]); // eslint-disable-line react-hooks/exhaustive-deps

  // Sounds: cards dealt, your turn, new board cards, chips swept, a win.
  useEffect(() => {
    if (!snap) return;
    const running = !!runout && runout.hand === snap.table.handNo;
    const tb = running ? { ...snap.table, board: snap.table.board.slice(0, runout!.show) } : snap.table;
    const f = sfx.current;
    const first = f.hand === -1;
    const betsNow = tb.seats.reduce((n, x) => n + (x ? x.bet : 0), 0);
    if (tb.handNo !== f.hand) {
      if (!first && tb.stage !== "waiting") {
        const n = tb.seats.filter((x) => x && x.hasCards).length;
        for (let j = 0; j < Math.min(n * 2, 14); j++) flick(0.05 + j * 0.07);
      }
      f.hand = tb.handNo;
      f.board = 0;
      f.bets = 0;
    }
    if (!first) {
      if (myTurn && !f.turn) {
        tone(880, 0.12);
        tone(1175, 0.14, 0.13);
        try {
          navigator.vibrate?.(70);
        } catch {
          /* no vibration here */
        }
      }
      const fresh = tb.board.length - f.board;
      for (let j = 0; j < fresh && j < 5; j++) flick(0.35 + j * 0.15, 0.16);
      if (f.stage && f.stage !== "waiting" && tb.stage !== f.stage) {
        for (let j = 0; j < 4; j++) clack(j * 0.07);
      } else if (betsNow > f.bets) {
        clack(0);
        clack(0.06);
      }
      if (!running && tb.stage === "waiting" && tb.lastResult && tb.lastResult.handNo !== f.result && tb.lastResult.winners.some((w) => w.seat === tb.mySeat)) {
        tone(660, 0.12, 1);
        tone(830, 0.12, 1.12);
        tone(1100, 0.2, 1.24);
        for (let j = 0; j < 8; j++) clack(0.9 + j * 0.05);
      }
    }
    if (tb.lastResult && !running) f.result = tb.lastResult.handNo;
    f.turn = myTurn;
    f.board = tb.board.length;
    f.bets = betsNow;
    f.stage = tb.stage;
  }, [snap, runout]); // eslint-disable-line react-hooks/exhaustive-deps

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

  const { room, table: full } = snap;
  // During an all-in run-out the board fills in a street at a time and the result waits until the end.
  const running = !!runout && runout.hand === full.handNo && full.stage === "waiting";
  const t: TableData = running ? { ...full, board: full.board.slice(0, runout!.show) } : full;
  const me = t.mySeat >= 0 ? t.seats[t.mySeat] : null;
  const elapsed = now - gotAt.current;
  const clock = t.clockMsLeft === null ? null : Math.max(0, Math.ceil((t.clockMsLeft - elapsed) / 1000));
  const nextIn = t.nextHandInMs === null ? null : Math.max(0, Math.ceil((t.nextHandInMs - elapsed) / 1000));
  const feltColour = FELTS.find((f) => f.key === felt)?.swatch ?? "#1f6b3a";
  const rot = t.mySeat >= 0 ? t.mySeat : 0;
  const spot = (i: number) => SPOTS[(i - rot + 9) % 9];
  const seated = t.mySeat >= 0;
  const toCall = legal ? Math.min(legal.toCall, me?.stack ?? 0) : 0;
  const pot = running ? (t.lastResult?.pot ?? 0) : t.stage === "waiting" ? 0 : t.pot;
  const res = t.stage === "waiting" && !running ? t.lastResult : null;
  const hl = winningCards(res, t);
  const lit = (c: number | null): CSSProperties => (hl && c !== null ? (hl.has(c) ? { filter: "drop-shadow(0 0 6px #f5d36a) drop-shadow(0 2px 3px rgba(0,0,0,.6))" } : { opacity: 0.35 }) : {});
  const myLabel = me && me.hole && me.hole.length === 2 && !me.folded ? handLabel(me.hole, t.board) : "";
  const W = stageRef.current?.offsetWidth || 360;
  const frac = (f: number) => (legal ? Math.min(legal.maxRaiseTo, Math.max(legal.minRaiseTo, Math.round(t.currentBet + f * (pot + toCall)))) : 0);

  const sitMin = room.minBuyIn;
  const sitMax = room.maxBuyIn;
  const typed = Number(amount.replace(/[^0-9]/g, "")) || 0;
  const topMax = me ? Math.max(0, sitMax - me.stack) : 0;

  return (
    <div style={{ fontFamily: "Arial, sans-serif" }} onPointerDown={unlockSound}>
      <div style={{ ...bar, display: "flex", justifyContent: "space-between", alignItems: "center", gap: 6 }}>
        <button style={{ ...btn, padding: "2px 8px", fontSize: 12 }} onClick={onExit}>
          ‹ Rooms
        </button>
        <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{room.name}</span>
        <span style={{ fontSize: 12, whiteSpace: "nowrap", display: "flex", alignItems: "center", gap: 6 }}>
          {short(room.smallBlind)}/{short(room.bigBlind)}
          <button aria-label={muted ? "Sound off" : "Sound on"} style={{ ...btn, padding: "1px 6px", fontSize: 12 }} onClick={() => setMuted((m) => !m)}>
            {muted ? "🔇" : "🔊"}
          </button>
        </span>
      </div>

      <div ref={stageRef} style={{ position: "relative", height: 500, ...ROOM_BG, borderLeft: "1px solid #3d4a41", borderRight: "1px solid #3d4a41", overflow: "hidden" }}>
        <style>{`
          @keyframes pkpulse { 0%,100% { box-shadow: 0 0 0 2px #f2cf5a, 0 0 10px 2px rgba(242,207,90,.55); } 50% { box-shadow: 0 0 0 2px #f2cf5a, 0 0 18px 5px rgba(242,207,90,.9); } }
          @keyframes pkwin { 0%,100% { box-shadow: 0 0 0 2px #5fd07a, 0 0 10px 2px rgba(95,208,122,.5); } 50% { box-shadow: 0 0 0 2px #5fd07a, 0 0 20px 6px rgba(95,208,122,.9); } }
                    @keyframes pkboard { from { opacity: 0; transform: translate(var(--dx), var(--dy)) rotate(-25deg) scale(.55); } 60% { opacity: 1; } to { opacity: 1; transform: none; } }
          @keyframes pkhole { from { opacity: 0; transform: translate(var(--hx), var(--hy)) rotate(40deg) scale(.5); } 70% { opacity: 1; } }
          @keyframes pkflip { 0% { transform: perspective(300px) rotateY(90deg) scale(1.12); } 60% { transform: perspective(300px) rotateY(-8deg) scale(1.08); } }
          @keyframes pkfly { 0% { opacity: 1; } 80% { opacity: 1; } 100% { left: var(--tx); top: var(--ty); opacity: 0; transform: translate(-50%,-50%) scale(.6); } }
        `}</style>

        {/* Table artwork, if /images/poker/table.webp has been uploaded; otherwise the drawn table below */}
        <img
              src="/images/poker/table.webp?v=2"
          alt=""
          onLoad={() => setTableImg("ok")}
          onError={() => setTableImg("no")}
                    style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "fill", pointerEvents: "none", display: tableImg === "no" ? "none" : "block", opacity: tableImg === "ok" ? 1 : 0 }}
        />
        {tableImg !== "ok" && (
          <>
        {/* Wooden rail */}
        <div
          style={{
            position: "absolute",
            left: "3%",
            right: "3%",
            top: "4%",
            bottom: "5%",
            borderRadius: 999,
            padding: 9,
            boxSizing: "border-box",
            background: "linear-gradient(145deg,#7a5528 0%,#3a2510 45%,#1d1208 100%)",
            boxShadow: "0 8px 22px rgba(0,0,0,.75), inset 0 1px 1px rgba(255,220,150,.35)"
          }}
        >
          {/* Felt */}
          <div
                        style={{
              position: "relative",
              width: "100%",
              height: "100%",
              borderRadius: 999,
              background: `radial-gradient(ellipse at 50% 42%, ${feltColour} 0%, ${feltColour} 30%, #07170d 135%)`,
              boxShadow: "inset 0 0 34px rgba(0,0,0,.75), inset 0 0 0 2px rgba(0,0,0,.45)"
            }}
          >
            <div style={{ position: "absolute", inset: 10, borderRadius: 999, border: "1px solid rgba(224,192,112,.35)" }} />
            <div style={{ position: "absolute", left: 0, right: 0, top: "60%", textAlign: "center", fontFamily: "Georgia, serif", fontSize: 13, letterSpacing: 5, color: "rgba(255,255,255,.12)", fontWeight: 700 }}>RUMRUNNERS</div>
          </div>
        </div>
          </>
        )}

        {/* The deck the cards come from */}
        <div style={{ position: "absolute", left: "50%", top: "7%", transform: "translateX(-50%)", width: 30, height: 40 }}>
          <div style={{ position: "absolute", left: 4, top: 3, filter: "drop-shadow(0 2px 2px rgba(0,0,0,.6))" }}>
            <Card c={null} w={24} />
          </div>
          <div style={{ position: "absolute", left: 1, top: 0, filter: "drop-shadow(0 2px 2px rgba(0,0,0,.6))" }}>
            <Card c={null} w={24} />
          </div>
        </div>

        {/* Pot */}
        {pot > 0 && (
          <div style={{ position: "absolute", left: 0, right: 0, top: "27%", display: "flex", justifyContent: "center" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 5, background: "rgba(0,0,0,.55)", border: "1px solid rgba(224,192,112,.5)", borderRadius: 12, padding: "1px 9px 1px 4px", color: "#f7efdb", fontSize: 12, fontWeight: 700 }}>
              <span style={{ display: "inline-block", width: 13, height: 13, borderRadius: "50%", background: "radial-gradient(circle at 35% 30%, #ffe08a, #b8872a)", border: "1px dashed #fff8", boxSizing: "border-box" }} />
              {short(pot)}
            </div>
          </div>
        )}

        {/* Board */}
        <div style={{ position: "absolute", left: 0, right: 0, top: "35%", display: "flex", justifyContent: "center", gap: 4 }}>
          {[0, 1, 2, 3, 4].map((i) =>
            t.board[i] !== undefined ? (
              <div
                key={i}
                style={
                  {
                    animation: `pkboard .45s cubic-bezier(.2,.8,.3,1) ${0.35 + Math.max(0, i - dealFrom) * 0.15}s backwards`,
                    "--dx": `${(2 - i) * 44}px`,
                    "--dy": "-140px",
                    filter: "drop-shadow(0 2px 3px rgba(0,0,0,.6))",
                                        ...lit(t.board[i])
                  } as CSSProperties
                }
              >
                <Card c={t.board[i]} w={40} />
              </div>
            ) : (
              <div key={i} style={{ width: 40, height: 56, borderRadius: 8, border: "1px dashed rgba(255,255,255,.14)", background: "rgba(0,0,0,.12)", boxSizing: "border-box" }} />
            )
          )}
        </div>

        {/* Result or countdown */}
        <div style={{ position: "absolute", left: 14, right: 14, top: "53%", textAlign: "center", color: "#f7efdb", fontSize: 12, lineHeight: 1.3 }}>
          {res ? (
            <div style={{ display: "inline-block", background: "rgba(0,0,0,.6)", border: "1px solid #5fd07a", borderRadius: 10, padding: "2px 10px" }}>
              {res.winners.map((w, i) => (
                <div key={i} style={{ fontWeight: 700 }}>
                  <span style={{ color: "#8fe6a2" }}>{w.name}</span> wins {short(w.amount)}
                  {w.label ? ` · ${w.label}` : ""}
                </div>
              ))}
            </div>
          ) : running ? (
            <span style={{ fontWeight: 700, color: "#ff9d6a", background: "rgba(0,0,0,.5)", borderRadius: 10, padding: "2px 10px" }}>All in</span>
          ) : t.stage === "waiting" ? (
            <span style={{ opacity: 0.85, background: "rgba(0,0,0,.4)", borderRadius: 10, padding: "2px 10px" }}>{nextIn !== null ? `Next hand in ${nextIn}s` : "Waiting for players"}</span>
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
                style={{ position: "absolute", left: `${x}%`, top: `${y}%`, transform: "translate(-50%,-50%)", width: 46, height: 28, borderRadius: 14, border: "1px dashed rgba(224,192,112,.7)", background: "rgba(0,0,0,.45)", color: "#f1e3b8", fontSize: 11, cursor: "pointer" }}
              >
                Sit
              </button>
            );
          }
          const mine = s.isMe;
          const shown = !mine && !!s.hole && s.hole.length === 2 && !s.folded;
          const big = mine || shown;
          const cw = mine ? 40 : shown ? 32 : 22;
          const won = !!res && res.winners.some((w) => w.seat === i);
          const hx = ((50 - x) / 100) * W;
          const hy = 62 - (y / 100) * 500;
          const order = (i - rot + 9) % 9;  
          // During an all-in run-out the winnings are already in the stack, so take them off until the river is shown.
          const paid = running ? (t.lastResult?.winners.filter((w) => w.seat === i).reduce((n, w) => n + w.amount, 0) ?? 0) : 0;
          const shownStack = s.stack - paid;
          return (
            <div key={i}>
              {s.bet > 0 && (
                <div
                  style={{
                    position: "absolute",
                    left: `${x + (50 - x) * 0.4}%`,
                    top: `${y + (46 - y) * 0.4}%`,
                    transform: "translate(-50%,-50%)",
                    display: "flex",
                    alignItems: "center",
                    gap: 3,
                    background: "rgba(0,0,0,.6)",
                    color: "#f5d36a",
                    borderRadius: 10,
                    padding: "0 6px 0 2px",
                    fontSize: 11,
                    fontWeight: 700
                  }}
                >
                  <span style={{ width: 11, height: 11, borderRadius: "50%", background: "radial-gradient(circle at 35% 30%, #ff9a8f, #a8261c)", border: "1px dashed #fff9", boxSizing: "border-box" }} />
                  {short(s.bet)}
                </div>
              )}
              <div style={{ position: "absolute", left: `${x}%`, top: `${y}%`, transform: "translate(-50%,-50%)", width: 78, textAlign: "center", opacity: s.folded || s.sittingOut ? 0.5 : 1, transition: "opacity .3s" }}>
                <div style={{ display: "flex", justifyContent: "center", gap: 1, height: big ? Math.round(cw * 1.4) : Math.round(cw * 1.4) - 10, marginBottom: big ? 3 : -10, position: "relative", zIndex: 0 }}>
                  {s.hasCards && !s.folded
                    ? (s.hole ? s.hole : [null, null]).map((c, k) => (
                        <div
                          // Someone else's cards remount when they are turned face up, so they flip over.
                          key={mine ? k : `${k}-${c ?? "back"}`}
                          style={
                            {
                              transform: `rotate(${k === 0 ? -6 : 6}deg)`,
                              animation: !mine && c !== null ? `pkflip .45s ease-out ${k * 0.12}s backwards` : `pkhole .5s ease-out ${order * 0.07 + k * 0.05}s backwards`,
                              "--hx": `${hx}px`,
                              "--hy": `${hy}px`,
                              filter: "drop-shadow(0 2px 2px rgba(0,0,0,.6))",
                              ...lit(c)
                            } as CSSProperties
                          }
                        >
                          <Card c={c} w={cw} />
                        </div>
                      ))
                    : null}
                </div>
                <div
                  style={{
                    position: "relative",
                    zIndex: 1,
                    display: "flex",
                    alignItems: "center",
                    gap: 4,
                    background: "linear-gradient(180deg, rgba(34,40,36,.97), rgba(10,13,11,.97))",
                    border: `1px solid ${won ? "#5fd07a" : mine ? "#e0c070" : "#4a564d"}`,
                    borderRadius: 14,
                    padding: "2px 7px 2px 2px",
                    color: "#fff",
                    lineHeight: 1.2,
                    textAlign: "left",
                    animation: won ? "pkwin 1.1s infinite" : s.toAct ? "pkpulse 1.1s infinite" : undefined
                  }}
                >
                  <div style={{ width: 22, height: 22, flexShrink: 0, borderRadius: "50%", background: mine ? "linear-gradient(180deg,#e0c070,#8a7038)" : "linear-gradient(180deg,#5b665f,#2c352f)", color: mine ? "#1a1408" : "#e8e2d0", fontSize: 12, fontWeight: 700, lineHeight: "22px", textAlign: "center" }}>
                    {s.name.slice(0, 1).toUpperCase()}
                  </div>
                  <div style={{ minWidth: 0, flex: 1 }}>
                    <div style={{ fontSize: 10, color: "#d8d2c0", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{s.name}</div>
                    <div style={{ fontSize: 11, fontWeight: 700, color: s.allIn ? "#ff9d6a" : "#f5d36a", whiteSpace: "nowrap" }}>{running ? (shownStack <= 0 && !s.folded ? "All in" : short(shownStack)) : s.allIn ? "All in" : s.sittingOut ? "Out" : short(s.stack)}</div>
                  </div>
                  {badges[i] && !s.toAct && !won && (
                    <div style={{ position: "absolute", top: "100%", left: "50%", transform: "translate(-50%,2px)", background: BADGE_COL[badges[i]] ?? "#444", color: "#fff", borderRadius: 8, padding: "0 6px", fontSize: 9, fontWeight: 700, whiteSpace: "nowrap" }}>{badges[i]}</div>
                  )}
                  {s.toAct && clock !== null && (
                    <div style={{ position: "absolute", top: -9, left: "50%", transform: "translateX(-50%)", background: clock <= 8 ? "#c0392b" : "#8a7038", color: "#fff", borderRadius: 8, padding: "0 6px", fontSize: 10, fontWeight: 700 }}>{clock}s</div>
                  )}
                                    {s.isButton && (
                    <div style={{ position: "absolute", top: -6, right: -6, width: 16, height: 16, borderRadius: 8, background: "radial-gradient(circle at 35% 30%, #fff, #cfc6aa)", border: "1px solid #6b5d3a", color: "#111", fontSize: 9, fontWeight: 700, lineHeight: "14px", textAlign: "center" }}>D</div>
                  )}
                </div>
              </div>
            </div>
          );
        })}

        {fly.map((f) => (
          <div
            key={f.id}
            style={
              {
                position: "absolute",
                left: `${f.fx}%`,
                top: `${f.fy}%`,
                transform: "translate(-50%,-50%)",
                zIndex: 6,
                pointerEvents: "none",
                display: "flex",
                alignItems: "center",
                gap: 3,
                "--tx": `${f.tx}%`,
                "--ty": `${f.ty}%`,
                animation: `pkfly .7s ease-in-out ${f.delay}s forwards`
              } as CSSProperties
            }
          >
            <span style={{ position: "relative", width: f.big ? 18 : 13, height: f.big ? 18 : 13, borderRadius: "50%", background: f.big ? "radial-gradient(circle at 35% 30%, #ffe08a, #b8872a)" : "radial-gradient(circle at 35% 30%, #ff9a8f, #a8261c)", border: "1px dashed #fffb", boxSizing: "border-box", boxShadow: "0 2px 0 rgba(0,0,0,.5), 0 4px 0 rgba(255,255,255,.12)" }} />
            <span style={{ fontSize: 11, fontWeight: 700, color: "#f5d36a", textShadow: "0 1px 2px #000" }}>{f.label}</span>
          </div>
        ))}

        <TableChat id={id} />
      </div>

      <div style={{ ...panel, borderTop: "1px solid #3d4a41" }}>
        {error && <div style={{ color: "#ff9d8f", marginBottom: 6 }}>{error}</div>}
        {myLabel && (
          <div style={{ marginBottom: 6, fontSize: 12, color: "#f5d36a" }}>
            <span style={{ opacity: 0.7, color: "#f1e8d3" }}>Your hand: </span>
            <strong>{myLabel}</strong>
          </div>
        )}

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
                <div style={{ display: "grid", gap: 6 }}>
                  <div style={{ display: "flex", gap: 4 }}>
                    <button style={{ ...btn, flex: 1, padding: "4px 2px" }} onClick={() => setRaiseTo(legal.minRaiseTo)}>
                      Min
                    </button>
                    <button style={{ ...btn, flex: 1, padding: "4px 2px" }} onClick={() => setRaiseTo(frac(0.5))}>
                      ½
                    </button>
                    <button style={{ ...btn, flex: 1, padding: "4px 2px" }} onClick={() => setRaiseTo(frac(0.75))}>
                      ¾
                    </button>
                    <button style={{ ...btn, flex: 1, padding: "4px 2px" }} onClick={() => setRaiseTo(frac(1))}>
                      Pot
                    </button>
                  </div>
                  <button
                    style={{ ...btn, background: "linear-gradient(180deg,#3f7a4a,#245230)" }}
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

        {seated && me && !myTurn && me.inHand && !me.folded && !me.allIn && t.stage !== "waiting" && (
          <div style={{ display: "flex", gap: 6, marginTop: 6 }}>
            <button style={{ ...btn, flex: 1, padding: "4px 6px", fontSize: 12, background: preAct === "cf" ? "linear-gradient(180deg,#3f7a4a,#245230)" : "#3a3a3a" }} onClick={() => setPreAct((p) => (p === "cf" ? null : "cf"))}>
              {preAct === "cf" ? "✓ " : ""}Check/Fold
            </button>
            <button style={{ ...btn, flex: 1, padding: "4px 6px", fontSize: 12, background: preAct === "call" ? "linear-gradient(180deg,#3f7a4a,#245230)" : "#3a3a3a" }} onClick={() => setPreAct((p) => (p === "call" ? null : "call"))}>
              {preAct === "call" ? "✓ " : ""}Call any
            </button>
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

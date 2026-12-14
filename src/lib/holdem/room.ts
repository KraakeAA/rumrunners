// One poker room: the table plus the clocks around it. Plain data in, plain data out, no database,
// so it can be saved as JSON and tested on its own. The server pays and takes chips using the `credits` it returns.
import * as E from "./engine";

export const ACTION_MS = 30_000; // time to act before an automatic check or fold
export const IDLE_MS = 20_000; // not heard from for this long: sat out, and folded when it is their turn
export const GONE_MS = 5 * 60_000; // not heard from for this long: stood up, chips paid back
const PAUSE_SHOWDOWN_MS = 6_000; // time to look at the cards before the next hand
const PAUSE_QUICK_MS = 3_500;

export type Room = {
  table: E.Table;
  rev: number; // goes up on every change, so a screen can ask "anything new?"
  clockKey: string;
  clockAt: number;
  nextHandAt: number;
  seen: Record<string, number>; // player id -> last time they were looking at the table
};

export type Credit = { playerId: string; amount: number };

export function newRoom(opts: { smallBlind: number; bigBlind: number }): Room {
  return {
    table: E.newTable({ smallBlind: opts.smallBlind, bigBlind: opts.bigBlind, rakePct: 3, rakeCap: opts.bigBlind * 3 }),
    rev: 0,
    clockKey: "",
    clockAt: 0,
    nextHandAt: 0,
    seen: {}
  };
}

export const seatOf = (room: Room, playerId: string) => room.table.seats.findIndex((s) => s && s.playerId === playerId);
export const seatedIds = (room: Room) => room.table.seats.flatMap((s) => (s ? [s.playerId] : []));

function clockKey(t: E.Table) {
  return `${t.handNo}:${t.stage}:${t.toAct}:${t.currentBet}:${t.board.length}`;
}

// Call after anything changed the table. `ran` means a hand was dealt or played on.
function after(room: Room, now: number, credits: Credit[], ran: boolean) {
  const t = room.table;
  const r = t.lastResult;
  if (r && r.cashouts.length) {
    for (const c of r.cashouts) credits.push({ playerId: c.playerId, amount: c.amount });
    r.cashouts = [];
  }
  // After an all-in the next hand also waits for the run-out to be shown, street by street.
  if (ran && t.stage === "waiting") room.nextHandAt = now + (r && r.shown.length ? PAUSE_SHOWDOWN_MS : PAUSE_QUICK_MS) + E.runoutMs(r?.runoutFrom);
  room.rev += 1;
  if (t.stage === "waiting") {
    room.clockKey = "";
  } else {
    const k = clockKey(t);
    if (k !== room.clockKey) {
      room.clockKey = k; // someone new is to act: their clock starts now
      room.clockAt = now;
    }
  }
}

// ---------------------------------------------------------------- what players do

export function sit(
  room: Room,
  now: number,
  seatIndex: number,
  playerId: string,
  name: string,
  stack: number,
  limits: { min: number; max: number }
): string | null {
  if (!Number.isInteger(stack) || stack < limits.min) return "That is less than the smallest buy-in.";
  if (stack > limits.max) return "That is more than the largest buy-in.";
  const err = E.sitDown(room.table, seatIndex, playerId, name, stack);
  if (err) return err;
  room.seen[playerId] = now;
  if (room.table.stage === "waiting") room.nextHandAt = Math.max(room.nextHandAt, now + 1_500);
  room.rev += 1;
  return null;
}

export function rebuy(room: Room, now: number, playerId: string, amount: number, maxBuyIn: number): string | null {
  const i = seatOf(room, playerId);
  if (i < 0) return "You are not seated.";
  const s = room.table.seats[i]!;
  if (!Number.isInteger(amount) || amount <= 0) return "Choose an amount.";
  if (s.stack + amount > maxBuyIn) return "That would take you over the largest buy-in.";
  const err = E.topUp(room.table, i, amount);
  if (err) return err;
  room.seen[playerId] = now;
  if (room.table.stage === "waiting") room.nextHandAt = Math.max(room.nextHandAt, now + 1_500);
  room.rev += 1;
  return null;
}

export function act(room: Room, now: number, playerId: string, action: E.Action, credits: Credit[]): string | null {
  const i = seatOf(room, playerId);
  if (i < 0) return "You are not seated.";
  room.seen[playerId] = now;
  const err = E.act(room.table, i, action);
  if (err) return err;
  after(room, now, credits, true);
  return null;
}

export function leave(room: Room, now: number, playerId: string, credits: Credit[]): string | null {
  const i = seatOf(room, playerId);
  if (i < 0) return "You are not seated.";
  const playing = room.table.stage !== "waiting";
  const res = E.standUp(room.table, i);
  if (res.error) return res.error;
  if (res.cashout > 0) credits.push({ playerId, amount: res.cashout });
  delete room.seen[playerId];
  after(room, now, credits, playing);
  return null;
}

// A player who is shown to have gone (or died): out of the seat, and the chips they had go with them.
// With `forfeit` the chips are not paid back at all (used when a player starts a new life).
export function removePlayer(room: Room, now: number, playerId: string, credits: Credit[], forfeit = false) {
  const i = seatOf(room, playerId);
  if (i < 0) return;
  if (forfeit) room.table.seats[i]!.stack = 0;
  leave(room, now, playerId, credits);
}

// ---------------------------------------------------------------- the passing of time

const age = (room: Room, playerId: string, now: number) => now - (room.seen[playerId] ?? 0);

// True if tick() would change anything. Lets a plain "look at the table" request stay a cheap read.
export function needsTick(room: Room, now: number): boolean {
  const t = room.table;
  for (const s of t.seats) {
    if (!s) continue;
    const a = age(room, s.playerId, now);
    if (a > GONE_MS) return true;
    if (a > IDLE_MS && !s.sittingOut) return true;
    if (a <= IDLE_MS && s.sittingOut && s.stack > 0) return true;
  }
  if (t.stage === "waiting") return E.canStartHand(t) && now >= room.nextHandAt;
  if (t.toAct < 0) return false;
  const s = t.seats[t.toAct];
  if (!s) return true;
  return now - room.clockAt > ACTION_MS || age(room, s.playerId, now) > IDLE_MS;
}

export function tick(room: Room, now: number, rng: (n: number) => number, dead: Set<string>, credits: Credit[]) {
  const t = room.table;
  for (let i = 0; i < E.SEATS; i++) {
    const s = t.seats[i];
    if (!s) continue;
    const a = age(room, s.playerId, now);
    if (dead.has(s.playerId) || a > GONE_MS) {
      leave(room, now, s.playerId, credits);
    } else if (a > IDLE_MS) {
      if (!s.sittingOut) {
        s.sittingOut = true;
        room.rev += 1;
      }
    } else if (s.sittingOut && s.stack > 0) {
      s.sittingOut = false;
      room.rev += 1;
    }
  }
  for (let guard = 0; guard < 60; guard++) {
    if (t.stage === "waiting") {
      if (E.canStartHand(t) && now >= room.nextHandAt) {
        E.startHand(t, rng);
        after(room, now, credits, true);
        continue;
      }
      break;
    }
    if (t.toAct < 0) break;
    const s = t.seats[t.toAct];
    if (!s) break;
    if (now - room.clockAt > ACTION_MS || age(room, s.playerId, now) > IDLE_MS) {
      E.autoAct(t);
      after(room, now, credits, true);
      continue;
    }
    break;
  }
}

// ---------------------------------------------------------------- what one player sees

export type RoomView = E.TableView & {
  rev: number;
  clockMsLeft: number | null;
  nextHandInMs: number | null;
  mySeat: number;
};

export function view(room: Room, playerId: string, now: number): RoomView {
  const t = room.table;
  const v = E.viewFor(t, playerId);
  return {
    ...v,
    rev: room.rev,
    clockMsLeft: t.stage !== "waiting" && t.toAct >= 0 ? Math.max(0, ACTION_MS - (now - room.clockAt)) : null,
    nextHandInMs: t.stage === "waiting" && E.canStartHand(t) ? Math.max(0, room.nextHandAt - now) : null,
    mySeat: seatOf(room, playerId)
  };
}

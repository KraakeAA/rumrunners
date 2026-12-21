// Where the two human checks are kept while a player is doing them. Server only, in memory: the answers never leave the server.
import { randomUUID } from "crypto";

export type Puzzle = { id: string; cards: string[]; picks: number[]; rank: string; exp: number };
type Sum = { ans: number; q: string; exp: number };
type State = { stage1Until: number; sum?: Sum; puzzle?: Puzzle };

const store = new Map<string, State>();
const TEN_MIN = 10 * 60_000;

const RANKS = ["A", "2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K"];
const SUITS = ["S", "H", "D", "C"];
const WORD: Record<string, string> = { A: "Aces", "10": "Tens", J: "Jacks", Q: "Queens", K: "Kings", "9": "Nines", "8": "Eights", "7": "Sevens" };
const ASKABLE = ["A", "K", "Q", "J", "10", "9", "8", "7"];

const pick = <T,>(a: T[]): T => a[Math.floor(Math.random() * a.length)];

export function getState(userId: string): State {
  const now = Date.now();
  let s = store.get(userId);
  if (!s) {
    s = { stage1Until: 0 };
    store.set(userId, s);
  }
  if (s.sum && s.sum.exp < now) s.sum = undefined;
  if (s.puzzle && s.puzzle.exp < now) s.puzzle = undefined;
  if (store.size > 5000) for (const [k, v] of store) if (v.stage1Until < now && !v.sum && !v.puzzle) store.delete(k);
  return s;
}

export const passedStage1 = (userId: string) => getState(userId).stage1Until > Date.now();
export const markStage1 = (userId: string) => {
  const s = getState(userId);
  s.stage1Until = Date.now() + TEN_MIN;
  s.sum = undefined;
};
export const clearState = (userId: string) => void store.delete(userId);

// Step 1 without Turnstile: a small sum.
export function makeSum(userId: string): string {
  const s = getState(userId);
  if (!s.sum) {
    const a = 3 + Math.floor(Math.random() * 7);
    const b = 3 + Math.floor(Math.random() * 7);
    s.sum = { ans: a + b, q: `What is ${a} + ${b}?`, exp: Date.now() + TEN_MIN };
  }
  return s.sum.q;
}
export const checkSum = (userId: string, answer: unknown) => {
  const s = getState(userId);
  const ok = !!s.sum && Number(answer) === s.sum.ans;
  s.sum = undefined;
  return ok;
};

// Step 2: six face-up cards, tap the two of a named rank. Card names stay on the server; the page only gets pictures.
export function makePuzzle(userId: string): { id: string; prompt: string } {
  const s = getState(userId);
  if (!s.puzzle) {
    const rank = pick(ASKABLE);
    const suits = [...SUITS].sort(() => Math.random() - 0.5).slice(0, 2);
    const cards: string[] = suits.map((su) => rank + su);
    const others = RANKS.filter((r) => r !== rank).sort(() => Math.random() - 0.5).slice(0, 4);
    for (const r of others) cards.push(r + pick(SUITS));
    const order = cards.map((_, i) => i).sort(() => Math.random() - 0.5);
    const shuffled = order.map((i) => cards[i]);
    const picks = shuffled.map((c, i) => (c.slice(0, -1) === rank ? i : -1)).filter((i) => i >= 0);
    s.puzzle = { id: randomUUID(), cards: shuffled, picks, rank, exp: Date.now() + TEN_MIN };
  }
  return { id: s.puzzle.id, prompt: `Tap the two ${WORD[s.puzzle.rank] ?? s.puzzle.rank}` };
}
export function checkPuzzle(userId: string, id: unknown, chosen: unknown): boolean {
  const s = getState(userId);
  const p = s.puzzle;
  s.puzzle = undefined; // one try per puzzle, so a script can't guess its way through
  if (!p || p.id !== id || !Array.isArray(chosen)) return false;
  const c = [...new Set(chosen.map(Number))].filter((n) => Number.isInteger(n)).sort((a, b) => a - b);
  const a = [...p.picks].sort((x, y) => x - y);
  return c.length === a.length && c.every((v, i) => v === a[i]);
}
export function puzzleCard(userId: string, id: string, i: number): string | null {
  const p = getState(userId).puzzle;
  if (!p || p.id !== id || i < 0 || i >= p.cards.length) return null;
  return p.cards[i];
}

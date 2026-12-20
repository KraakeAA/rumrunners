// Assignments: small jobs for small money. Take a job, do what it asks, report back and get paid. One new job an hour.
// Pure data and helpers, shared by the server and the browser. Nothing here needs a database change: each player's
// current job is kept as one row in the Settings table (see the assignments route).

export const ASSIGN_WAIT_MS = 60 * 60 * 1000; // a new job can be taken an hour after the last one was taken

export type AssignKind = "crimes" | "thefts" | "ship" | "crates" | "travel" | "gym";

// A kind of job. {n} and {city} are filled in when the job is handed out.
export type Template = {
  kind: AssignKind;
  n: number; // how many (1 for ship and travel)
  minRank: number; // the lowest rank that is given it, so nobody gets a job they can't do yet
  pay: number; // 1 is the usual wage; a harder job pays more
  xp: number; // a small amount of experience for finishing it
  client: string; // who is offering the work
  title: string; // the short heading on the contract
  text: string; // what the client says
  done: string; // what the client says when you report back
};

export const TEMPLATES: Template[] = [
  { kind: "crimes", n: 3, minRank: 1, pay: 0.8, xp: 5, client: "Mick the Fixer", title: "Commit {n} crimes", text: "A man needs to see some nerve. Show him {n} jobs done and come back.", done: "Word gets round fast. He's heard, and he pays." },
  { kind: "crimes", n: 5, minRank: 1, pay: 1, xp: 6, client: "Mick the Fixer", title: "Commit {n} crimes", text: "Pull off {n} jobs today and report back.", done: "He nods. Not bad for the day's work." },
  { kind: "crimes", n: 8, minRank: 2, pay: 1.5, xp: 8, client: "Nell", title: "Commit {n} crimes", text: "Keep busy: {n} jobs, and not a word to the law.", done: "Eight jobs and no coppers at the door. She pays up." },
  { kind: "crimes", n: 12, minRank: 4, pay: 2.2, xp: 12, client: "Jock", title: "Commit {n} crimes", text: "The boss wants a busy day from you. {n} jobs, then come and see me.", done: "A busy day, and a good one. He counts out your share." },
  { kind: "thefts", n: 1, minRank: 3, pay: 1.8, xp: 8, client: "Jock", title: "Steal a car", text: "I need a motor. Don't ask what for. Steal one and come and tell me about it.", done: "He walks round it twice and pays." },
  { kind: "thefts", n: 2, minRank: 5, pay: 3, xp: 12, client: "Jock", title: "Steal {n} cars", text: "Two motors, and nobody the wiser. Bring them back to me.", done: "Two motors in one day. He is pleased." },
  { kind: "ship", n: 1, minRank: 3, pay: 3, xp: 12, client: "Mick the Fixer", title: "Steal a car and ship it to {city}", text: "Send it by rail freight. Tell me when it lands.", done: "The car turned up in {city} without a scratch. He pays." },
  { kind: "crates", n: 2, minRank: 4, pay: 1.5, xp: 6, client: "Nell", title: "Sell {n} crates of booze", text: "The cellar is getting full. Move {n} crates and I'll make it worth your while.", done: "She's seen the empties and pays you." },
  { kind: "crates", n: 4, minRank: 5, pay: 2.5, xp: 10, client: "Nell", title: "Sell {n} crates of booze", text: "Thirsty customers. Sell {n} crates and report back.", done: "A good day's trade. She pays up." },
  { kind: "crates", n: 6, minRank: 6, pay: 3.2, xp: 14, client: "Nell", title: "Sell {n} crates of booze", text: "A big order has come in. Shift {n} crates before the weekend.", done: "She counts the money twice, then smiles." },
  { kind: "travel", n: 1, minRank: 1, pay: 1.2, xp: 5, client: "Mick the Fixer", title: "Get yourself to {city}", text: "Take the train and come and tell me when you're there.", done: "He didn't think you'd make it that fast. He pays." },
  { kind: "gym", n: 100, minRank: 1, pay: 1, xp: 5, client: "Jock", title: "Put in a session at the Gymnasium", text: "You look soft. Put in a good session and report back.", done: "A bit of colour in your face. He pays." },
  { kind: "gym", n: 220, minRank: 3, pay: 1.8, xp: 9, client: "Jock", title: "Train hard at the Gymnasium", text: "Train hard and come back when you're done.", done: "You walk in like a man who means it. He pays." }
];

// How hard a job looks on its card, from what it pays.
export function difficultyOf(pay: number): "EASY" | "FAIR" | "HARD" {
  return pay < 1.3 ? "EASY" : pay < 2.4 ? "FAIR" : "HARD";
}

// A player's name with the fixers, from how many jobs they have finished.
export function standingFor(done: number): string {
  if (done >= 100) return "Legend";
  if (done >= 60) return "Trusted";
  if (done >= 30) return "Reliable";
  if (done >= 10) return "Known";
  return "Unknown";
}

export type AssignStats = { done: number; earned: number };

export function parseAssignStats(raw: string | null | undefined): AssignStats {
  try {
    const v = JSON.parse(raw ?? "") as Partial<AssignStats>;
    return { done: Math.max(0, Math.floor(Number(v.done) || 0)), earned: Math.max(0, Math.floor(Number(v.earned) || 0)) };
  } catch {
    return { done: 0, earned: 0 };
  }
}

// What is stored for a player. text and done are kept as written when the job was handed out.
export type AssignState = {
  kind: AssignKind;
  n: number;
  city: string | null;
  text: string;
  done: string;
  pay: number;
  xp: number;
  client: string;
  title: string;
  tag: string;
  startedAt: number;
  collected: boolean; // paid, or given up
  base: { thefts: number; crates: number; gym: number };
};

export function fill(s: string, n: number, city: string | null): string {
  return s.replace(/\{n\}/g, String(n)).replace(/\{city\}/g, city ?? "");
}

// The wage for one job. It rises with rank, a little: £100 at the bottom, a few hundred pounds near the top.
export function assignmentPay(rankLevel: number, pay: number): number {
  const base = 100 + 60 * Math.max(0, Math.min(13, rankLevel) - 1);
  return Math.max(10, Math.round((base * pay) / 10) * 10);
}

export function parseAssignState(raw: string | null | undefined): AssignState | null {
  if (!raw) return null;
  try {
    const v = JSON.parse(raw) as Partial<AssignState>;
    if (typeof v.kind !== "string" || typeof v.n !== "number" || typeof v.text !== "string" || typeof v.startedAt !== "number" || typeof v.pay !== "number") return null;
    const b = (v.base && typeof v.base === "object" ? v.base : {}) as Partial<AssignState["base"]>;
    return {
      kind: v.kind as AssignKind,
      n: v.n,
      city: typeof v.city === "string" ? v.city : null,
      text: v.text,
      done: typeof v.done === "string" ? v.done : "Job done.",
      pay: v.pay,
      xp: typeof v.xp === "number" ? v.xp : 0,
      client: typeof v.client === "string" ? v.client : "Mick the Fixer",
      title: typeof v.title === "string" ? v.title : v.text,
      tag: typeof v.tag === "string" ? v.tag : "FAIR",
      startedAt: v.startedAt,
      collected: !!v.collected,
      base: { thefts: b.thefts ?? 0, crates: b.crates ?? 0, gym: b.gym ?? 0 }
    };
  } catch {
    return null;
  }
}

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
  text: string;
  done: string; // what the man says when you report back
};

export const TEMPLATES: Template[] = [
  { kind: "crimes", n: 3, minRank: 1, pay: 0.8, text: "A man needs to see some nerve. Commit {n} crimes and come back.", done: "Word gets round fast. He's heard, and he pays." },
  { kind: "crimes", n: 5, minRank: 1, pay: 1, text: "Pull off {n} crimes today and report back.", done: "He nods. Not bad for the day's work." },
  { kind: "crimes", n: 8, minRank: 2, pay: 1.5, text: "Keep busy: {n} crimes, and not a word to the law.", done: "Eight jobs and no coppers at the door. He pays up." },
  { kind: "crimes", n: 12, minRank: 4, pay: 2.2, text: "The boss wants a busy day from you. Commit {n} crimes and report back.", done: "A busy day, and a good one. He counts out your share." },
  { kind: "thefts", n: 1, minRank: 3, pay: 1.8, text: "Steal a car and come and tell me about it.", done: "He walks round it twice and pays." },
  { kind: "thefts", n: 2, minRank: 5, pay: 3, text: "Steal {n} cars and report back.", done: "Two motors in one day. He is pleased." },
  { kind: "ship", n: 1, minRank: 3, pay: 3, text: "Steal a car and ship it to {city} by rail freight. Report back when it gets there.", done: "The car turned up in {city} without a scratch. He pays." },
  { kind: "crates", n: 2, minRank: 4, pay: 1.5, text: "Sell {n} crates of booze and come back.", done: "He's seen the empties and pays you." },
  { kind: "crates", n: 4, minRank: 5, pay: 2.5, text: "Sell {n} crates of booze and report back.", done: "A good day's trade. He pays up." },
  { kind: "travel", n: 1, minRank: 1, pay: 1.2, text: "Get yourself to {city}. Take the train and come and tell me when you're there.", done: "He didn't think you'd make it that fast. He pays." },
  { kind: "gym", n: 100, minRank: 1, pay: 1, text: "You look soft. Put in a good session at the Gymnasium and report back.", done: "A bit of colour in your face. He pays." },
  { kind: "gym", n: 220, minRank: 3, pay: 1.8, text: "Train hard at the Gymnasium and come back when you're done.", done: "You walk in like a man who means it. He pays." }
];

// What is stored for a player. text and done are kept as written when the job was handed out.
export type AssignState = {
  kind: AssignKind;
  n: number;
  city: string | null;
  text: string;
  done: string;
  pay: number;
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
      startedAt: v.startedAt,
      collected: !!v.collected,
      base: { thefts: b.thefts ?? 0, crates: b.crates ?? 0, gym: b.gym ?? 0 }
    };
  } catch {
    return null;
  }
}

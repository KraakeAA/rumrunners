import type { Prisma } from "@prisma/client";

// Crews (gangs). Only a few can exist at once, so a place in one is worth having.
export const MAX_CREWS = 10;

// A crew run by the head administrator uses the separate Staff slot, so there can be
// 10 other crews plus that one. Use this when counting crews against MAX_CREWS.
export const COUNTED_CREWS: Prisma.CrewWhereInput = {
  NOT: { leader: { is: { user: { is: { isAdmin: true, staffRole: "HEAD_ADMIN" } } } } }
};
export const MAX_MEMBERS = 24;
export const CREW_COST = 250000;
// What it costs the leader to change the crew's name, or its colour. Each change is paid for separately.
export const CREW_CHANGE_COST = 10_000_000;

// Layers: walls of members that protect the council and the boss from being shot (see src/lib/crew-layers.ts).
export const MAX_COUNCIL = 3;
export const BETRAY_BULLETS = 100; // an inside kill: the bullets it costs to shoot the rung next to you
export const MAX_ENFORCERS = 6; // the layer between the members and the council
export const LAYER_FEE = 250_000; // paid from the crew bank at the start of every hour the walls stand
export const LAYER_HOUR_MS = 60 * 60 * 1000;
export const CREW_OVERDRAFT = 24 * LAYER_FEE; // a day of fees (£6,000,000): the bank can owe this much for the layers only; past it the whole crew falls
export const LAYER_WARMUP_MS = 24 * 60 * 60 * 1000; // switching layers on, until the walls go up. Free, and it can be cancelled.
export const REVIVE_COUNT_MS = 24 * 60 * 60 * 1000; // someone who has just come back to life doesn't count towards a wall for this long
export const LOCKDOWN_MS = 2 * 60 * 60 * 1000; // after a member is shot dead the crew is locked down for this long

// The crew tax the leader can set: a percent of members' crime and organised crime winnings, paid into the crew bank.
export const CREW_TAX_OPTIONS = [0, 5, 10, 15] as const;
export const MAX_QUESTIONS = 5;
export const MAX_QUESTION_LENGTH = 120;
export const MAX_ANSWER_LENGTH = 300;
export const MAX_MOTTO_LENGTH = 500;

const NAME = /^[A-Za-z0-9][A-Za-z0-9 '&.\-]{1,22}[A-Za-z0-9.]$/;

// The colours a crew can pick. The colour is the crew's banner on every member's profile.
export const CREW_COLOURS = [
  "#7a0f0f", "#b01818", "#d83a2e", "#e8704a",
  "#8a4b12", "#c98a1e", "#d9c24a", "#7a8a1e",
  "#2f6b2a", "#1f8a6a", "#1f6f8a", "#2a4fa0",
  "#4a2f8a", "#8a2f8a", "#b0306a", "#555555",
  "#3d0f0f", "#c0504d", "#ff7f50", "#f4a460",
  "#b8860b", "#e6c229", "#f0e68c", "#9acd32",
  "#556b2f", "#228b22", "#3cb371", "#20b2aa",
  "#008b8b", "#00bcd4", "#4682b4", "#1e90ff",
  "#000080", "#483d8b", "#6a5acd", "#9370db",
  "#c71585", "#ff69b4", "#8b4513", "#a0522d",
  "#e8e0d0", "#c0c0c0", "#808080", "#2b2b2b",
  "#0b3d3d", "#4b0082", "#800000", "#ffd700"
];

export function cleanCrewName(raw: unknown): string | null {
  const name = String(raw ?? "").replace(/\s+/g, " ").trim();
  return NAME.test(name) ? name : null;
}

export function isCrewColour(raw: unknown): raw is string {
  return typeof raw === "string" && CREW_COLOURS.includes(raw);
}

export function cleanQuestions(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((q) => String(q ?? "").replace(/\s+/g, " ").trim().slice(0, MAX_QUESTION_LENGTH))
    .filter((q) => q.length > 0)
    .slice(0, MAX_QUESTIONS);
}

export function questionsOf(stored: unknown): string[] {
  return Array.isArray(stored) ? stored.map((q) => String(q)) : [];
}

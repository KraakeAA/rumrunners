// Timers: everything a player waits on, shown in Profile > Timers and (the ones they pick) on the menu.
// Pure data and helpers, shared by the server and the browser.

export type TimerRow = {
  key: string; // stable id, e.g. "crime:pickpocket", "theft:2", "oc", "bar:gin"
  name: string;
  group: string;
  seconds: number; // 0 when it is ready
  ready: string; // what to show when it is ready ("Ready", "Free", "Clear")
  page: string | null; // the menu page it belongs to, so tapping it goes there
};

// The groups, in the order they are listed.
export const TIMER_GROUPS = [
  "Missions",
  "Crimes",
  "Major Crimes",
  "Auto Theft",
  "Organised Crime",
  "Travel and Jail",
  "Items",
  "Speakeasy",
  "Brothel",
  "Bank"
];

// What a player sees on the menu before they have picked anything.
export const DEFAULT_MENU_TIMERS = ["mission", "jail", "oc", "train", "drive"];

export const TIMER_KEY_RE = /^[a-z0-9:_-]{1,40}$/;
export const MAX_MENU_TIMERS = 100;

// The picks saved on the player. Nothing saved yet means the default set; an empty list means none.
export function menuTimersOf(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [...DEFAULT_MENU_TIMERS];
  const out: string[] = [];
  for (const v of raw) {
    if (typeof v === "string" && TIMER_KEY_RE.test(v) && !out.includes(v)) out.push(v);
    if (out.length >= MAX_MENU_TIMERS) break;
  }
  return out;
}

// 45s, 3m 05s, 2h 10m 05s
export function timerClock(total: number): string {
  const s = Math.max(0, Math.floor(total));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  if (h > 0) return `${h}h ${String(m).padStart(2, "0")}m ${String(sec).padStart(2, "0")}s`;
  if (m > 0) return `${m}m ${String(sec).padStart(2, "0")}s`;
  return `${sec}s`;
}

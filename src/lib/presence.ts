// Online: playing. Idle: the game is open but nothing has been touched for 5 minutes. Offline: the game is closed.
export const OPEN_MS = 5 * 60 * 1000;
export const IDLE_MS = 5 * 60 * 1000;

export type PresenceState = "online" | "idle" | "offline";

export function presenceState(updatedAt: Date, lastActive: Date | null | undefined, now = Date.now()): PresenceState {
  // The game pings every 30 seconds while it is open. Silence for 5 minutes means it has been closed.
  if (now - updatedAt.getTime() >= OPEN_MS) return "offline";
  if (!lastActive || now - lastActive.getTime() >= IDLE_MS) return "idle";
  return "online";
}

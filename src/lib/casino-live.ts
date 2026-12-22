// Lets a casino owner's page update the moment someone plays at their casino, without a refresh. Server only.
// A play calls pushCasino(); every owner page that is open on that casino hears about it and reloads its figures.
// This lives in memory, which is right while the game runs as one server. It is kept on globalThis so every route sees the same list.
type Listener = () => void;
const g = globalThis as unknown as { __rrCasinoLive?: Map<string, Set<Listener>> };
const subs = (g.__rrCasinoLive ??= new Map<string, Set<Listener>>());
const keyOf = (city: string, game: string) => `${city}|${game}`;

export function subscribeCasino(city: string, game: string, fn: Listener): () => void {
  const key = keyOf(city, game);
  const set = subs.get(key) ?? new Set<Listener>();
  set.add(fn);
  subs.set(key, set);
  return () => {
    set.delete(fn);
    if (set.size === 0) subs.delete(key);
  };
}

// Called from inside a play, a moment before it is saved, so the news goes out a fraction later, once it has been.
export function pushCasino(city: string, game: string): void {
  const set = subs.get(keyOf(city, game));
  if (!set || set.size === 0) return;
  setTimeout(() => {
    for (const fn of [...set]) {
      try {
        fn();
      } catch {
        /* a closed page */
      }
    }
  }, 250);
}

// ---- Who is at a casino right now ----
// Each casino page the player has open pings every 15 seconds. Anyone who has not pinged for 40 seconds is gone.
// Counted as different players, so two tabs from one player is still one. Memory only, like the owner line above.
const hg = globalThis as unknown as { __rrCasinoHere?: Map<string, Map<string, number>> };
const here = (hg.__rrCasinoHere ??= new Map<string, Map<string, number>>());
const HERE_MS = 40_000;

export function markHere(city: string, game: string, playerId: string): void {
  const key = keyOf(city, game);
  let who = here.get(key);
  if (!who) {
    who = new Map<string, number>();
    here.set(key, who);
  }
  who.set(playerId, Date.now());
}

// A player who moves to another casino leaves the last one at once.
export function leaveOthers(city: string, game: string, playerId: string): void {
  const keep = keyOf(city, game);
  for (const [key, who] of here) {
    if (key !== keep && who.delete(playerId) && who.size === 0) here.delete(key);
  }
}

// Casino key ("City|Game") to how many players are there now. Casinos nobody is at are left out.
export function hereCounts(): Record<string, number> {
  const out: Record<string, number> = {};
  const cutoff = Date.now() - HERE_MS;
  for (const [key, who] of here) {
    for (const [id, at] of who) if (at < cutoff) who.delete(id);
    if (who.size === 0) here.delete(key);
    else out[key] = who.size;
  }
  return out;
}

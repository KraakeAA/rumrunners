// The opening film. A player who has not watched it since OPENING_FILM_FROM is shown it (once) the next time they come in.
// Watching it stamps the player with at least this date (see seenStamp), so the date can safely be set a little ahead of
// when the new film goes live: anyone who saw the OLD opening before then still gets the new one.
// To show a new opening to everyone again later, move this date to just after the new one goes live.
export const OPENING_FILM_FROM = new Date("2026-12-18T12:00:00Z");

// Has this player still to see the opening? (never seen it, or only seen the old one)
export function introDue(seenAt: Date | null | undefined): boolean {
  return !seenAt || seenAt < OPENING_FILM_FROM;
}

// The time to save when they watch it: now, but never earlier than OPENING_FILM_FROM.
export function seenStamp(): Date {
  return new Date(Math.max(Date.now(), OPENING_FILM_FROM.getTime()));
}

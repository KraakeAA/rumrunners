// The mission films catch-up. Players who were already part-way through the missions when the films went in are shown
// every film for the missions they have done, once, the next time they come in (see MissionCatchUp).
// A run with no stamp, or a stamp before MISSION_FILMS_FROM, is due. New runs are stamped when they are made (see
// api/missions), so a new player is never shown a film twice. To show them to everyone again later (for example when more
// films are added), move this date to just after the new films go live.
export const MISSION_FILMS_FROM = new Date("2026-12-18T12:00:00Z");

export function missionFilmsDue(seenAt: Date | null | undefined): boolean {
  return !seenAt || seenAt < MISSION_FILMS_FROM;
}

// The time to save once they have been shown: now, but never earlier than MISSION_FILMS_FROM.
export function missionFilmsStamp(): Date {
  return new Date(Math.max(Date.now(), MISSION_FILMS_FROM.getTime()));
}

export type FilmItem = { n: number; which: "intro" | "outro" };

// Every film they have earned, in order: each finished mission's job-given and job-done films, then the job-given film of
// the one they are in the middle of. Films that do not exist yet are skipped by the player.
export function filmsEarned(mission: number, active: boolean, total: number): FilmItem[] {
  const items: FilmItem[] = [];
  const done = Math.min(Math.max(mission - 1, 0), total);
  for (let n = 1; n <= done; n++) items.push({ n, which: "intro" }, { n, which: "outro" });
  if (active && mission >= 1 && mission <= total) items.push({ n: mission, which: "intro" });
  return items;
}

// The mission films catch-up. Players who were already part-way through the missions when films went in are shown the films
// for the missions they have done, once, the next time they come in (see MissionCatchUp).
//
// Every mission's films have a release time. A player is only shown a film if they have not been shown films since it came out
// (their stamp, filmsSeenAt, is empty or earlier than that mission's release time). So someone who has not logged in since the
// films went in sees all of them, and someone who has already seen the older ones is only shown the newer ones.
// To add the films for a new mission: add a line to RELEASES with a time just after the films go live.
// The time must be after you deploy (so nobody is marked as up to date before the films are live).
const FIRST_FILMS = new Date("2026-12-18T12:00:00Z");

const RELEASES: { upTo: number; from: Date }[] = [
  { upTo: 4, from: FIRST_FILMS }, // missions 1 to 4
  { upTo: 5, from: new Date("2026-12-19T06:00:00Z") }, // mission 5 (Wet Cargo)
  { upTo: 6, from: new Date("2026-12-19T12:00:00Z") }, // mission 6 (The Blue Parrot)
  { upTo: 7, from: new Date("2026-12-20T06:00:00Z") }, // mission 7 (Gorbals Muscle)
  { upTo: 8, from: new Date("2026-12-20T12:00:00Z") } // mission 8 (Cranes Price)
];

function releaseOf(n: number): Date {
  const hit = RELEASES.find((r) => n <= r.upTo);
  return hit ? hit.from : RELEASES[RELEASES.length - 1].from;
}

// The latest release. A player's stamp is never set earlier than this, so they are not shown a film twice.
export const MISSION_FILMS_FROM = RELEASES[RELEASES.length - 1].from;

export function missionFilmsDue(seenAt: Date | null | undefined): boolean {
  return !seenAt || seenAt < MISSION_FILMS_FROM;
}

// The time to save once they have been shown: now, but never earlier than the latest release.
export function missionFilmsStamp(): Date {
  return new Date(Math.max(Date.now(), MISSION_FILMS_FROM.getTime()));
}

export type FilmItem = { n: number; which: "intro" | "outro" };

// The films they have earned and not been shown yet, in order: each finished mission's job-given and job-done films, then the
// job-given film of the one they are in the middle of. Films that do not exist yet are skipped by the player.
export function filmsEarned(mission: number, active: boolean, total: number, seenAt: Date | null | undefined = null): FilmItem[] {
  const items: FilmItem[] = [];
  const isNew = (n: number) => !seenAt || seenAt < releaseOf(n);
  const done = Math.min(Math.max(mission - 1, 0), total);
  for (let n = 1; n <= done; n++) {
    if (!isNew(n)) continue;
    items.push({ n, which: "intro" }, { n, which: "outro" });
  }
  if (active && mission >= 1 && mission <= total && isNew(mission)) items.push({ n: mission, which: "intro" });
  return items;
}

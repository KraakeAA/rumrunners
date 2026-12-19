// The mission films catch-up. Players who were already part-way through the missions when films went in are shown the films
// for the missions they have done, once, the next time they come in (see MissionCatchUp).
//
// Every mission's films have a release time. A player is only shown a film if they have not been shown films since it came out
// (their stamp, filmsSeenAt, is empty or earlier than that mission's release time). So someone who has not logged in since the
// films went in sees all of them, and someone who has already seen the older ones is only shown the newer ones.
// To add the films for a new mission: add a line to RELEASES with a time just after the films go live.
// The time must be after you deploy (so nobody is marked as up to date before the films are live).
// All thirteen missions and the character film were remade at once, so every player is shown the films they have earned again,
// once. The time is later than any stamp the earlier films left behind, and later than the day this goes live.
const FILMS_FROM = new Date("2026-12-21T00:00:00Z");

const RELEASES: { upTo: number; from: Date }[] = [{ upTo: 13, from: FILMS_FROM }]; // missions 1 to 13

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

export type Ending = "custody" | "revenge";
// n is the mission. A character film has character: true (and n 0). The last outro also says how mission 13 ended.
export type FilmItem = { n: number; which: "intro" | "outro"; ending?: Ending; character?: boolean };

// The films they have earned and not been shown yet, in order: each finished mission's job-given and job-done films, then the
// job-given film of the one they are in the middle of. Films that do not exist yet are skipped by the player.
export function filmsEarned(
  mission: number,
  active: boolean,
  total: number,
  seenAt: Date | null | undefined = null,
  ending: Ending | null | undefined = null,
  characterDue = false
): FilmItem[] {
  const items: FilmItem[] = [];
  // The character film comes first, once.
  if (characterDue) items.push({ n: 0, which: "intro", character: true });
  const isNew = (n: number) => !seenAt || seenAt < releaseOf(n);
  const done = Math.min(Math.max(mission - 1, 0), total);
  for (let n = 1; n <= done; n++) {
    if (!isNew(n)) continue;
    items.push({ n, which: "intro" }, n === 13 ? { n, which: "outro", ending: ending ?? "revenge" } : { n, which: "outro" });
  }
  if (active && mission >= 1 && mission <= total && isNew(mission)) items.push({ n: mission, which: "intro" });
  return items;
}

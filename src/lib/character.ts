// Who you play as: a man or a woman. Picked once, on the character screen after the opening scene. It only changes the pictures.
// The man's pictures are in public/images/characters/, the woman's in public/images/characters/woman/,
// with the same file names (unarmed-plain.webp, thompson-leather-coat.webp and so on).

export type Gender = "man" | "woman";
export const GENDERS: Gender[] = ["man", "woman"];

export function genderOf(v: unknown): Gender {
  return v === "woman" ? "woman" : "man";
}

const MAN_DIR = "/images/characters";
const WOMAN_DIR = "/images/characters/woman";

// The pictures to try, best first, for one outfit (e.g. "thompson-leather-coat").
// A woman's picture that hasn't been uploaded yet falls back to her plain picture, then to the man's.
export function characterSrcs(gender: Gender | string | null | undefined, file: string): string[] {
  const man = `${MAN_DIR}/${file}.webp`;
  if (genderOf(gender) !== "woman") return [man];
  return [`${WOMAN_DIR}/${file}.webp`, `${WOMAN_DIR}/unarmed-plain.webp`, man];
}

// The two characters' names and stories, shown on the character screen and in their own cut scene.
export const CHARACTER_INFO: Record<Gender, { name: string; nick: string; from: string; tagline: string }> = {
  man: { name: "Jack Mallory", nick: "Ace", from: "Bermondsey, London", tagline: "Docker. Soldier. Done taking orders." },
  woman: { name: "Evelyn Hart", nick: "Evie", from: "Soho, London", tagline: "Singer. Bookkeeper. Keeper of secrets." }
};

// Everyone who picked before this moment is asked to pick again (and sees the new cut scene) the next time
// they come in. To make everyone choose again in future, set this to the current date and time.
export const CHARACTER_RESET_AT = new Date("2026-12-16T17:30:00Z");

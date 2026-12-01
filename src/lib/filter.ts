// A short list of words that are not allowed in letters, forum posts or profile text.
// Add more to the list as needed. Whole words only, so ordinary words are not caught.
const BANNED = [
  "nigger",
  "niggers",
  "nigga",
  "niggas",
  "faggot",
  "faggots",
  "kike",
  "kikes",
  "chink",
  "chinks",
  "tranny",
  "trannies",
  "retard",
  "retards",
  "spastic",
  "spastics",
  "paki",
  "pakis"
];

const NORMAL: Record<string, string> = { "0": "o", "1": "i", "3": "e", "4": "a", "5": "s", "7": "t", "@": "a", "$": "s" };

// True if the text contains a banned word, even with simple letter swaps (n1gger, f@ggot).
export function hasBannedWord(text: string): boolean {
  const swapped = text
    .toLowerCase()
    .replace(/[013457@$]/g, (c) => NORMAL[c] ?? c)
    .replace(/[^a-z\s]/g, "");
  const words = swapped.split(/\s+/);
  if (words.some((w) => BANNED.includes(w))) return true;
  // Catch letters spread out, such as "n i g g e r".
  const joined = swapped.replace(/\s+/g, "");
  return BANNED.some((w) => w.length >= 5 && joined.includes(w));
}

export const BANNED_MESSAGE = "That contains language that isn't allowed here. Please reword it.";

// Racetrack colours. Shared by the server (to draw a winner) and the browser (to show them).
// `mult` is the total returned for a winning bet, stake included: bet 100 on yellow and win, get 200 back.
// Back a colour that pays N and it wins exactly 1 time in N: yellow 1 in 2, orange 1 in 3 ... green 1 in 11.

export type RaceColour = { key: string; label: string; mult: number; hex: string; text: string };

export const RACE_COLOURS: RaceColour[] = [
  { key: "yellow", label: "Yellow", mult: 2, hex: "#f2d322", text: "#1b1b18" },
  { key: "orange", label: "Orange", mult: 3, hex: "#f08a1c", text: "#1b1b18" },
  { key: "blue", label: "Blue", mult: 4, hex: "#2f6fe0", text: "#ffffff" },
  { key: "cyan", label: "Cyan", mult: 5, hex: "#25c8d8", text: "#1b1b18" },
  { key: "white", label: "White", mult: 6, hex: "#f2f2ee", text: "#1b1b18" },
  { key: "red", label: "Red", mult: 7, hex: "#dc2f25", text: "#ffffff" },
  { key: "black", label: "Black", mult: 8, hex: "#1a1a1a", text: "#ffffff" },
  { key: "pink", label: "Pink", mult: 9, hex: "#f47bb7", text: "#1b1b18" },
  { key: "purple", label: "Purple", mult: 10, hex: "#8a3fd0", text: "#ffffff" },
  { key: "green", label: "Green", mult: 11, hex: "#2ea84a", text: "#ffffff" }
];

export const RACE_TOP_MULTIPLIER = 11;

export const raceColour = (key: string) => RACE_COLOURS.find((c) => c.key === key);

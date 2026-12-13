// Football betting: the numbers shared by the page and the server. No database in here.

export const SPORTS_MIN_BET = 100;
export const SPORTS_MAX_BET = 100_000;
export const SPORTS_MAX_OPEN = 30;

// The house keeps about 6% of everything bet.
const OVERROUND = 1.06;

export type SportsPick = "home" | "draw" | "away";
export const SPORTS_PICKS: SportsPick[] = ["home", "draw", "away"];

// A team's league record: [played, points, goals for, goals against].
export type TeamForm = [number, number, number, number];

// How strong a team looks from its table record. Zero means average.
function strength(f?: TeamForm): number {
  if (!f || f[0] < 3) return 0;
  const [played, points, gf, ga] = f;
  return (points / played - 1.35) * 0.7 + ((gf - ga) / played) * 0.5;
}

// Home win, draw and away win prices for a match. Home advantage is built in.
export function matchOdds(home?: TeamForm, away?: TeamForm): { home: number; draw: number; away: number } {
  const d = strength(home) - strength(away) + 0.3;
  const e = 1 / (1 + Math.exp(-d * 1.6));
  const pDraw = Math.max(0.12, 0.28 * Math.exp(-(d * d) / 2.2));
  let pHome = Math.max(0.04, e - pDraw / 2);
  let pAway = Math.max(0.04, 1 - e - pDraw / 2);
  const sum = pHome + pDraw + pAway;
  pHome /= sum;
  pAway /= sum;
  const pD = pDraw / sum;
  const price = (p: number) => Math.round(Math.min(40, Math.max(1.05, 1 / (p * OVERROUND))) * 100) / 100;
  return { home: price(pHome), draw: price(pD), away: price(pAway) };
}

export const pickLabel = (pick: string, home: string, away: string) =>
  pick === "home" ? `${home} to win` : pick === "away" ? `${away} to win` : "Draw";

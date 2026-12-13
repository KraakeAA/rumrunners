import { randomInt } from "crypto";
import { PLINKO_RISKS, plinkoTable } from "@/lib/plinko-tables";

// Plinko. The house (Rumrunners) runs it, so nobody can own it. The server drops the ball: it picks left or right at
// every row of pegs, and where the ball lands decides the payout. The page just plays back the path it is given.

// One ball. Every row is a fair left (0) or right (1), so the pocket it lands in follows the bell curve.
export function dropPlinko(rows: number, risk: string) {
  const r = PLINKO_RISKS.find((k) => k === risk);
  const table = r ? plinkoTable(rows, r) : null;
  if (!r || !table) throw new Error("Choose how many rows and how much risk.");
  const path: number[] = [];
  let bin = 0;
  for (let i = 0; i < rows; i++) {
    const side = randomInt(2);
    path.push(side);
    bin += side;
  }
  return { rows, risk: r, path, bin, multiplier: table[bin] };
}

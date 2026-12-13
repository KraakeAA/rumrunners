// Plinko's payout boards. Nothing secret is in here, so the page uses it too, to show what every pocket pays.
// Every table pays back about 90% over time, so the house keeps about a tenth of everything wagered. Higher risk means smaller wins in the middle and a much bigger one at the edge.

export type PlinkoRisk = "low" | "medium" | "high";
export const PLINKO_RISKS: PlinkoRisk[] = ["low", "medium", "high"];
export const PLINKO_ROWS = [8, 10, 12, 14, 16];

// The multiplier for each pocket, left to right. A pocket's multiplier is how many times your bet you are paid.
export const PLINKO_TABLES: Record<PlinkoRisk, Record<number, number[]>> = {
  low: {
    8: [5.3, 2.1, 1.1, 0.8, 0.5, 0.8, 1.1, 2.1, 5.3],
    10: [7.6, 2.9, 1.6, 0.8, 0.8, 0.7, 0.8, 0.8, 1.6, 2.9, 7.6],
    12: [8.9, 3.9, 2.2, 1.3, 0.9, 0.8, 0.6, 0.8, 0.9, 1.3, 2.2, 3.9, 8.9],
    14: [12, 5.8, 3.2, 1.6, 1.2, 0.8, 0.8, 0.7, 0.8, 0.8, 1.2, 1.6, 3.2, 5.8, 12],
    16: [15, 7.6, 3.7, 2.3, 1.4, 1.0, 0.8, 0.8, 0.8, 0.8, 0.8, 1.0, 1.4, 2.3, 3.7, 7.6, 15]
  },
  medium: {
    8: [12, 2.9, 0.9, 0.6, 0.6, 0.6, 0.9, 2.9, 12],
    10: [21, 5.2, 2.0, 0.8, 0.6, 0.6, 0.6, 0.8, 2.0, 5.2, 21],
    12: [30, 8.8, 3.3, 1.4, 0.8, 0.7, 0.5, 0.7, 0.8, 1.4, 3.3, 8.8, 30],
    14: [50, 16, 5.8, 2.3, 1.3, 0.8, 0.6, 0.6, 0.6, 0.8, 1.3, 2.3, 5.8, 16, 50],
    16: [89, 28, 11, 4.0, 1.9, 1.1, 0.8, 0.6, 0.6, 0.6, 0.8, 1.1, 1.9, 4.0, 11, 28, 89]
  },
  high: {
    8: [22, 3.7, 0.9, 0.5, 0.3, 0.5, 0.9, 3.7, 22],
    10: [40, 7.9, 2.0, 0.8, 0.5, 0.4, 0.5, 0.8, 2.0, 7.9, 40],
    12: [82, 16, 4.4, 1.6, 0.7, 0.5, 0.4, 0.5, 0.7, 1.6, 4.4, 16, 82],
    14: [139, 29, 8.2, 2.8, 1.3, 0.7, 0.5, 0.5, 0.5, 0.7, 1.3, 2.8, 8.2, 29, 139],
    16: [1000, 45, 12, 4.7, 2.2, 1.1, 0.6, 0.6, 0.5, 0.6, 0.6, 1.1, 2.2, 4.7, 12, 45, 1000]
  }
};

export function plinkoTable(rows: number, risk: PlinkoRisk): number[] | null {
  return PLINKO_TABLES[risk]?.[rows] ?? null;
}

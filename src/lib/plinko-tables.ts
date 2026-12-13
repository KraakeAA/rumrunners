// Plinko's payout boards. Nothing secret is in here, so the page uses it too, to show what every pocket pays.
// Every table pays back about 96% over time. Higher risk means smaller wins in the middle and a much bigger one at the edge.

export type PlinkoRisk = "low" | "medium" | "high";
export const PLINKO_RISKS: PlinkoRisk[] = ["low", "medium", "high"];
export const PLINKO_ROWS = [8, 10, 12, 14, 16];

// The multiplier for each pocket, left to right. A pocket's multiplier is how many times your bet you are paid.
export const PLINKO_TABLES: Record<PlinkoRisk, Record<number, number[]>> = {
  low: {
    8: [6.0, 2.2, 1.2, 0.8, 0.6, 0.8, 1.2, 2.2, 6.0],
    10: [8.0, 3.1, 1.7, 1.0, 0.8, 0.7, 0.8, 1.0, 1.7, 3.1, 8.0],
    12: [10, 4.2, 2.2, 1.4, 1.0, 0.8, 0.7, 0.8, 1.0, 1.4, 2.2, 4.2, 10],
    14: [13, 6.4, 3.3, 1.8, 1.4, 0.9, 0.8, 0.7, 0.8, 0.9, 1.4, 1.8, 3.3, 6.4, 13],
    16: [16, 7.9, 4.1, 2.4, 1.5, 1.2, 0.9, 0.8, 0.8, 0.8, 0.9, 1.2, 1.5, 2.4, 4.1, 7.9, 16]
  },
  medium: {
    8: [13, 3.1, 1.1, 0.6, 0.6, 0.6, 1.1, 3.1, 13],
    10: [20, 5.5, 2.1, 1.0, 0.6, 0.6, 0.6, 1.0, 2.1, 5.5, 20],
    12: [33, 9.4, 3.6, 1.6, 0.9, 0.7, 0.5, 0.7, 0.9, 1.6, 3.6, 9.4, 33],
    14: [55, 17, 6.1, 2.7, 1.4, 0.9, 0.6, 0.6, 0.6, 0.9, 1.4, 2.7, 6.1, 17, 55],
    16: [100, 29, 12, 4.4, 2.1, 1.2, 0.9, 0.6, 0.6, 0.6, 0.9, 1.2, 2.1, 4.4, 12, 29, 100]
  },
  high: {
    8: [25, 3.9, 1.0, 0.5, 0.3, 0.5, 1.0, 3.9, 25],
    10: [45, 8.4, 2.2, 0.9, 0.5, 0.4, 0.5, 0.9, 2.2, 8.4, 45],
    12: [90, 18, 4.7, 1.7, 0.8, 0.5, 0.4, 0.5, 0.8, 1.7, 4.7, 18, 90],
    14: [150, 32, 8.9, 3.0, 1.4, 0.8, 0.5, 0.5, 0.5, 0.8, 1.4, 3.0, 8.9, 32, 150],
    16: [1000, 50, 14, 5.0, 2.3, 1.2, 0.7, 0.6, 0.5, 0.6, 0.7, 1.2, 2.3, 5.0, 14, 50, 1000]
  }
};

export function plinkoTable(rows: number, risk: PlinkoRisk): number[] | null {
  return PLINKO_TABLES[risk]?.[rows] ?? null;
}

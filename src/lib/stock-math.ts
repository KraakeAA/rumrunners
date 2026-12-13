// The maths for how buying and selling moves a share price. Nothing secret is in here, so the page uses it too,
// to work out what a trade will cost before it is made.
//
// "Pressure" is shares bought minus shares sold, fading with a half-life. The price is pushed by tanh(pressure / depth),
// and a trade is paid at the average price across the push it causes. That way buying and selling straight back
// costs nothing but the broker fee: there is no way to pump a price with your own money and sell into it.

export const PRESSURE_DEPTH = 4000; // shares it takes to move a price most of the way to its limit
export const PRESSURE_MAX = 0.3; // buying and selling can move a price by at most 30% either way
export const PRESSURE_HALF_LIFE_MS = 45 * 60_000; // old trades count half as much after 45 minutes

// ln(cosh(x)) without overflowing for big numbers.
function lnCosh(x: number): number {
  const a = Math.abs(x);
  return a + Math.log1p(Math.exp(-2 * a)) - Math.LN2;
}

// How far the price is pushed (0.05 = 5% up) for a given pressure.
export function impactAt(pressure: number): number {
  return PRESSURE_MAX * Math.tanh(pressure / PRESSURE_DEPTH);
}

// The average push while pressure moves from p0 to p1.
export function averageImpact(p0: number, p1: number): number {
  if (Math.abs(p1 - p0) < 1e-9) return impactAt(p0);
  return (PRESSURE_MAX * PRESSURE_DEPTH * (lnCosh(p1 / PRESSURE_DEPTH) - lnCosh(p0 / PRESSURE_DEPTH))) / (p1 - p0);
}

// Pressure at a moment, from the trades made before it. Each trade is { qty: + bought / - sold, at: milliseconds }.
export function pressureAt(trades: { qty: number; at: number }[], when: number): number {
  let p = 0;
  for (const t of trades) {
    if (t.at > when) continue;
    p += t.qty * Math.pow(0.5, (when - t.at) / PRESSURE_HALF_LIFE_MS);
  }
  return p;
}

export const money2 = (n: number) => Math.round(n * 100) / 100;

// What buying (qty > 0) or selling (qty < 0) shares costs or pays in total, given the price with no pressure on it.
export function tradeValue(fair: number, pressure: number, qty: number): { total: number; average: number } {
  const average = Math.max(0.5, fair * (1 + averageImpact(pressure, pressure + qty)));
  // Cash is whole pounds, so a trade is rounded to the nearest pound (never less than £1).
  return { total: Math.max(1, Math.round(average * Math.abs(qty))), average };
}

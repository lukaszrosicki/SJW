// Modern spike: deterministic trigonometry for building hill geometry (docs/spikes/MODERN_FIZYKA.md §2).
// Only + − × ÷ (IEEE-exact on every engine), no Math.sin/cos/tan. The flight model itself needs no trig at all:
// directions come from unit vectors normalised with Math.sqrt (also IEEE-exact).

export const PI = 3.141592653589793;
export const rad = (deg: number): number => (deg * PI) / 180;

/** sin(x) by Taylor series after range reduction to [−π/2, π/2]; |error| < 1e-15 there. */
export function sinRad(x: number): number {
  const twoPi = 2 * PI;
  let r = x - twoPi * Math.floor(x / twoPi + 0.5); // [−π, π]
  if (r > PI / 2) r = PI - r;
  else if (r < -PI / 2) r = -PI - r;
  const r2 = r * r;
  let term = r;
  let sum = r;
  for (let n = 1; n <= 12; n++) {
    term = (-term * r2) / ((2 * n) * (2 * n + 1));
    sum += term;
  }
  return sum;
}

export const cosRad = (x: number): number => sinRad(x + PI / 2);
export const sinDeg = (d: number): number => sinRad(rad(d));
export const cosDeg = (d: number): number => cosRad(rad(d));
export const tanDeg = (d: number): number => sinDeg(d) / cosDeg(d);

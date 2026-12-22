// The profile as a curve (pure): height at x, parallel curves and the bands between two of them.
import type { Pt } from './path';

export type Fn = (x: number) => number;

/** y(x) of a polyline; outside it the end value holds */
export function yOf(pts: readonly Pt[]): Fn {
  const p = [...pts].sort((a, b) => a[0] - b[0]);
  const n = p.length;
  return (x) => {
    if (!n) return 0;
    if (x <= (p[0] as Pt)[0]) return (p[0] as Pt)[1];
    if (x >= (p[n - 1] as Pt)[0]) return (p[n - 1] as Pt)[1];
    let lo = 0;
    let hi = n - 1;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if ((p[mid] as Pt)[0] <= x) lo = mid;
      else hi = mid;
    }
    const a = p[lo] as Pt;
    const b = p[hi] as Pt;
    return b[0] === a[0] ? a[1] : a[1] + ((x - a[0]) / (b[0] - a[0])) * (b[1] - a[1]);
  };
}

/** x = a, a + step, ..., b (b always included) */
export function span(a: number, b: number, step: number): number[] {
  const out: number[] = [];
  for (let x = a; x < b - 1e-6; x += step) out.push(x);
  if (b >= a) out.push(b);
  return out;
}

export const sample = (f: Fn, a: number, b: number, step = 3): Pt[] => span(a, b, step).map((x) => [x, f(x)] as Pt);

/**
 * The curve parallel to y = f(x), `d` px below it measured along the normal (negative = above). The two ends stay at a and b
 * (the offset is vertical there, corrected for the slope), so a band ends in a straight cut.
 */
export function parallel(f: Fn, a: number, b: number, d: number, step = 3): Pt[] {
  return span(a, b, step).map((x, i, all) => {
    const lo = Math.max(a, x - 2);
    const hi = Math.min(b, x + 2);
    const slope = (f(hi) - f(lo)) / Math.max(1e-6, hi - lo);
    const len = Math.hypot(1, slope);
    if (i === 0 || i === all.length - 1) return [x, f(x) + d * len] as Pt;
    return [x - (d * slope) / len, f(x) + d / len] as Pt;
  });
}

/** the closed outline between a top and a bottom curve */
export const between = (top: readonly Pt[], bottom: readonly Pt[]): Pt[] => [...top, ...[...bottom].reverse()];

export const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v));
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
export const smooth01 = (t: number): number => {
  const c = clamp(t, 0, 1);
  return c * c * (3 - 2 * c);
};

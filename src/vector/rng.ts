// Seeded randomness of the vector scenes: no Math.random, the same recipe gives the same shapes.

export interface Rng {
  /** 0..1 */
  next(): number;
  range(a: number, b: number): number;
  int(a: number, b: number): number;
}

/** mulberry32; `salt` gives every part of the scene its own stream, so one knob does not reshuffle the rest */
export function makeRng(seed: number, salt: number): Rng {
  let a = (Math.imul(seed | 0, 0x9e3779b1) ^ Math.imul((salt + 1) | 0, 1597334677)) | 0;
  const next = (): number => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const range = (lo: number, hi: number): number => lo + (hi - lo) * next();
  return { next, range, int: (lo, hi) => Math.min(hi, Math.floor(range(lo, hi + 1))) };
}

/** smooth 1-D value noise, -1..1, for rolling lines (period in the units of x) */
export function makeWave(seed: number, salt: number): (x: number, period: number) => number {
  const at = (i: number): number => {
    let n = (Math.imul(i | 0, 374761393) + Math.imul(seed | 0, 668265263) + Math.imul(salt | 0, 1442695041)) | 0;
    n = Math.imul(n ^ (n >>> 13), 1274126177);
    n ^= n >>> 16;
    return ((n >>> 0) / 4294967296) * 2 - 1;
  };
  return (x, period) => {
    const t = x / period;
    const i = Math.floor(t);
    const f = t - i;
    const u = f * f * (3 - 2 * f);
    return at(i) * (1 - u) + at(i + 1) * u;
  };
}

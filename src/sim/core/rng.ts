// Seeded PRNG (mulberry32). Replaces Pascal random()/Math.random — same seed => same stream.

export class Rng {
  /** 32-bit internal state */
  state: number;

  constructor(seed: number) {
    this.state = seed >>> 0;
  }

  clone(): Rng {
    return new Rng(this.state);
  }

  /** float in [0, 1) */
  next(): number {
    this.state = (this.state + 0x6d2b79f5) >>> 0;
    let t = this.state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  /** SJ3: random(n) — integer in [0, n-1]; random(0) = 0 */
  rand(n: number): number {
    return n > 0 ? Math.floor(this.next() * n) : 0;
  }
}

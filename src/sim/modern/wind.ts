// Modern spike: wind as an air-velocity vector (docs/spikes/MODERN_FIZYKA.md §5).
// HUD/FIS convention: positive = headwind ("pod narty"), negative = tailwind. The air moves along the slope under the
// jumper (towards the inrun for a headwind). Fluctuation: discrete Ornstein–Uhlenbeck process + rare gusts that kick the
// pose (like SJ3 TUULI: rand(15) − 6). Only the seeded Rng (no Math.random), + − × ÷ and sqrt.
import { Rng } from '../core';
import { DT } from './constants';

export interface WindSetup {
  /** mean wind, m/s, FIS sign (+ headwind) */
  mean: number;
  /** standard deviation of the slow fluctuation, m/s */
  sigma: number;
  /** gusts per second in flight (expected) */
  gustRate: number;
}

export const CALM: WindSetup = { mean: 0, sigma: 0, gustRate: 0 };

export interface WindState {
  setup: WindSetup;
  /** current deviation from the mean, m/s */
  dev: number;
  /** current wind, m/s (FIS sign) */
  value: number;
}

/** correlation time of the fluctuation, s */
const TAU = 1.5;
/** uniform(−0.5, 0.5)·√12 has unit variance */
const SQRT12 = Math.sqrt(12);

export function createWind(setup: WindSetup): WindState {
  return { setup, dev: 0, value: setup.mean };
}

/** advance one tick; draws exactly one number from rng when sigma > 0 */
export function stepWind(w: WindState, rng: Rng, gustMul: number): WindState {
  const s = w.setup;
  if (s.sigma <= 0) return { ...w, value: s.mean };
  const a = DT / TAU;
  const n = (rng.next() - 0.5) * SQRT12;
  const dev = w.dev * (1 - a) + s.sigma * gustMul * Math.sqrt(2 * a) * n;
  return { setup: s, dev, value: s.mean + dev };
}

/** gust in flight? returns the pose kick (SJ3 units) or 0; draws one number (two when it fires) */
export function gustKick(w: WindState, rng: Rng, gustMul: number): number {
  const p = w.setup.gustRate * gustMul * DT;
  if (p <= 0) return 0;
  if (rng.next() >= p) return 0;
  return rng.rand(15) - 6; // SJ3 TUULI: −6…+8
}

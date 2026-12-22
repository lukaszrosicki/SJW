// SJ3: TUULI.PAS — Alusta / Siirra / Hae. Mutating helpers; `step()` in jump.ts works on a clone.
import { Rng, cosDeg, roundHalfAway } from './core';

export interface WindState {
  /** SJ3: traja1/traja2 — angle drift range, degrees */
  rangeMin: number;
  rangeMax: number;
  /** SJ3: windy — gustiness index 0..119 */
  gustiness: number;
  /** SJ3: voim — strength 0..49 */
  strength: number;
  /** SJ3: tkulma — current angle, degrees */
  angle: number;
  /** SJ3: tsuun — drifting up */
  rising: boolean;
  /** SJ3: value — −49..+49; > 0 = tailwind (w plecy, hurts), < 0 = headwind (pod narty, helps). HUD shows −value/10 m/s per FIS (positive = headwind). Formulas in jump.ts are unchanged from SJ3. */
  value: number;
}

/** SJ3: Alusta */
export function createWind(rng: Rng): WindState {
  const t1 = rng.rand(180);
  const t2 = rng.rand(120);
  const rangeMin = t1 - t2;
  const rangeMax = t1 + t2;
  const angle = rng.rand(t2 * 2) + rangeMin;
  const strength = rng.rand(50);
  const rising = rng.rand(2) === 0;
  return { rangeMin, rangeMax, gustiness: t2, strength, angle, rising, value: 0 };
}

/** SJ3: Siirra (drift only) */
export function driftWind(w: WindState, rng: Rng): void {
  if (w.rising && w.angle > w.rangeMax) w.rising = false;
  if (!w.rising && w.angle < w.rangeMin) w.rising = true;
  if (rng.rand(50) === 0) w.rising = !w.rising;
  const d = rng.rand(4) / 5;
  w.angle += w.rising ? d : -d;
}

/** SJ3: Hae = Siirra + value */
export function sampleWind(w: WindState, rng: Rng): void {
  driftWind(w, rng);
  w.value = roundHalfAway(cosDeg(w.angle) * w.strength);
}

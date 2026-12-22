// Judging & points — Classic SJ3 (docs/01 §8). All values are x10 (195 = 19.5 points).
import { Rng, roundHalfAway } from './core';

export const LANDING_NONE = 0;
export const LANDING_TELEMARK = 1;
export const LANDING_TWO_FEET = 2;

export const FALL_NONE = 0;
export const FALL_NO_LANDING = 1;
export const FALL_BAD_LANDING = 2;
export const FALL_RISK = 3;

export interface StyleInput {
  /** 195 minus gust / telemark deductions (SJ3: tyylip[1]) */
  styleBase: number;
  landing: number;
  fall: number;
  distanceDm: number;
  kr: number;
}

export interface Score {
  /** five judges, x10 (SJ3: tyylip[1..5]) */
  judges: number[];
  /** sum of the 3 middle judges, x10 */
  style: number;
  /** distance points, x10 */
  distancePoints: number;
  /** style + distance points, x10 */
  total: number;
}

/** from this K on a hill is for ski flying and has the FIS points of one: 120 at K, 1.2 for a metre (docs/01 §8) */
export const FLYING_K = 165;
/** the points of a jump to K */
export const pointsAtK = (kr: number): number => (kr >= FLYING_K ? 120 : 60);
/** the points of a metre (SJ3: 180 / K) */
export const metrePoints = (kr: number): number => (kr >= FLYING_K ? 1.2 : 180 / kr);

/** x10; SJ3: 60 points at K, 0 at 2/3 K */
export function distancePoints(distanceDm: number, kr: number): number {
  return roundHalfAway((pointsAtK(kr) + (distanceDm / 10 - kr) * metrePoints(kr)) * 10);
}

export function judgeStyle(inp: StyleInput, rng: Rng): { judges: number[]; style: number } {
  let base = inp.styleBase;
  const shortCount = roundHalfAway((inp.kr + inp.kr / 20 - inp.distanceDm / 10) / 6);
  base -= 5 * Math.max(0, shortCount);
  if (inp.fall > FALL_NONE) base -= 100;
  else if (inp.landing === LANDING_TWO_FEET) base -= 15 + rng.rand(2) * 5;
  const judges = [base];
  for (let i = 1; i < 5; i++) judges.push(base - (rng.rand(4) - 1) * 5);
  for (let i = 0; i < 5; i++) judges[i] = Math.min(200, Math.max(0, judges[i] as number));
  const sorted = [...judges].sort((a, b) => a - b);
  const style = (sorted[1] as number) + (sorted[2] as number) + (sorted[3] as number);
  return { judges, style };
}

export function scoreJump(inp: StyleInput, rng: Rng): Score {
  const { judges, style } = judgeStyle(inp, rng);
  const dp = distancePoints(inp.distanceDm, inp.kr);
  return { judges, style, distancePoints: dp, total: style + dp };
}

// What the judges take off a Modern jump before their own opinions (docs/10 §8a): an unsteady flight, a landing that was not
// ready, and the technique of a weaker athlete (ModernMods.styleAir / styleLand). SJ3 knows the same two faults: a gust that
// moved the jumper and a telemark that was not finished (SJ3.PAS: tyylip[1]). x10 points, in steps of half a point.
import type { ModernJump } from './jump';

/** SJ3: tyylip[1] starts at 19.5 */
export const STYLE_BASE = 195;

export interface StyleCuts {
  /** flight and landing together, x10, a multiple of 5 */
  total: number;
  /** seen in this jump */
  air: number;
  landing: number;
  /** the technique of the athlete */
  skill: number;
}

/** mean distance from the steady pose → points off */
const AIR_STEPS: readonly (readonly [number, number])[] = [[25, 15], [12, 10], [3, 5]];
/** pose at the touchdown of a telemark below this → points off (from 285 it is finished: 34 ticks before the ground; below 160 it is a fall) */
const TELEMARK_STEPS: readonly (readonly [number, number])[] = [[230, 10], [285, 5]];
/** equivalent landing height above the safe one from which the knees give way, m */
const HARD_LANDING = 1.5;

/** how far the pose was from the steady band on average (SJ3 bodyAngle units) */
export const flightOff = (m: ModernJump): number => (m.offTicks > 0 ? m.offSum / m.offTicks : 0);

export function styleCuts(m: ModernJump): StyleCuts {
  const off = flightOff(m);
  const air = AIR_STEPS.find(([from]) => off >= from)?.[1] ?? 0;
  let landing = 0;
  if (m.phase === 'landed') {
    if (m.landing === 1) landing = TELEMARK_STEPS.find(([below]) => m.pose < below)?.[1] ?? 0;
    if (m.hEq > m.c.hSafe + HARD_LANDING) landing += 5;
  }
  const skill = m.mods.styleAir + m.mods.styleLand;
  return { total: 5 * Math.round((air + landing + skill) / 5), air, landing, skill };
}

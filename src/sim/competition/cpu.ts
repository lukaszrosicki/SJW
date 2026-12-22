// CPU jumpers (docs/01 §9, docs/17 §2): the SJ3 "brain" driving the same Modern physics with the same inputs as the player.
// No physics bonuses: it only decides when to press which key. Deterministic: its own seeded Rng.
// SJ3's numbers are ticks, and the same ticks cost 0.2 K on a K60 but 0.45 K on a K200, so every hill has a HillTuning
// (jury.ts): how much of the SJ3 mistakes the field makes there and from which distance on a landing is hard.
import { Rng, nsqrt, roundHalfAway } from '../core';
import { findLanding } from '../poses';
import { NO_INPUT, type JumpInput } from '../jump';
import { slope } from '../hill';
import { DT, chord, groundTangent, heightAboveGround, ticksToEdge, type ModernJump, type ModernJumpState } from '../modern';
import { LEVEL_SHIFT, type Difficulty } from './difficulty';
import { hillTuning, type HillTuning } from './jury';

export interface CpuSkill {
  /** SJ3: skill — press the take-off this many ticks before the edge (16 = perfect, more = too early) */
  skill: number;
  /** SJ3: reflex — correct the pose every this many flight ticks */
  reflex: number;
  flop: boolean;
}

/** SJ3 pose band: LentoAnim(kulma1) = 107 ⇔ bodyAngle 50..61 */
export const POSE_LO = 50;
export const POSE_HI = 61;
/**
 * Modern deviation from SJ3 (docs/17 §2): FindLanding is a height in px, but the Modern arc ends steeper and a landing
 * needs 18–27 ticks to be prepared, so the threshold is read as time: start when the ground is ≤ threshold × this ticks away.
 */
export const LAND_TICKS_PER_PX = 2.5;
/**
 * ... but at most this many (about 35 real ones, see BRAKED; telemark needs 27, two feet 18): where the slope at K is gentle
 * SJ3 would stand up much earlier, and in Modern a long upright glide steepens the path and makes the landing harder
 */
export const LAND_TICKS_MAX = 50;
/** SJ3: a take-off this many ticks before the edge is perfect */
export const PERFECT_LEAD = 16;
/** the reflex of the best of the strength list; what is above it is the mistake */
export const BEST_REFLEX = 7;
/** a landing comes after this share of the ticks predicted from the closing speed: standing up brakes the jumper */
export const BRAKED = 0.7;
/** no landing before this many flight ticks (the table and the first metres) */
export const MIN_LAND_TICKS = 20;

/** ticks to the ground at the current closing speed against the slope below (as the reference bots see it) */
function ticksToGround(m: ModernJump): number {
  const [tx, ty] = groundTangent(m.hill, m.x);
  const approach = m.vy - (m.vx * ty) / tx;
  return approach > 0 ? heightAboveGround(m) / (approach * DT) : Infinity;
}

/** SJ3 (SJ3.PAS hyppy): skill, reflex and flop of the jumper at position p (1 = strongest) */
export function cpuSkill(p: number, d: Difficulty, rng: Rng): CpuSkill {
  const pel = p + LEVEL_SHIFT[d.level];
  const k = 100 / d.strength;
  let temp = rng.rand(80); // SJ3: temp
  temp -= rng.rand(24 * pel);
  temp -= rng.rand(12 * pel);
  temp -= rng.rand(10 * pel);
  temp = 63 - temp;
  let skill = Math.min(16, 17 - roundHalfAway(nsqrt(temp) / 4)); // SJ3: skill
  if (k !== 1) skill = Math.max(1, 16 - roundHalfAway((16 - skill) * k));
  let reflex = roundHalfAway((34 + pel + rng.rand(10)) / 5); // SJ3: reflex
  if (k !== 1) reflex = Math.max(2, roundHalfAway(reflex * k));
  // SJ3: floppihyppy
  const flop = rng.rand(Math.max(2, roundHalfAway((300 - pel) / k))) === 0;
  if (flop) skill = 17 + rng.rand(3 + Math.floor(pel / 25));
  return { skill, reflex, flop };
}

export interface CpuBrain extends CpuSkill {
  rng: Rng;
  /** SJ3: clanding — 0 not decided yet, 2 = decided on two feet */
  clanding: 0 | 2;
  pressed: boolean;
  /** of the hill under the jumper, taken on the first tick */
  tuning?: HillTuning;
}

/** `tuning`: only the measurement of the hill itself (jury.ts) gives it, everybody else gets the hill's own on the first tick */
export function createCpuBrain(p: number, d: Difficulty, seed: number, tuning?: HillTuning): CpuBrain {
  const rng = new Rng((seed ^ 0x2c1b3a77) >>> 0);
  return { ...cpuSkill(p, d, rng), rng, clanding: 0, pressed: false, tuning };
}

/** the take-off of this jumper on this hill, ticks before the edge */
export const leadOn = (b: CpuSkill, t: HillTuning): number => PERFECT_LEAD - (PERFECT_LEAD - b.skill) * t.ease;

/** the ticks between two pose corrections of this jumper on this hill (not a whole number) */
export const reflexOn = (b: CpuSkill, t: HillTuning): number => Math.max(1, BEST_REFLEX + (b.reflex - BEST_REFLEX) * t.ease);

/** the jumper sees that it will come down beyond the safe distance of the hill */
function goesTooFar(m: ModernJump, ticks: number, t: HillTuning): boolean {
  return ticks < Infinity && chord(m.x + m.vx * DT * ticks * BRAKED, m.y + m.vy * DT * ticks * BRAKED) > t.safe;
}

/**
 * The input of the next tick. At most one discrete key per tick (like the player's keyboard), so a watched CPU jump
 * and a simulated one are the same jump.
 */
export function cpuInput(j: ModernJumpState, b: CpuBrain): JumpInput {
  const inp: JumpInput = { ...NO_INPUT };
  const m = j.modern;
  const tuning = (b.tuning ??= hillTuning(j.hill, m.hill));
  if (m.phase === 'bar') {
    inp.start = true;
  } else if (m.phase === 'inrun') {
    // SJ3: take off when matka > −(skill · speed · 0.01)
    if (!b.pressed && m.v > 0 && ticksToEdge(m) <= leadOn(b, tuning)) b.pressed = true;
    inp.takeoff = b.pressed;
  } else if (m.phase === 'flight' && m.flightTicks > 0) {
    const height = j.heightAboveGround; // px, like SJ3
    if (m.landing === 0) {
      const ticks = ticksToGround(m);
      let threshold = findLanding(slope(j.hill, j.x)); // SJ3: FindLanding
      if (b.clanding === 2) threshold = roundHalfAway(threshold * 0.6);
      // SJ3: kumpualastulovarmistus
      // Modern: a low arc stays within 4 px of the ground right after the table, so the safety also needs the ground closing in
      if (j.distX > 3 && height < 4 && m.flightTicks > MIN_LAND_TICKS && ticks < Infinity) {
        inp.landTwoFeet = true;
        return inp;
      }
      if (m.flightTicks > MIN_LAND_TICKS && ticks <= Math.min(LAND_TICKS_MAX, threshold * LAND_TICKS_PER_PX)) {
        if (b.clanding === 2) inp.landTwoFeet = true;
        else if (goesTooFar(m, ticks, tuning) || b.rng.rand(250) < threshold * Math.floor(threshold / 10)) b.clanding = 2;
        else inp.landTelemark = true;
        if (inp.landTelemark || inp.landTwoFeet) return inp;
      }
    }
    // SJ3: automatic jumper angle differentiating (every `reflex` flight ticks)
    const reflex = reflexOn(b, tuning);
    if (Math.floor(m.flightTicks / reflex) > Math.floor((m.flightTicks - 1) / reflex)) {
      if (m.pose > POSE_HI) inp.rotateForward = true;
      else if (m.pose < POSE_LO) inp.rotateBack = true;
    }
  }
  return inp;
}

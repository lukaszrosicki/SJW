// Modern: scripted players (gate placement, calibration, later CPU; docs/10_FIZYKA_MODERN.md §7). Deterministic, like SJ3 CPU (§9):
// press the take-off `lead` ticks before the edge, correct the pose every `reflex` ticks towards a band, start the
// landing when the ground is `landTicks` ticks away.
import { DT } from './constants';
import { heightAboveGround, stepModern, type ModernInput, type ModernJump } from './jump';
import { groundTangent } from './track';

export interface Bot {
  name: string;
  /** take-off pressed so that the edge comes `lead` ticks later (16 = perfect); 0 = never */
  lead: number;
  /** pose band (SJ3 units): above hi → right, below lo → left */
  lo: number;
  hi: number;
  /** pose correction every `reflex` ticks */
  reflex: number;
  /** landing key when the predicted time to the ground is ≤ landTicks */
  landTicks: number;
  landing: 'telemark' | 'twoFeet';
}

export const BOTS: Record<string, Bot> = {
  // perfect timing, holds the SJ3 sweet spot 50–61 (pose 52), quick reflex
  ideal: { name: 'ideal', lead: 16, lo: 50, hi: 61, reflex: 2, landTicks: 32, landing: 'telemark' },
  // 2 ticks late, one notch upright (pose 65), slower corrections
  good: { name: 'good', lead: 14, lo: 55, hi: 70, reflex: 5, landTicks: 32, landing: 'telemark' },
  // 4 ticks early, pose 81
  average: { name: 'average', lead: 20, lo: 72, hi: 90, reflex: 8, landTicks: 26, landing: 'twoFeet' },
  // 6 ticks late, pose 101
  weak: { name: 'weak', lead: 10, lo: 92, hi: 110, reflex: 12, landTicks: 26, landing: 'twoFeet' },
};

/** ticks the jumper would still need to the ground at the current approach speed */
export function ticksToGround(j: ModernJump): number {
  const [tx, ty] = groundTangent(j.hill, j.x);
  const approach = j.vy - (j.vx * ty) / tx; // vertical closing speed against the slope below
  const h = heightAboveGround(j);
  return approach > 0 ? h / (approach * DT) : Infinity;
}

/** Run a whole jump with a bot. `pressTick` (from findPressTick) makes the take-off exact. */
export function runBot(j: ModernJump, bot: Bot, pressTick: number): ModernJump {
  let landed = false;
  for (let guard = 0; guard < 70 * 120 && j.phase !== 'landed'; guard++) {
    const inp: ModernInput = {};
    if (j.phase === 'inrun') {
      if (bot.lead > 0 && j.tick + 1 === pressTick) inp.takeoff = true;
    } else if (j.flightTicks > 0) {
      if (!landed && ticksToGround(j) <= bot.landTicks) {
        landed = true;
        if (bot.landing === 'telemark') inp.telemark = true;
        else inp.twoFeet = true;
      } else if (!landed && j.flightTicks % bot.reflex === 0) {
        if (j.pose > bot.hi) inp.right = true;
        else if (j.pose < bot.lo) inp.left = true;
      }
    }
    stepModern(j, inp);
  }
  return j;
}

/**
 * Tick on which to press the take-off so that it comes `lead` ticks before the edge. Pressing changes the drag, so the
 * search replays the inrun (deterministic) — this is the "oracle" a perfect player has.
 */
export function findPressTick(make: () => ModernJump, lead: number): number {
  if (lead <= 0) return -1;
  // edge tick without a press
  const j0 = make();
  while (j0.phase === 'inrun') stepModern(j0);
  const base = j0.tick - lead + 1;
  let best = base;
  let bestErr = Infinity;
  for (let dt = 0; dt <= 6; dt++) {
    for (const t of dt === 0 ? [base] : [base - dt, base + dt]) {
      const j = make();
      while (j.phase === 'inrun') stepModern(j, { takeoff: j.tick + 1 === t });
      const err = Math.abs(j.takeoffPush - lead);
      if (err === 0) return t;
      if (err < bestErr) {
        bestErr = err;
        best = t;
      }
    }
  }
  return best;
}

export function jumpWithBot(make: () => ModernJump, bot: Bot): ModernJump {
  const t = findPressTick(make, bot.lead);
  return runBot(make(), bot, t);
}

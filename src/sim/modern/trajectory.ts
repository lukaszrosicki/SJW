// Test/report tool: the SHAPE of a flight, h(x) = vertical height above the landing hill (m) against the horizontal distance from
// the edge (m), in Classic (SJ3, docs/01) and in Modern, on the same generator-A hill. Both jumps cover the same distance: Classic
// gets the vxfinal that makes its scripted jump (calm air) land exactly where the Modern one did, so only the shape differs.
import { createJump, NO_INPUT, step, type JumpInput } from '../jump';
import { profileFromMeters, type HillDefinition } from '../hill';
import { findPressTick, type Bot } from './bots';
import type { ModernConstants } from './constants';
import { stepModern, createModernJump, type ModernJump } from './jump';
import { groundY, type ModernTrack } from './track';

export interface Curve {
  /** [x m, height above the hill m] per tick in the air */
  pts: [number, number][];
  /** hill distance of the touchdown, m */
  dist: number;
  /** horizontal distance of the touchdown, m */
  xEnd: number;
}

export interface Shape {
  hMax: number;
  /** where the highest point is, as a fraction of the horizontal flight (0 = edge, 1 = touchdown) */
  at: number;
}

export function shapeOf(c: Curve): Shape {
  let hMax = 0;
  let xm = 0;
  for (const [x, h] of c.pts) {
    if (h > hMax) {
      hMax = h;
      xm = x;
    }
  }
  return { hMax, at: xm / c.xEnd };
}

/** height at a fraction of the horizontal flight (linear) */
export function heightAt(c: Curve, u: number): number {
  const x = u * c.xEnd;
  for (let i = 1; i < c.pts.length; i++) {
    const a = c.pts[i - 1] as [number, number];
    const b = c.pts[i] as [number, number];
    if (b[0] >= x) return a[1] + ((b[1] - a[1]) * (x - a[0])) / (b[0] - a[0] || 1);
  }
  return (c.pts[c.pts.length - 1] as [number, number])[1];
}

export function modernCurve(track: ModernTrack, bot: Bot, gate = track.defaultGate, constants?: Partial<ModernConstants>): Curve {
  const make = (): ModernJump => createModernJump(track, { gate, constants });
  const t = findPressTick(make, bot.lead);
  const rec = make();
  const pts: [number, number][] = [];
  const j = rec;
  const stepOnce = botStepper(bot, t);
  for (let i = 0; i < 20000 && j.phase !== 'landed'; i++) {
    stepModern(j, stepOnce(j));
    if (j.phase !== 'inrun' && j.phase !== 'bar') pts.push([j.x, Math.max(0, groundY(track, j.x) - j.y)]);
  }
  return { pts, dist: j.distance, xEnd: (pts[pts.length - 1] as [number, number])[0] };
}

/** the input function of runBot, one tick at a time */
function botStepper(bot: Bot, pressTick: number): (j: ModernJump) => Parameters<typeof stepModern>[1] {
  let landed = false;
  return (j) => {
    const inp: NonNullable<Parameters<typeof stepModern>[1]> = {};
    if (j.phase === 'inrun') {
      if (bot.lead > 0 && j.tick + 1 === pressTick) inp.takeoff = true;
    } else if (j.flightTicks > 0) {
      const ground = groundY(j.hill, j.x) - j.y;
      if (!landed && ground < 3 && j.flightTicks > 60) {
        landed = true;
        if (bot.landing === 'telemark') inp.telemark = true;
        else inp.twoFeet = true;
      } else if (!landed && j.flightTicks % bot.reflex === 0) {
        if (j.pose > bot.hi) inp.right = true;
        else if (j.pose < bot.lo) inp.left = true;
      }
    }
    return inp;
  };
}

/** the same bot behaviour in Classic: take-off `lead` ticks before the edge, pose band, landing near the ground */
export function classicCurve(def: HillDefinition, vxfinal: number, plsave: number, bot: Bot): Curve {
  const hill = profileFromMeters({ ...def, vxfinal, plsave });
  const mpp = def.pk / 4;
  let s = createJump(hill, { gate: 15 }, 1);
  s.wind = { ...s.wind, rangeMin: 0, rangeMax: 0, angle: 0, gustiness: 0, strength: 0, rising: false, value: 0 };
  s = step(s, { ...NO_INPUT, start: true });
  const pts: [number, number][] = [];
  let ft = 0;
  let landed = false;
  for (let i = 0; i < 8000 && s.phase !== 'finished'; i++) {
    const inp: JumpInput = { ...NO_INPUT };
    if (s.phase === 'inrun' && s.takeoffTicks === 0 && -s.distX <= (bot.lead + 1) * s.speedX * 0.01) inp.takeoff = true;
    if (s.phase === 'flight') {
      ft++;
      if (!landed && s.heightAboveGround * mpp < 3 && ft > 100) {
        landed = true;
        if (bot.landing === 'telemark') inp.landTelemark = true;
        else inp.landTwoFeet = true;
      } else if (!landed && ft % bot.reflex === 0) {
        if (s.bodyAngle > bot.hi) inp.rotateForward = true;
        else if (s.bodyAngle < bot.lo) inp.rotateBack = true;
      }
    }
    s = step(s, inp);
    if (s.phase === 'flight' || (s.phase === 'finished' && s.touchdown)) pts.push([Math.max(0, s.distX * mpp), s.heightAboveGround * mpp]);
  }
  return { pts, dist: (s.touchdown?.distanceDm ?? 0) / 10, xEnd: (pts[pts.length - 1] ?? [1, 0])[0] };
}

/** Classic jump of the same distance (bisection over vxfinal); plsave from the hill's own tuning */
export function classicMatching(def: HillDefinition, dist: number, bot: Bot, plsave: number): Curve & { vxfinal: number } {
  let lo = 30;
  let hi = 260;
  for (let i = 0; i < 22; i++) {
    const mid = (lo + hi) / 2;
    if (classicCurve(def, mid, plsave, bot).dist < dist) lo = mid;
    else hi = mid;
  }
  const vx = (lo + hi) / 2;
  return { ...classicCurve(def, vx, plsave, bot), vxfinal: vx };
}

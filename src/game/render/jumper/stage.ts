// Jumper HD: decides WHAT to draw for one frame of the game (pure, no DOM — the svg renderer only executes the plan).
// Input: the JumperView of the session + the hill profile + the lowest points of the lying poses (index.json `bottoms`).
// Output: sprites back to front, each as (frame id, world position of its pivot, sim px):
//   1. the start bar (permanent, every frame);
//   2. the second ski: far ski of the V (opening smoothly after the take-off, closing before the landing) or the rear ski of
//      the telemark, behind the body; after a fall the duplicated ski that slides off separately;
//   3. the body: an original frame or an in-between pose (tween.ts: continuous bodyAngle / ponnphase), in falls lowered
//      until it touches the snow;
//   4. the (near) ski with the boots on it.
// Fall: the skis come off the fallen jumper — the sim ski runs on at least a third faster than the body (when the sim keeps
// the skis on the feet the render lets them slide ahead anyway), a duplicate ski follows slower and stops at a random place
// towards the end of the hill. The fall start lives in `FallMemo`; the randomness is a hash of the fall position, so a
// replay always looks the same.
import { hillWidth, skiOnGround, slope, type HillProfile } from '../../../sim';
import { type JumperView, KNEES_PERIOD, smoothGround } from '../../session';
import { BAR_DX, BAR_ID, BAR_START_X } from './bar';
import * as I from './ids';
import { LYING_FRAMES } from './phases';
import { VARIANT_BASE, V_LEVELS, skiBackFor, skiVariantFor, type SkiVariant } from './skiArt';
import { skiFrameAngles } from './skis';
import { GLIDE_TICKS, STEER_ID, flightFrameId, flightQ, glideFrameId, nearestFrame, skiVariantForId, takeoffFrameId, takeoffQ } from './tween';

const ANGLES = skiFrameAngles();

export interface Item {
  num: number;
  /** world position (sim px) of the sprite's pivot */
  x: number;
  y: number;
  /** turned about that point, radians, clockwise */
  turn?: number;
}

export interface FallMemo {
  /** x of the skis when the fall started; null = no fall in progress */
  x0: number | null;
  /** last view.x (a jump back = a new attempt) */
  lastX: number;
  /** the pose asked for last, the one before it and the clock of the change (glides between poses) */
  pose?: { id: number; from: number; at: number };
}
export const newFallMemo = (): FallMemo => ({ x0: null, lastX: 0 });

/** the frame shown for a pose: for a few ticks after a change the ones in between; `clock` undefined = no glides */
export function glide(memo: FallMemo, id: number, clock: number | undefined): number {
  if (clock === undefined) return id;
  // the flight chain is smooth by itself: it counts as its nearest original pose
  const key = id >= 10000 && !I.isExtra(id) ? nearestFrame(id) : id;
  const p = memo.pose;
  if (!p || clock < p.at) memo.pose = { id: key, from: key, at: clock };
  else if (p.id !== key) {
    // turning back in the middle of a glide: the same way back from where it got to
    const done = clock - p.at;
    memo.pose = { id: key, from: p.id, at: p.from === key && done < GLIDE_TICKS ? clock - (GLIDE_TICKS - done) : clock };
  }
  const now = memo.pose!;
  if (key !== id || now.from === key || clock - now.at >= GLIDE_TICKS) return id;
  return glideFrameId(now.from, key, clock - now.at);
}

/** the hands leave the hips only when the flight is really off balance (far from the steady pose of the sim), and stay out as
 * long as it lasts; a steady flight is one still silhouette */
export const STEER_FROM = 45;
export const steers = (ticks: number, bodyAngle: number): boolean => ticks > STEER_FROM && (bodyAngle > 105 || bodyAngle < 32);

export interface PlanContext {
  profile: HillProfile;
  /** a frame with this id exists in the loaded set */
  has(num: number): boolean;
  /** lowest point (px from the frame top) of every pixel column of a lying pose; undefined = not available */
  bottoms(num: number): readonly number[] | undefined;
  /** pivot of a frame (px) and its width — needed to lay a lying body on the snow */
  frame(num: number): { w: number; pivotX: number; pivotY: number } | undefined;
  memo: FallMemo;
}

/** a fallen jumper's skis slide at least this much farther than the body (1 = no extra slide) */
export const FALL_SKI_LEAD = 1.35;

/** flight ticks over which the V opens after the take-off */
export const V_OPEN_TICKS = 16;
/** the V closes while the jumper is lower than this above the ground (px): fully open at V_CLOSE_HI, closed at V_CLOSE_LO */
export const V_CLOSE_HI = 14;
export const V_CLOSE_LO = 3;

const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v));

/** open level of the V (0..V_LEVELS) for the air info of a view, V_LEVELS when unknown */
export function vLevel(view: Pick<JumperView, 'air'>): number {
  const a = view.air;
  if (!a) return V_LEVELS;
  if (a.ponn < 25) return 0;
  const opening = clamp(a.ticks / V_OPEN_TICKS, 0, 1);
  const closing = clamp((a.height - V_CLOSE_LO) / (V_CLOSE_HI - V_CLOSE_LO), 0, 1);
  return Math.round(V_LEVELS * Math.min(opening, closing));
}

/** body frame id: the original SJ3 frame, or an in-between pose of the take-off / flight chain */
export function bodyFrameId(view: Pick<JumperView, 'jumperFrame' | 'air'>, smooth: boolean): number {
  const a = view.air;
  if (!smooth || !a) return view.jumperFrame;
  if (a.ponn < 25) return takeoffFrameId(takeoffQ(a.ponn));
  // SJ3 LentoAnim 106 (body angle < 50): one distinct over-rotated pose instead of a slide along the chain
  if (view.jumperFrame === 106) return I.OVER;
  if (view.jumperFrame >= 107 && view.jumperFrame <= 113) {
    const q = flightQ(a.bodyAngle, a.ticks);
    return steers(a.ticks, a.bodyAngle) && a.height > V_CLOSE_HI ? STEER_ID + q : flightFrameId(q);
  }
  return view.jumperFrame;
}

/** joy variants B and C (session.ts joyVariant 1, 2): two poses alternating every JOY_BEAT ticks */
const JOY_POSES: readonly (readonly [number, number])[] = [
  [I.JOY_PUMP_1, I.JOY_PUMP_2],
  [I.JOY_ARMS_1, I.JOY_ARMS_2],
];
export const JOY_BEAT = 8;
/** taking the skis off (ticks of ExtraInfo.skisOff where each pose starts) */
export const SKIS_OFF_STEPS: readonly (readonly [number, number])[] = [
  [0, I.SKIS_OFF_1],
  [24, I.SKIS_OFF_2],
  [44, I.SKIS_OFF_3],
];
/** ticks of the deep crouch: the touch-down pose (114/115) first, then the crouch */
const DEEP_FROM = 2;

/** HD pose that SJ3 has no frame for (step D, ids.ts), or null when the original / in-between pose is drawn */
export function extraBodyId(view: Pick<JumperView, 'jumperFrame' | 'extra'>): number | null {
  const e = view.extra;
  if (!e) return null;
  const f = view.jumperFrame;
  // hands up for the first half of every slap, on the knees for the second
  if (e.knees !== undefined && f === 164) return e.knees % KNEES_PERIOD < KNEES_PERIOD / 2 ? I.KNEES_1 : I.KNEES_2;
  if (e.skisOff !== undefined) {
    let id: number = I.SKIS_OFF_1;
    for (const [t, n] of SKIS_OFF_STEPS) if (e.skisOff >= t) id = n;
    return id;
  }
  if (e.deep !== undefined && e.deep >= DEEP_FROM) return e.deepTele ? I.LAND_DEEP_TELE : I.LAND_DEEP_TWO;
  if (e.brake) return e.brake === 2 ? I.BRAKE_2 : I.BRAKE_1;
  if (e.joy && (f === 139 || f === 140 || f === 141)) {
    const pair = JOY_POSES[e.joy - 1];
    const t = e.joyT ?? 0;
    // the gesture plays 1–2 times (joyReps), then the jumper rides on standing (SJ3 136)
    if (pair) return t >= (e.joyReps ?? 1) * 2 * JOY_BEAT ? 136 : (pair[Math.floor(t / JOY_BEAT) % 2] as number);
  }
  return null;
}

/** deterministic pseudo-random 0..1 from a position */
export function hash01(v: number): number {
  let h = Math.imul(Math.round(v * 16) ^ 0x9e3779b9, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

/** speed of the duplicated ski relative to the sim ski, and where it stops (fraction of the way to the end of the hill) */
export function fallSkiParams(x0: number): { k: number; stop: number } {
  return { k: 0.55 + 0.3 * hash01(x0), stop: 0.5 + 0.45 * hash01(x0 + 1000) };
}

/** where the start bar stands: where the jumper of this jump sat (Modern: the gate; step 4b) */
export function barAt(view: JumperView, h: PlanContext['profile']): number {
  return (view.barX ?? BAR_START_X + (h.startColumn ?? 10) - 10) + BAR_DX;
}

export function planJumper(view: JumperView, c: PlanContext): Item[] {
  const h = c.profile;
  const items: Item[] = [];
  const add = (num: number, x: number, y: number, turn = 0): void => {
    if (c.has(num)) items.push({ num, x, y, ...(turn ? { turn } : {}) });
  };

  // 1. the permanent start bar
  const bx = barAt(view, h);
  add(BAR_ID, bx, smoothGround(h, bx));

  const extraId = extraBodyId(view);
  const wanted = extraId !== null && c.has(extraId) ? extraId : bodyFrameId(view, true);
  const shown = glide(c.memo, wanted, view.clock);
  const bodyId = c.has(shown) ? shown : wanted;
  const extra = I.isExtra(bodyId);
  const variant: SkiVariant = extra ? skiVariantFor(bodyId) : bodyId >= 10000 ? skiVariantForId(bodyId) : skiVariantFor(view.jumperFrame);
  const skiAt = (x: number, y: number, skiFrame: number, v: SkiVariant, by = 0): void => add(VARIANT_BASE[v] + skiFrame, x, y - 1, by);

  // what the ski frame lacks to the slope under it: the jumper and the skis turn together, so the skis lie on the snow
  const turn = view.groundAngle === undefined || variant === 'bare' ? 0 : view.groundAngle - ((ANGLES.get(view.skiFrame) ?? 0) * Math.PI) / 180;

  // fall bookkeeping
  const memo = c.memo;
  if (variant === 'bare' && view.split && !extra) {
    if (memo.x0 === null || view.x < memo.lastX - 2) memo.x0 = view.x;
    memo.lastX = view.x;
  } else if (variant !== 'bare') memo.x0 = null;

  // the fallen jumper's skis: A = the sim ski (pushed ahead of the body when the sim keeps it on the feet), B = the copy
  let ski = { x: view.x, y: view.y, frame: view.skiFrame };
  if (variant === 'bare' && view.split && memo.x0 !== null && !extra) {
    const x0 = memo.x0;
    const xa = Math.max(view.x, x0 + (view.bodyX - x0) * FALL_SKI_LEAD);
    if (xa !== view.x) ski = { x: xa, y: smoothGround(h, xa), frame: skiOnGround(slope(h, Math.round(xa))) };
    const { k, stop } = fallSkiParams(x0);
    const xEnd = Math.min(h.groundY.length, hillWidth(h)) - 30; // SJ3: the run-out ends 30 px before the end of the hill
    const xb = Math.min(x0 + (ski.x - x0) * k, x0 + Math.max(0, xEnd - x0) * stop);
    // 2. the second ski, behind the body
    skiAt(xb, smoothGround(h, xb), skiOnGround(slope(h, Math.round(xb))), 'bare');
  } else {
    // 2. the second ski, behind the body
    const back = skiBackFor(variant, vLevel(view));
    if (back) skiAt(view.x, view.y, view.skiFrame, back, turn);
  }

  // 3. the body
  const bodyX = view.split ? view.bodyX : view.x;
  let bodyY = (view.split ? view.bodyY : view.y) - 2;
  if (variant === 'bare' && LYING_FRAMES.has(view.jumperFrame)) {
    const b = c.bottoms(bodyId);
    const f = c.frame(bodyId);
    if (b && f) bodyY = layOnSnow(h, bodyX, bodyY, b, f.pivotX, f.pivotY);
  }
  add(bodyId, bodyX, bodyY, turn);

  // 4. the near ski (none when the jumper carries the skis)
  if (!(extra && I.extraSki(bodyId) === 'none')) skiAt(ski.x, ski.y, ski.frame, variant, turn);
  return items;
}

/**
 * Lowers (or raises) a lying body until its lowest point rests on the ground: the lowest point of pixel column i sits at
 * `top + bottoms[i]` (top = y − pivotY); it must not go below the ground at that column. Moves at most 3 px either way.
 */
export function layOnSnow(h: HillProfile, x: number, y: number, bottoms: readonly number[], pivotX: number, pivotY: number): number {
  let best = Infinity;
  for (let i = 0; i < bottoms.length; i++) {
    const b = bottoms[i] as number;
    if (b < 0) continue;
    const gx = x - pivotX + i + 0.5;
    const room = smoothGround(h, gx) - (b - pivotY); // the largest y that keeps this column above the snow
    best = Math.min(best, room);
  }
  if (!Number.isFinite(best)) return y;
  // a hair into the snow, so the body rests on it
  return clamp(best + 0.25, y - 3, y + 3);
}


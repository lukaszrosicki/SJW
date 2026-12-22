// Modern: one jump in SI units, 1 step() = 1 tick of 1/70 s (docs/10_FIZYKA_MODERN.md §3–§6).
// Deterministic: seeded Rng only, + − × ÷ and Math.sqrt / Math.floor; no trig in the tick loop (directions are unit
// vectors). Controls are SJ3's: take-off key, ← / → change the pose ×1.25 / ×0.8 (SJ3: kulma1), landing keys.
import { Rng, roundHalfAway } from '../core';
import { DT, G, MODERN, NEUTRAL_MODS, type ModernConstants, type ModernMods } from './constants';
import { chord, gateSpeed, groundTangent, groundY, inrunSAtHeight, type ModernTrack, type Pt } from './track';
import { CALM, createWind, gustKick, stepWind, type WindSetup, type WindState } from './wind';

export interface ModernInput {
  /** leave the bar */
  start?: boolean;
  takeoff?: boolean;
  left?: boolean;
  right?: boolean;
  telemark?: boolean;
  twoFeet?: boolean;
}

export type Phase = 'bar' | 'inrun' | 'flight' | 'landed';
export type FallKind = 'none' | 'noLanding' | 'badLanding' | 'risk';

export interface ModernJump {
  hill: ModernTrack;
  c: ModernConstants;
  mods: ModernMods;
  rng: Rng;
  wind: WindState;
  phase: Phase;
  tick: number;
  /** ticks since leaving the bar (SJ3 laskuri: 1–13 sitting up, then the push-off) */
  inrunTicks: number;
  // inrun
  /** arc length along the inrun, m; edge at sEdge */
  s: number;
  sEdge: number;
  /** speed along the track, m/s */
  v: number;
  /** the PHYSICS speed this jump reaches at the edge (real speed of gate + spread + modifiers × hill.speedScale), m/s */
  vEdge: number;
  /** where and how fast the ride started after the push-off (the interpolation runs from here to the edge) */
  s0: number;
  v0: number;
  /** ticks since the take-off key (1 on the press tick, SJ3: ponnistus); 0 = not pressed */
  push: number;
  // flight (x forward, y down, m; T = (0, 0))
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** SJ3 bodyAngle 0–900 */
  pose: number;
  landing: 0 | 1 | 2;
  flightTicks: number;
  // record
  /** ticks from the press to the edge, continuous (push − fraction of the last tick past the edge); 16 = perfect */
  takeoffTicks: number;
  /** integer push counter at the edge (SJ3 ponnistus) */
  takeoffPush: number;
  takeoffSpeed: number;
  vPerpTakeoff: number;
  /** maximum height above the slope, perpendicular to it, m */
  maxHeight: number;
  minPose: number;
  /** how far the pose was from the steady band, summed over the flight after it had settled (style.ts) */
  offSum: number;
  /** the part of it above the band (too upright); the rest is too low over the skis */
  offHigh: number;
  /** ticks of that part of the flight */
  offTicks: number;
  stallTicks: number;
  /** lift factor from the take-off timing (1 = perfect) */
  setup: number;
  // result
  distance: number;
  landingSpeed: number;
  vPerpLanding: number;
  hEq: number;
  risk: number;
  fall: FallKind;
}

export interface ModernJumpParams {
  gate: number;
  /**
   * createModernJump: the REAL speed at the edge instead of the gate rule, the spread and the modifiers (tests);
   * startAtHeight: the PHYSICS speed at the edge (the calibration). m/s
   */
  vEdge?: number;
  wind?: WindSetup;
  seed?: number;
  mods?: Partial<ModernMods>;
  constants?: Partial<ModernConstants>;
}

/** A jump sitting on the bar of `gate` (clamped to the gates the hill has). `onBar: false` starts it already moving (tests, bots). */
export function createModernJump(hill: ModernTrack, p: ModernJumpParams & { onBar?: boolean }): ModernJump {
  const g = Math.max(1, Math.min(hill.gateH.length, Math.round(p.gate)));
  const H = hill.gateH[g - 1];
  if (H === undefined) throw new Error(`${hill.id}: no gates placed`);
  // the REAL speed of this jump (gate, spread, modifiers), then the physics speed the flight runs on (× the hill's scale)
  const mods = { ...NEUTRAL_MODS, ...p.mods };
  const real = p.vEdge ?? Math.max(1, (gateSpeed(hill, g) + speedSpread(hill, p.seed ?? 1)) * mods.speedMul + mods.speedAdd);
  const j = startAtHeight(hill, H, { ...p, vEdge: real * hill.speedScale });
  if (p.onBar) j.phase = 'bar';
  return j;
}

/**
 * the random spread of the edge speed of one jump, m/s: three uniforms of the jump seed in their own stream (the wind and the
 * fall draws keep theirs), about ±speedSigmaKmh
 */
export function speedSpread(hill: ModernTrack, seed: number, c: ModernConstants = MODERN as ModernConstants): number {
  const r = new Rng((Math.imul(seed | 0, 2654435761) ^ 0x5eed) >>> 0);
  const u = r.next() + r.next() + r.next() - 1.5; // −1.5…1.5, σ = 0.5
  void hill;
  return (u * 2 * c.speedSigmaKmh) / 3.6;
}

/** same as createModernJump but from an arbitrary start height above T (used for gate placement) */
export function startAtHeight(hill: ModernTrack, H: number, p: Omit<ModernJumpParams, 'gate'>): ModernJump {
  const c = { ...MODERN, ...p.constants } as ModernConstants;
  return {
    hill,
    c,
    mods: { ...NEUTRAL_MODS, ...p.mods },
    rng: new Rng(p.seed ?? 1),
    wind: createWind(p.wind ?? CALM),
    phase: 'inrun',
    tick: 0,
    inrunTicks: START_HOLD,
    s: inrunSAtHeight(hill, H),
    sEdge: hill.inrun.s[hill.inrun.s.length - 1] as number,
    v: 0,
    vEdge: Math.max(1, p.vEdge ?? hill.vTarget * hill.speedScale),
    s0: 0,
    v0: 0,
    push: 0,
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    pose: 0,
    landing: 0,
    flightTicks: 0,
    takeoffTicks: 0,
    takeoffPush: 0,
    takeoffSpeed: 0,
    vPerpTakeoff: 0,
    maxHeight: 0,
    minPose: 900,
    offSum: 0,
    offHigh: 0,
    offTicks: 0,
    stallTicks: 0,
    setup: 1,
    distance: 0,
    landingSpeed: 0,
    vPerpLanding: 0,
    hEq: 0,
    risk: 0,
    fall: 'none',
  };
}

/** segment of the inrun at arc length s, with tangent and curvature at its start */
function inrunSeg(h: ModernTrack, s: number): { tx: number; ty: number; kappa: number } {
  const S = h.inrun.s;
  const P = h.inrun.pts;
  let lo = 0;
  let hi = S.length - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if ((S[mid] as number) <= s) lo = mid;
    else hi = mid;
  }
  const a = P[lo] as Pt;
  const b = P[lo + 1] as Pt;
  const len = (S[lo + 1] as number) - (S[lo] as number);
  const tx = (b[0] - a[0]) / len;
  const ty = (b[1] - a[1]) / len;
  let kappa = 0;
  if (lo + 2 < P.length) {
    const d = P[lo + 2] as Pt;
    const len2 = (S[lo + 2] as number) - (S[lo + 1] as number);
    const ux = (d[0] - b[0]) / len2;
    const uy = (d[1] - b[1]) / len2;
    // turning towards less steep (concave up) presses the skis into the track: + curvature
    kappa = (tx * uy - ty * ux) / (0.5 * (len + len2));
    kappa = -kappa;
  }
  return { tx, ty, kappa };
}

/** lift and drag areas (m²) for pose b (SJ3 units) — report §4 */
export function aeroAreas(c: ModernConstants, mods: ModernMods, b: number): { L: number; D: number } {
  const bd = b / 10;
  const dl = (bd - c.poseOpt) / c.liftWidth;
  let L = c.liftOpt / (1 + dl * dl);
  let D: number;
  if (bd >= c.poseOpt) {
    const dd = (bd - c.poseOpt) / c.dragWidth;
    D = c.dragOpt + (c.dragMax - c.dragOpt) * (1 - 1 / (1 + dd * dd));
  } else {
    D = c.dragOpt - c.dragLean * (c.poseOpt - bd);
  }
  const stall = c.stallPose + mods.stallShift;
  if (bd < stall) L *= Math.max(c.stallFloor, 1 - c.stallSlope * (stall - bd));
  return { L: L * mods.liftMul, D: D * mods.dragMul };
}

/** signed timing error outside the perfect plateau, ticks (− late, + early); a missing take-off counts as pushTicks late */
export function timingError(c: ModernConstants, mods: ModernMods, k: number): number {
  if (k <= 0) return -c.pushTicks;
  const d = k - c.pushTicks;
  if (Math.abs(d) <= mods.perfectBand) return 0;
  return d - (d > 0 ? mods.perfectBand : -mods.perfectBand);
}

/** lift factor for the whole flight after a mistimed take-off */
export const setupLift = (c: ModernConstants, mods: ModernMods, k: number): number =>
  Math.max(c.setupFloor, 1 - c.setupLoss * Math.abs(timingError(c, mods, k)));

/** fraction of the perfect push delivered for a take-off pressed `k` ticks before the edge (0 = never pressed) */
export function pushFraction(c: ModernConstants, mods: ModernMods, k: number): number {
  if (k <= 0) return 0;
  const d = timingError(c, mods, k);
  if (d <= 0) return Math.max(0, (c.pushTicks + d) / c.pushTicks); // late: only part of the extension happened
  return Math.max(0.25, 1 - d / c.earlyTicks); // early: the jump fizzles on the table
}

export function stepModern(j: ModernJump, inp: ModernInput = {}): ModernJump {
  if (j.phase === 'landed') return j;
  j.tick++;
  j.wind = stepWind(j.wind, j.rng, j.mods.gustMul);
  if (j.phase === 'bar') {
    if (inp.start) {
      j.phase = 'inrun';
      j.inrunTicks = 0;
    }
  } else if (j.phase === 'inrun') stepInrun(j, inp);
  else stepFlight(j, inp);
  return j;
}

function stepInrun(j: ModernJump, inp: ModernInput): void {
  const c = j.c;
  j.inrunTicks++;
  // SJ3: ticks 1–13 the jumper sits up (speed 0), then pushes off the bar
  if (j.inrunTicks <= START_HOLD) return;
  if (j.inrunTicks === START_HOLD + 1) {
    j.v = Math.max(j.v, START_PUSH);
    j.s0 = j.s;
    j.v0 = j.v;
  }
  if (j.push > 0) j.push++;
  // window fixed in ticks (same on K15 and K240): edge at most windowTicks ahead
  if (inp.takeoff && j.push === 0 && j.v > 0 && j.sEdge - j.s <= c.windowTicks * j.v * DT) j.push = 1;
  // target-speed model (docs/10 §3): v² grows linearly with the way from the push-off to the edge, where it is exactly vEdge.
  // The drawn inrun length and the gate position only change how long the ride takes, never the speed at the edge.
  j.s += j.v * DT;
  const span = Math.max(1e-6, j.sEdge - j.s0);
  const f = Math.min(1, Math.max(0, (j.s - j.s0) / span));
  j.v = Math.sqrt(j.v0 * j.v0 + (j.vEdge * j.vEdge - j.v0 * j.v0) * f);
  if (j.s >= j.sEdge) {
    const { tx, ty } = inrunSeg(j.hill, j.sEdge - 1e-6);
    takeoff(j, tx, ty);
  }
}

function takeoff(j: ModernJump, tx: number, ty: number): void {
  const c = j.c;
  // overshoot past the edge carried into the flight position
  const over = j.s - j.sEdge;
  // ticks from the press to the edge, continuous: no jumps in distance when a press shifts the edge by one tick
  const k = j.push > 0 ? j.push - over / (j.v * DT) : 0;
  const vp = c.vPerp * j.mods.pushMul * pushFraction(c, j.mods, k);
  j.takeoffTicks = k;
  j.takeoffPush = j.push;
  j.setup = setupLift(c, j.mods, k);
  j.takeoffSpeed = j.v;
  j.vPerpTakeoff = vp;
  j.x = tx * over;
  j.y = ty * over;
  // Take-off line: the table, or the hill's FIS design angle α when the table is flatter (SJ3 flat table, docs/10 §3):
  // the norm landing profiles are built for a jump leaving at α, a horizontal departure flies 2× too high and lands hard.
  let dx = tx;
  let dy = ty;
  const [ax, ay] = j.hill.takeoffDir;
  if (ay * tx > ty * ax) {
    dx = ax;
    dy = ay;
  }
  // along the take-off line + perpendicular (outward normal of a down-going line = (dy, −dx))
  j.vx = j.v * dx + vp * dy;
  j.vy = j.v * dy - vp * dx;
  j.pose = c.takeoffPose;
  j.phase = 'flight';
}

function stepFlight(j: ModernJump, inp: ModernInput): void {
  const c = j.c;
  if (j.flightTicks > 0) {
    // controls (SJ3 §4.3)
    if (inp.telemark) j.landing = 1;
    if (inp.twoFeet) j.landing = 2;
    if (inp.left && j.pose <= 600) j.pose += roundHalfAway(j.pose / 4);
    if (inp.right && j.landing === 0 && j.pose > 0) j.pose -= roundHalfAway(j.pose / 5);
  }
  const kick = gustKick(j.wind, j.rng, j.mods.gustMul);
  if (kick !== 0) j.pose = Math.max(0, j.pose + roundHalfAway(kick * j.mods.gustPoseMul));
  if (j.landing > 0 && j.pose < 600) j.pose += j.landing === 1 ? c.landStepTelemark : c.landStepTwoFeet;
  j.minPose = Math.min(j.minPose, j.pose);
  if (j.landing === 0 && j.flightTicks >= SETTLE_TICKS) {
    j.offTicks++;
    j.offSum += Math.max(0, j.pose - STEADY_HI, STEADY_LO - j.pose);
    j.offHigh += Math.max(0, j.pose - STEADY_HI);
  }
  if (j.pose / 10 < c.stallPose + j.mods.stallShift) j.stallTicks++;

  // air velocity: along the slope under the jumper, headwind blows up the hill
  const [gx] = groundTangent(j.hill, j.x);
  // Wind (docs/10 §5, like SJ3 §6 where the wind sits in the fall factor): a headwind (FIS +) adds to the airspeed that makes
  // the LIFT, a tailwind takes from it; drag uses the jumper's own airspeed. (Air along the slope or along the path made a
  // headwind shorten the floaty arcade arc on big hills: the extra drag won.)
  const ux = j.vx;
  const uy = j.vy;
  const u = Math.sqrt(ux * ux + uy * uy);
  const ul = u > 0 ? Math.max(0, 1 + (c.windLift * j.wind.value) / u) : 1;
  const { L: L0, D } = aeroAreas(c, j.mods, j.pose);
  const L = L0 * j.setup * ul;
  const k = (0.5 * c.rho * u) / c.mass;
  // drag against v, lift perpendicular to v (rotated towards "up": (vy, −vx))
  const ax = k * (-D * ux + L * uy);
  const ramp = Math.min(1, (j.flightTicks * DT) / c.gravRamp);
  const ay = G * (c.gravStart + (c.gravEnd - c.gravStart) * ramp) + k * (-D * uy - L * ux);
  const px = j.x;
  const py = j.y;
  j.vx += ax * DT;
  j.vy += ay * DT;
  j.x += j.vx * DT;
  j.y += j.vy * DT;
  j.flightTicks++;

  const height = groundY(j.hill, j.x) - j.y;
  // flight-curve height measured perpendicular to the slope (FIS norm 2018 §4.1: 3.3–3.7 m on HS145)
  if (height * gx > j.maxHeight) j.maxHeight = height * gx;
  if (height <= 0) touchdown(j, px, py);
}

function touchdown(j: ModernJump, px: number, py: number): void {
  const c = j.c;
  // interpolate the crossing inside the tick (height linear in between)
  const h0 = groundY(j.hill, px) - py;
  const h1 = groundY(j.hill, j.x) - j.y;
  const f = h0 <= 0 ? 0 : h0 / (h0 - h1);
  const x = px + (j.x - px) * f;
  const y = groundY(j.hill, x);
  j.x = x;
  j.y = y;
  j.distance = roundHalfAway(chord(x, y) * 2) / 2; // 0.5 m like the FIS measurement
  const [tx, ty] = groundTangent(j.hill, x);
  const vperp = j.vx * -ty + j.vy * tx; // into the slope
  j.vPerpLanding = vperp;
  j.landingSpeed = Math.sqrt(j.vx * j.vx + j.vy * j.vy);
  j.hEq = (vperp * vperp) / (2 * G);
  // risk ‰ from the equivalent landing height (FIS norm 2018 §6.3: e.LH)
  const hs = c.hSafe + j.mods.hSafeAdd;
  const over = Math.max(0, j.hEq - hs);
  let risk = 1 + c.riskK * over * over;
  if (j.landing === 1) risk *= c.telemarkRisk;
  if (j.landing > 0 && j.pose < c.landPrepared) risk *= 1 + (c.unpreparedK * (c.landPrepared - j.pose)) / 100;
  risk *= j.mods.riskMul;
  j.risk = Math.min(1000, roundHalfAway(risk));
  let fall: FallKind = 'none';
  if (j.landing === 0) fall = 'noLanding';
  else if (j.pose < 160) fall = 'badLanding';
  if (j.rng.rand(1000) < j.risk) fall = 'risk'; // always drawn (SJ3.PAS:2178 order)
  j.fall = fall;
  j.phase = 'landed';
}

/** time (ticks) until the edge at the current speed — what a player "sees" */
export const ticksToEdge = (j: ModernJump): number => (j.v > 0 ? (j.sEdge - j.s) / (j.v * DT) : Infinity);

/** height above the landing profile, m */
export const heightAboveGround = (j: ModernJump): number => groundY(j.hill, j.x) - j.y;

export const kmh = (v: number): number => v * 3.6;

/** the judges look at the flight from this tick on: until then the jumper is still lying down on the air */
export const SETTLE_TICKS = 30;
/** the steady flight pose (SJ3 bodyAngle): the sweet spot 50–61 and one key press to either side */
export const STEADY_LO = 45;
export const STEADY_HI = 75;

/** SJ3 inrun animation: the jumper leaves the bar after 13 ticks of sitting up */
export const START_HOLD = 13;
/** push-off speed from the bar, m/s */
export const START_PUSH = 1.5;

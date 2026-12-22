// SJ3: SJ3.PAS procedure hyppy — one step() = one tick of 1/70 s. Order of operations: docs/01 §3–§5, §7.
import { Rng, roundHalfAway, nsqrt } from './core';
import { HillProfile, ground, slope, distanceDm } from './hill';
import { WindState, createWind, sampleWind } from './wind';
import { jumprisk } from './poses';
import {
  FALL_BAD_LANDING, FALL_NONE, FALL_NO_LANDING, FALL_RISK, LANDING_NONE, LANDING_TELEMARK, LANDING_TWO_FEET,
  Score, scoreJump,
} from './scoring';

export type JumpPhase = 'onBar' | 'inrun' | 'flight' | 'finished';

/** SJ3: ssuunta */
export const WOBBLE = { NONE: 0, TIPS_UP: 1, RETURN_DOWN: 2, GUST_UP: 3, TIPS_DOWN: 4, RETURN_UP: 5, GUST_DOWN: 6 } as const;

/** Bar limit, ticks (10 s). After 350 ticks the start light blinks (HUD). */
export const BAR_MAX_TICKS = 700;
export const BAR_BLINK_TICKS = 350;
export const TICKS_PER_SECOND = 70;

export interface JumpInput {
  /** leave the bar (Right / Enter) */
  start: boolean;
  /** take-off (Up) */
  takeoff: boolean;
  /** Right in flight: bodyAngle -= round(bodyAngle/5) */
  rotateForward: boolean;
  /** Left in flight: bodyAngle += round(bodyAngle/4) */
  rotateBack: boolean;
  landTelemark: boolean;
  landTwoFeet: boolean;
}

export const NO_INPUT: Readonly<JumpInput> = {
  start: false, takeoff: false, rotateForward: false, rotateBack: false, landTelemark: false, landTwoFeet: false,
};

export interface JumpParams {
  /** training gate 1..30, default 15: maxSpeed = vxfinal + (gate - 15) */
  gate: number;
  /**
   * SJ3: the bar counter (laskuri) only runs `if not treeni`. true (default) = 700-tick limit and blinking light;
   * false = training, no limit.
   */
  barLimit?: boolean;
}

export type JumpEventType = 'start' | 'takeoff' | 'gust' | 'touchdown' | 'disqualified';
export interface JumpEvent {
  type: JumpEventType;
  tick: number;
}

export interface Touchdown {
  distanceDm: number;
  /** SJ3: "height" in the landing block: round(slope*1.34 + bodyAngle/10) */
  landQuality: number;
  /** permille after all modifiers */
  risk: number;
  fall: number;
}

export interface JumpState {
  readonly hill: HillProfile;
  readonly maxSpeed: number;
  /** false in training: unlimited time on the bar */
  readonly barLimit: boolean;
  phase: JumpPhase;
  tick: number;
  /** ticks spent on the bar */
  barTicks: number;
  /** ticks since leaving the bar (SJ3: laskuri during the inrun) */
  inrunTicks: number;
  disqualified: boolean;
  distX: number;
  /** pixel column: round(distX + takeoffEdgeX + 0.5) */
  x: number;
  posY: number;
  speedX: number;
  impulse: number;
  fallFactor: number;
  bodyAngle: number;
  minBodyAngle: number;
  skiPitch: number;
  skiWobble: number;
  takeoffTicks: number;
  flightTime: number;
  landing: number;
  heightAboveGround: number;
  /** 195 − gust / telemark deductions */
  styleBase: number;
  wind: WindState;
  rng: Rng;
  touchdown: Touchdown | null;
  /** events produced by the last step() */
  events: JumpEvent[];
}

export interface JumpResult {
  disqualified: boolean;
  finished: boolean;
  distanceDm: number;
  fall: number;
  landing: number;
  landQuality: number;
  minBodyAngle: number;
  score: Score | null;
}

const qx = (h: HillProfile): number => h.takeoffEdgeX + 0.5; // SJ3: qx

/** Creates a jump sitting on the bar. Wind is generated and sampled once so the HUD can show it. */
export function createJump(hill: HillProfile, params: JumpParams, seed: number): JumpState {
  const rng = new Rng(seed);
  const wind = createWind(rng);
  sampleWind(wind, rng);
  const distX = -hill.takeoffEdgeX + (hill.startColumn ?? 10); // H1: startColumn is data; the default is SJ3's 10
  const x = roundHalfAway(distX + qx(hill));
  return {
    hill,
    maxSpeed: hill.vxfinal + (params.gate - 15),
    barLimit: params.barLimit ?? true,
    phase: 'onBar', tick: 0, barTicks: 0, inrunTicks: 0, disqualified: false,
    distX, x, posY: ground(hill, x),
    speedX: 0, impulse: 0, fallFactor: hill.plsave,
    bodyAngle: 0, minBodyAngle: 200, // SJ3: kulmalaskuri := 200
 skiPitch: 0, skiWobble: WOBBLE.NONE,
    takeoffTicks: 0, flightTime: 0, landing: LANDING_NONE, heightAboveGround: 0,
    styleBase: 195, wind, rng, touchdown: null, events: [],
  };
}

/** One tick (1/70 s). Returns a new state; the input state is not modified. */
export function step(prev: JumpState, input: JumpInput): JumpState {
  if (prev.phase === 'finished') return prev;
  const s: JumpState = { ...prev, wind: { ...prev.wind }, rng: prev.rng.clone(), events: [] };
  s.tick++;
  sampleWind(s.wind, s.rng); // 1. wind (SJ3: Tuuli.Hae at the top of every loop)

  if (s.phase === 'onBar') {
    s.barTicks++;
    if (input.start) {
      s.phase = 'inrun';
      s.events.push({ type: 'start', tick: s.tick });
    } else if (s.barLimit && s.barTicks > BAR_MAX_TICKS) { // SJ3: until ... or (laskuri > 700)
      s.phase = 'finished';
      s.disqualified = true;
      s.events.push({ type: 'disqualified', tick: s.tick });
    }
    return s;
  }

  s.distX += s.speedX * 0.01; // common to inrun and flight
  s.x = roundHalfAway(s.distX + qx(s.hill));
  if (s.distX >= 0) stepFlight(s, input);
  else stepInrun(s, input);
  return s;
}

function stepInrun(s: JumpState, input: JumpInput): void {
  s.phase = 'inrun';
  s.inrunTicks++;
  if (s.takeoffTicks > 0) s.takeoffTicks++;
  if (input.takeoff && s.distX > -40 && s.takeoffTicks === 0) {
    s.takeoffTicks = 1;
    s.events.push({ type: 'takeoff', tick: s.tick });
  }
  s.posY = ground(s.hill, s.x);
  if (s.inrunTicks < 28) {
    // push-off animation: ticks 0-13 standing, 14-27 speedX = 37
    s.speedX = s.inrunTicks < 14 ? 0 : 37;
  }
  s.speedX = Math.min(s.speedX * 1.016, s.maxSpeed);
  if (s.takeoffTicks > 0) {
    s.speedX += 0.21;
    s.impulse += 1.21;
    s.bodyAngle += 12;
    if (s.takeoffTicks > 16) {
      // too early
      if (s.takeoffTicks === 17) s.fallFactor += 0.023;
      s.fallFactor += 0.013;
      s.impulse -= 1;
      s.bodyAngle = 158;
    }
  }
}

function stepFlight(s: JumpState, input: JumpInput): void {
  const firstTick = s.phase !== 'flight';
  s.phase = 'flight';
  const w = s.wind.value;

  s.minBodyAngle = Math.min(s.minBodyAngle, s.bodyAngle); // 2.
  // 3. input (SJ3: one key per tick; landing keys first)
  if (input.landTelemark) s.landing = LANDING_TELEMARK;
  if (input.landTwoFeet) s.landing = LANDING_TWO_FEET;
  if (input.rotateBack && s.bodyAngle <= 600) s.bodyAngle += roundHalfAway(s.bodyAngle / 4);
  if (input.rotateForward && s.landing === LANDING_NONE && s.bodyAngle > 0) {
    s.bodyAngle -= roundHalfAway(s.bodyAngle / 5);
  }
  // 4. over-rotation
  if (s.bodyAngle < 50) s.fallFactor += 0.0001 - (s.bodyAngle - 50) / 18000;
  // 5. lift
  s.fallFactor -= (1 - s.bodyAngle / 900) / 1875;
  s.fallFactor += w > 0 ? Math.sqrt(Math.sqrt(2 * w)) / 65500 : -Math.sqrt(Math.sqrt(-2 * w)) / 65500;
  // 6. drag
  s.speedX -= s.bodyAngle / 900 / 20;
  s.speedX += (nsqrt(4 * w + 245) - 16) / 400;
  // 7.
  s.flightTime += 0.01;
  // 8. gust (docs/01 §6)
  const wd = s.wind;
  if (s.rng.rand(30000) < wd.gustiness + 10 + wd.strength) {
    s.events.push({ type: 'gust', tick: s.tick });
    if (s.rng.rand(2) === 1) s.styleBase -= 5; // P7
    const delta = s.rng.rand(15) - 6;
    s.bodyAngle += delta;
    if (delta > 0) {
      s.skiWobble = WOBBLE.GUST_UP;
      s.fallFactor -= s.rng.rand(wd.strength + 50) / 15000;
    }
    if (delta < 0) {
      s.skiWobble = WOBBLE.GUST_DOWN;
      s.fallFactor += s.rng.rand(wd.strength + 50) / 15000;
    }
  }
  // 9. anti-hover
  if (s.fallFactor < 0.105) s.fallFactor = 0.105;
  // 10.
  s.posY += s.flightTime * s.flightTime * s.fallFactor - (s.impulse - 8) / 100;
  // 11. ski wobble
  skiWobble(s);
  // 12. landing preparation
  if (s.landing > LANDING_NONE && s.bodyAngle < 600) {
    s.bodyAngle += 9 + (s.landing - 1) * 5;
    if (s.fallFactor < 1) s.fallFactor += 0.003;
  }
  // 13. first flight tick
  if (firstTick) {
    s.bodyAngle = 158;
    if (s.takeoffTicks < 16) s.skiWobble = WOBBLE.TIPS_UP;
    if (s.takeoffTicks > 16) s.skiWobble = WOBBLE.TIPS_DOWN;
    if (s.takeoffTicks === 0) s.skiWobble = WOBBLE.NONE;
  }
  // 14.
  s.heightAboveGround = Math.max(0, ground(s.hill, s.x) - roundHalfAway(s.posY));
  if (s.heightAboveGround === 0) touchdown(s);
}

/** SJ3: ssuunta / kulmas state machine (docs/01 §5). Exported for the Modern ski drawing (game/session.ts). */
export function skiWobble(s: Pick<JumpState, 'takeoffTicks' | 'skiPitch' | 'skiWobble' | 'rng'>): void {
  const tt = s.takeoffTicks;
  switch (s.skiWobble) {
    case WOBBLE.TIPS_UP:
      if (s.skiPitch === 0) s.skiPitch = Math.max(-105, -51 - (16 - tt) * 6);
      else s.skiPitch -= 4;
      if (s.skiPitch < (tt - 16) * 14) s.skiWobble = WOBBLE.RETURN_DOWN;
      break;
    case WOBBLE.RETURN_DOWN:
      if (s.skiPitch < 0) s.skiPitch += 2;
      if (s.skiPitch > 0) s.skiPitch = 0;
      break;
    case WOBBLE.GUST_UP:
      s.skiPitch -= s.rng.rand(50) + 30;
      s.skiWobble = WOBBLE.RETURN_DOWN;
      break;
    case WOBBLE.TIPS_DOWN:
      if (s.skiPitch === 0) s.skiPitch = Math.min(130, 70 + (tt - 16) * 6);
      else s.skiPitch += 3;
      if (s.skiPitch > (tt - 16) * 14) s.skiWobble = WOBBLE.RETURN_UP;
      break;
    case WOBBLE.RETURN_UP:
      if (s.skiPitch > 0) s.skiPitch -= 1;
      if (s.skiPitch < 0) s.skiPitch = 0;
      break;
    case WOBBLE.GUST_DOWN:
      s.skiPitch += s.rng.rand(50) + 30;
      s.skiWobble = WOBBLE.RETURN_UP;
      break;
  }
  if (s.skiPitch === 0) s.skiWobble = WOBBLE.NONE; // SJ3: if (kulmas=0) then ssuunta:=0, in every mode
}

/** docs/01 §7 */
function touchdown(s: JumpState): void {
  const h = s.hill;
  const dm = distanceDm(h, s.distX, s.posY);
  const sl = slope(h, s.x);
  const landQuality = roundHalfAway(sl * 1.34 + s.bodyAngle / 10);
  let risk = jumprisk(sl);
  if (dm < (20 / 3) * h.kr) risk = 1;
  if (landQuality < 63) risk = roundHalfAway(risk * (1 + (63 - landQuality) * 0.075));
  let fall: number = FALL_NONE;
  if (s.landing === LANDING_NONE) fall = FALL_NO_LANDING;
  else if (landQuality < 56) fall = FALL_BAD_LANDING;
  if (s.landing === LANDING_TELEMARK) {
    risk += 2 * risk; // x3
    if (landQuality < 60) s.styleBase -= 5;
    if (landQuality < 64) s.styleBase -= 5;
  }
  // SJ3: random(1000) is always drawn and overrides any earlier fall type
  if (s.rng.rand(1000) < risk) fall = FALL_RISK;
  s.touchdown = { distanceDm: dm, landQuality, risk, fall };
  s.phase = 'finished';
  s.events.push({ type: 'touchdown', tick: s.tick });
}

/** Final result. Pure: the judges' randomness comes from a clone of the state RNG, so repeated calls agree. */
export function result(s: JumpState): JumpResult {
  const td = s.touchdown;
  if (!td) {
    return {
      disqualified: s.disqualified, finished: s.phase === 'finished', distanceDm: 0, fall: FALL_NONE,
      landing: s.landing, landQuality: 0, minBodyAngle: s.minBodyAngle, score: null,
    };
  }
  const score = scoreJump(
    { styleBase: s.styleBase, landing: s.landing, fall: td.fall, distanceDm: td.distanceDm, kr: s.hill.kr },
    s.rng.clone(),
  );
  return {
    disqualified: false, finished: true, distanceDm: td.distanceDm, fall: td.fall, landing: s.landing,
    landQuality: td.landQuality, minBodyAngle: s.minBodyAngle, score,
  };
}

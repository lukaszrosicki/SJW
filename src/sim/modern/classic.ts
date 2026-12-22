// Modern ↔ game bridge (docs/10_FIZYKA_MODERN.md §8): a Modern jump dressed as a Classic JumpState, so the training
// session, the jumper animations, the run-out, records, replays and the scoring work unchanged. The Classic formulas are
// not touched: the Modern numbers (metres, m/s) are converted to the grid (1 unit = pk/4 m) every tick.
import { Rng } from '../core';
import { metersPerPixel, type HillProfile } from '../hill';
import { FALL_BAD_LANDING, FALL_NO_LANDING, FALL_NONE, FALL_RISK, LANDING_NONE } from '../scoring';
import { WOBBLE, type JumpInput, type JumpPhase, type JumpState } from '../jump';
import { createWind as createClassicWind, type WindState as ClassicWind } from '../wind';
import { DT, type ModernMods } from './constants';
import { createModernJump, stepModern, type FallKind, type ModernJump, type Phase } from './jump';
import { groundY, inrunPoint, type ModernTrack } from './track';
import { STYLE_BASE, styleCuts } from './style';
import type { WindSetup } from './wind';

/** a Classic-shaped jump state carrying the Modern jump */
export interface ModernJumpState extends JumpState {
  readonly modern: ModernJump;
}

export const isModern = (j: JumpState): j is ModernJumpState => (j as Partial<ModernJumpState>).modern !== undefined;

const PHASE: Record<Phase, JumpPhase> = { bar: 'onBar', inrun: 'inrun', flight: 'flight', landed: 'finished' };
const FALL: Record<FallKind, number> = { none: FALL_NONE, noLanding: FALL_NO_LANDING, badLanding: FALL_BAD_LANDING, risk: FALL_RISK };

/**
 * Wind of a training jump from its seed (FIS m/s, + headwind): mean −1.5…+1.5, light fluctuation and a few gusts.
 * Its own Rng stream, so the jump's stream is the same whatever the wind is.
 */
export function seededWind(seed: number): WindSetup {
  const r = new Rng((seed ^ 0x51ed27a3) >>> 0);
  const mean = Math.round((r.next() * 3 - 1.5) * 10) / 10;
  const sigma = 0.2 + r.next() * 0.5;
  return { mean, sigma, gustRate: 0.3 + r.next() * 0.9 };
}

export interface ModernStartOptions {
  gate: number;
  seed: number;
  wind?: WindSetup;
  /** career skills and equipment (docs/23 §5); neutral when missing */
  mods?: Partial<ModernMods>;
}

/** Modern jump on the bar of a hill, as a Classic state. `profile` is the grid of the same hill (for drawing). */
export function createModernState(profile: HillProfile, track: ModernTrack, o: ModernStartOptions): ModernJumpState {
  const m = createModernJump(track, { gate: o.gate, seed: o.seed, wind: o.wind ?? seededWind(o.seed), mods: o.mods, onBar: true });
  return dress(profile, m, null);
}

/** One tick. The previous state is not modified (like the Classic step). */
export function stepModernState(prev: ModernJumpState, input: JumpInput): ModernJumpState {
  const p = prev.modern;
  if (p.phase === 'landed') return prev;
  const m: ModernJump = { ...p, rng: p.rng.clone(), wind: { ...p.wind } };
  stepModern(m, {
    start: input.start,
    takeoff: input.takeoff,
    left: input.rotateBack,
    right: input.rotateForward,
    telemark: input.landTelemark,
    twoFeet: input.landTwoFeet,
  });
  return dress(prev.hill, m, prev);
}

/** the jump's REAL speed in km/h (HUD; docs/10 §3: physics speed ÷ the hill's speedScale): along the track on the inrun, in the air the flight speed */
export function modernKmh(j: ModernJumpState): number {
  const m = j.modern;
  const k = 3.6 / (m.hill.speedScale || 1);
  if (m.phase === 'inrun' || m.phase === 'bar') return m.v * k;
  if (m.phase === 'landed') return m.landingSpeed * k;
  return Math.sqrt(m.vx * m.vx + m.vy * m.vy) * k;
}

/** the distance the HUD shows while flying (chord from T), dm */
export const modernDistanceDm = (j: ModernJumpState): number => Math.round(Math.sqrt(j.modern.x * j.modern.x + j.modern.y * j.modern.y) * 10);

function dress(h: HillProfile, m: ModernJump, prev: ModernJumpState | null): ModernJumpState {
  const mpp = metersPerPixel(h);
  let xm: number;
  let ym: number;
  let vx: number;
  if (m.phase === 'bar' || m.phase === 'inrun') {
    [xm, ym] = inrunPoint(m.hill, m.s);
    vx = m.v;
  } else {
    xm = m.x;
    ym = m.y;
    vx = m.vx;
  }
  // grid: column of T is takeoffEdgeX + 0.5 in the session (qx), so distX = xm/mpp − 0.5 draws the jumper at xm
  const distX = xm / mpp - 0.5;
  const wind: ClassicWind = prev ? { ...prev.wind } : createClassicWind(new Rng(1));
  // Classic sign: value > 0 = tailwind, ×10; the HUD shows −value/10 = FIS m/s
  wind.value = Math.round(-m.wind.value * 10);
  const flying = m.phase === 'flight' || m.phase === 'landed';
  const height = flying ? Math.max(0, (groundY(m.hill, m.x) - m.y) / mpp) : 0;
  const touchdown =
    m.phase === 'landed'
      ? { distanceDm: Math.round(m.distance * 10), landQuality: Math.round(m.pose / 10), risk: m.risk, fall: FALL[m.fall] }
      : null;
  return {
    hill: h,
    maxSpeed: 0,
    barLimit: false,
    phase: PHASE[m.phase],
    tick: m.tick,
    barTicks: 0,
    inrunTicks: m.phase === 'bar' ? 0 : m.inrunTicks,
    disqualified: false,
    distX,
    x: Math.round(distX + h.takeoffEdgeX + 0.5),
    posY: h.takeoffEdgeY + ym / mpp,
    // Classic speed units (distX += speedX·0.01 per tick): the run-out after the landing moves with it
    speedX: (vx / mpp) * DT * 100,
    impulse: 0,
    fallFactor: 0,
    bodyAngle: m.pose,
    minBodyAngle: m.phase === 'bar' || m.phase === 'inrun' ? 200 : m.minPose,
    skiPitch: 0,
    skiWobble: WOBBLE.NONE,
    takeoffTicks: m.phase === 'inrun' ? m.push : m.takeoffPush,
    flightTime: m.flightTicks * DT,
    landing: m.phase === 'flight' || m.phase === 'landed' ? m.landing : LANDING_NONE,
    heightAboveGround: height,
    styleBase: STYLE_BASE - (m.phase === 'landed' ? styleCuts(m).total : 0),
    wind,
    rng: m.rng,
    touchdown,
    events: [],
    modern: m,
  };
}

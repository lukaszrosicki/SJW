// Training mode: drives src/sim one tick at a time and owns everything the sim leaves to the game —
// bar idle animations, sprite frame selection, the run-out after the landing (SJ3: "*** LASKU ***"),
// session best and hill records. No DOM here, so it is testable. Randomness here is presentation only.
import {
  FALL_NONE, JumpInput, distanceDm, roundHalfAway, JumpResult, JumpState, NO_INPUT, Rng, HillProfile, barPose, createJump, flightPose, ground,
  inrunPose, outrunPose, result, skiInFlight, skiOnGround, skiOnSlope, skiWobble, slope, WOBBLE, speedKmh, step, takeoffPose,
} from '../sim';
import { hillWidth, type HillDefinition } from '../sim';
import { MODERN, createModernState, inrunHeightAt, isModern, modernKmh, placeGates, seededWind, stepModernState, timingError, trackFromProfile, type ModernJumpState, type ModernMods, type ModernTrack, type WindSetup } from '../sim/modern';
import { FlightWind } from '../sim/competition/competition';
import type { KeyEvent, TickInput } from './input';
import { makeReplay, type Replay } from './replay';
import { hold, trackOf } from './smoothTrack';

export type Stage = 'bar' | 'inrun' | 'flight' | 'outrun' | 'done';

export interface TrainingHill {
  def: HillDefinition;
  profile: HillProfile;
  /** Modern (docs/10): set for hills from the FIS generator (step A) — the design take-off angle α, degrees. Absent = Classic only. */
  modernDeg?: number;
}

/** physics ruleset of a session: Classic = SJ3 (docs/01), Modern = SI physics on hills in metres (docs/10) */
export type Ruleset = 'classic' | 'modern';

export interface SessionOptions {
  ruleset?: Ruleset;
}

export interface KeyValueStore {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

/** Everything the renderer needs to draw the jumper. Positions are sub-pixel world coordinates. */
export interface JumperView {
  /** skis (and body, unless split) */
  x: number;
  y: number;
  jumperFrame: number;
  skiFrame: number;
  /** on the run-out: the slope under the skis, radians, down = positive; the ski frame has steps of up to 6°, the drawing turns by the rest */
  groundAngle?: number;
  /** after a fall the body and skis travel separately */
  split: boolean;
  bodyX: number;
  bodyY: number;
  /** spit particle on the bar (SJ3: kulmalaskuri > 3024), world coordinates */
  spit?: { x: number; y: number } | null;
  /** take-off / flight data for smooth HD poses (render only; undefined on the bar, inrun and outrun) */
  air?: AirInfo;
  /** state of the HD-only animations (step D); the classic set ignores it */
  extra?: ExtraInfo;
  /** render only: ticks counted from the start of the session; the HD jumper times its glides between poses with it */
  clock?: number;
  /** where the jumper of this jump sat on the bar (x, sim px): the start bar stands there (Modern: the gate) */
  barX?: number;
}

/**
 * Render-only state of the HD animations that SJ3 has no frames for (render/jumper/stage.ts picks the pose). Nothing here
 * changes the result of a jump; the variants come from the jump seed, so a replay looks the same.
 */
export interface ExtraInfo {
  /** bar: ticks of the knee-slapping idle animation (key R) */
  knees?: number;
  /** outrun: ticks since a far / hard landing (deep crouch), only while it lasts */
  deep?: number;
  /** that landing was a telemark */
  deepTele?: boolean;
  /** outrun: braking, 1 = starting / easing off, 2 = full */
  brake?: 1 | 2;
  /** after the stop: ticks since the skis started coming off */
  skisOff?: number;
  /** joy reaction variant (0 = SJ3 frames 139–141, 1 = fist pump, 2 = both arms), from the seed */
  joy?: number;
  /** outrun ticks (animation clock of the reactions) */
  t?: number;
  /** ticks since the joy reaction began (SJ3 frames 139–141 on screen) */
  joyT?: number;
  /** how many times variants 1 and 2 play their two poses (1–2, from the seed); then the jumper just rides on */
  joyReps?: number;
}

/** What the HD jumper needs to blend poses between the 7 discrete SJ3 flight frames (render only, no effect on the sim). */
export interface AirInfo {
  /** SJ3 ponnphase used for this tick's pose (0..24 while the take-off animation runs, 25 afterwards) */
  ponn: number;
  /** SJ3 kulma1 (body angle), continuous */
  bodyAngle: number;
  /** ticks since the take-off animation ended (0 = first flight pose) */
  ticks: number;
  /** px above the ground */
  height: number;
}

/** Test tool (dev panel): wind forced for the next jumps. `ms` is FIS (> 0 = headwind, pod narty); null = the seed's own wind. */
export interface TestWind {
  ms: number | null;
  /** random wind only: false freezes the wind angle (no drift), like a constant wind */
  gusts: boolean;
}
export const WIND_TEST_MAX_MS = 5;

/** one jump of a competition: its seed, wind and gate come from the competition, not from the training controls */
export interface CompetitionJump {
  seed: number;
  wind: WindSetup;
  gate: number;
  /** career (docs/23 §5); none = neutral */
  mods?: ModernMods;
}

export interface JumpConditions {
  track: ModernTrack;
  gate: number;
  seed: number;
  wind: WindSetup;
  mods?: ModernMods;
}

export const GATE_MIN = 1;
export const GATE_MAX = 30;
export const GATE_DEFAULT = 15;
/** the joy reaction (139–141) starts this many ticks after startAnim (reactionFrame: temp = 3) */
const JOY_FROM = 36;
/** HD knee slapping on the bar (key R): ticks per slap (hands up, then down) and number of slaps */
export const KNEES_PERIOD = 12;
export const KNEES_SLAPS = 4;
/** a landing is "far" (deep crouch) at or beyond HS, or when the speed into the slope is at least this (px/tick) */
export const DEEP_LANDING_IMPACT = 1.3;
/** ticks of the deep crouch after a far landing */
export const DEEP_LANDING_TICKS = 20;
/** run-out braking of a clean landing (presentation only — the result is fixed at the touchdown): deceleration in px/tick², stop this many px before the SJ3 end */
export const BRAKE_DECEL = 0.012;
export const BRAKE_MARGIN = 12;
/** after the stop: ticks of standing before the skis come off (after the reaction has finished) */
export const SKIS_OFF_DELAY = 25;

/** joy variant of a seed (0..2): a hash, so the presentation RNG stream is not touched */
export function joyVariant(seed: number): number {
  let h = Math.imul((seed >>> 0) ^ 0x5bd1e995, 0x27d4eb2d);
  h ^= h >>> 15;
  return (h >>> 0) % 3;
}

/** repetitions of a joy gesture (1..2) of a seed: another hash, independent of the variant */
export function joyReps(seed: number): number {
  let h = Math.imul((seed >>> 0) ^ 0x68e31da4, 0x165667b1);
  h ^= h >>> 13;
  return 1 + ((h >>> 0) % 2);
}

/** judges' marks appear this many outrun ticks after the landing */
export const NOTES_DELAY_TICKS = 70;
/** safety net: an outrun never lasts longer than this (skis that slid off on their own) */
const OUTRUN_MAX_TICKS = 700;
/** SJ3 outrun limit; scaled up for hills wider than 1024 columns (K5) */
const outrunMaxTicks = (h: { width?: number }): number => Math.round((OUTRUN_MAX_TICKS * hillWidth(h)) / 1024);

/** 1-based position in the hill list (the key the records had since K3) */
const hrKey = (hillIndex: number): string => `sj2027.hr.${hillIndex + 1}`;
/** Modern records live apart from the Classic ones (other physics, other numbers), keyed by the hill id */
const hrKeyModern = (hillId: string): string => `sj2027.hr.modern.${hillId}`;

/** Modern tracks of the hills (gates placed once per hill; deterministic, so every client gets the same gates) */
const tracks = new WeakMap<HillDefinition, ModernTrack>();
export function modernTrack(h: TrainingHill): ModernTrack {
  let t = tracks.get(h.def);
  if (!t) {
    const track = trackFromProfile(h.def.id, h.def.profile, h.def.kr, h.def.hs, h.modernDeg);
    // the hill data may place the default gate by hand (only where the jumper sits) and set the target speed at the edge;
    // without them the gates hang from the top of the inrun and the speed is calibrated so that "good" lands at K (docs/10 §3)
    const col = h.def.modernStartColumn;
    t = placeGates(track, {}, {
      ...(col === undefined ? {} : { defaultH: inrunHeightAt(track, (col - h.def.takeoffEdgeX) * (h.def.pk / 4)) }),
      ...(h.def.modernSpeedKmh === undefined ? {} : { speedKmh: h.def.modernSpeedKmh }),
    });
    tracks.set(h.def, t);
  }
  return t;
}

/** the run-out climbs under x (ground y falls to the right) — braking uphill. Render only. */
export function uphill(h: Pick<HillProfile, 'groundY'>, x: number): boolean {
  const i = Math.round(x);
  return ground(h, i + 4) < ground(h, i - 4) - 1;
}

/** Sub-pixel ground height (SJ3 ProfiiliSmooth idea): linear between integer columns. Render only. */
export function smoothGround(h: Pick<HillProfile, 'groundY'>, x: number): number {
  const i = Math.floor(x);
  const f = x - i;
  const a = ground(h, i);
  return a + (ground(h, i + 1) - a) * f;
}

interface Outrun {
  /** SJ3: laskuri */
  ticks: number;
  /** SJ3: startanim */
  startAnim: number;
  /** skis stay attached to the body ("OK" in the original) */
  attached: boolean;
  skiDist: number;
  bodyDist: number;
  skiSpeed: number;
  bodySpeed: number;
  grade: number;
  fall: number;
  landing: number;
  bodyAngle: number;
  skiFrame: number;
  jumperFrame: number;
  skiX: number;
  bodyX: number;
  /** far / hard landing: deep crouch (HD) */
  deep: boolean;
  brake: 0 | 1 | 2;
  brakeTicks: number;
  /** ticks since the jumper stopped (−1 = moving) */
  stopped: number;
  /** ticks since the reaction ended while standing (skis off sequence), −1 = not yet */
  skisOff: number;
}

/** Modern: real km/h of the SI physics; Classic: speedX converted (docs/01 §1) */
export function jumpKmh(j: JumpState): number {
  return isModern(j) ? modernKmh(j) : speedKmh(j.speedX, j.hill.pk);
}

export class TrainingSession {
  /** H2: draw the jumper on a smooth track (the hand-drawn profile) instead of the integer grid; render only, the sim is not touched */
  static smoothTrack = false;
  private skiHeld: number | null = null;

  hillIndex = 0;
  gate = GATE_DEFAULT;
  jump: JumpState;
  stage: Stage = 'bar';
  view: JumperView;
  /** view one tick ago (render interpolation); null right after a restart */
  prevView: JumperView | null = null;
  /** x of the jumper on the bar of the current jump (render: the start bar) */
  private barX: number | null = null;
  /** a challenge (challenge.ts): the wind waits for the start, so everybody has the same one however long they sit on the bar */
  stillBar = false;
  lastResult: JumpResult | null = null;
  /** best total points of this session, x10 */
  sessionBest: number | null = null;
  /** best clean-landing distance on the current hill, dm (SJ3 "HR") */
  hillRecord = 0;
  newRecord = false;
  /** km/h on the last inrun tick before the edge; null until the jumper has taken off (HUD) */
  takeoffKmh: number | null = null;
  jumpsMade = 0;
  /** SJ3: wrx/wry — record flag (sprite 68) where the hill record lands; null when there is no record */
  recordFlag: { x: number; y: number } | null = null;

  private seed: number;
  /** test wind of the dev panel; while it differs from the plain seeded wind no record is stored (see `testWind`) */
  private forcedWind: TestWind = { ms: null, gusts: true };
  /** set while a competition runs: its wind, no restarts, no hill change */
  private competitionWind: WindSetup | null = null;
  /** career: the skills and equipment of the jumper on the bar */
  private competitionMods: ModernMods | null = null;
  /** mean wind of the flight of the current jump (competition wind points) */
  flightWind = new FlightWind();
  /** input of every tick since the last restart (stops at 'done') */
  private rec: TickInput[] = [];
  /** the last jump that reached a landing; its inputs keep growing until the run-out ends or a new jump starts */
  private completed: { seed: number; hillId: string; gate: number; inputs: TickInput[]; wind: WindSetup | null; mods: ModernMods | null } | null = null;
  readonly ruleset: Ruleset;
  private present: Rng;
  private ponnPhase = 0;
  /** flight ticks after the take-off animation (render only, for AirInfo.ticks) */
  private airTicks = 0;
  /** Modern ski wobble (render only: the Modern bridge leaves skiPitch at 0); started = the first flight tick was drawn */
  private wobble = { started: false, takeoffTicks: 0, skiPitch: 0, skiWobble: WOBBLE.NONE as number, rng: new Rng(1) };
  private barCounter = 0;
  /** SJ3: `Out` — start was requested; the jumper leaves only when the idle animation is back to frame 164 */
  private startPending = false;
  private spitVx = 0;
  private outrun: Outrun | null = null;
  /** HD knee slapping on the bar (−1 = not playing) */
  private knees = -1;

  constructor(
    readonly hills: TrainingHill[],
    private readonly seedSource: () => number,
    private readonly store: KeyValueStore | null = null,
    opts: SessionOptions = {},
  ) {
    if (hills.length === 0) throw new Error('TrainingSession: no hills');
    this.ruleset = opts.ruleset ?? 'classic';
    if (this.ruleset === 'modern' && hills.some((h) => h.modernDeg === undefined)) throw new Error('TrainingSession: Modern needs hills from the FIS generator');
    this.seed = this.seedSource() >>> 0;
    this.present = new Rng(this.seed ^ 0x9e3779b9);
    this.jump = this.makeJump();
    this.view = this.computeView();
    this.loadRecord();
    this.updateRecordFlag();
  }

  get hill(): TrainingHill {
    return this.hills[this.hillIndex] as TrainingHill;
  }

  /** Replay of the last landed jump, or null before the first one. */
  get lastReplay(): Replay | null {
    const c = this.completed;
    if (!c) return null;
    const r = makeReplay(c.seed, c.hillId, c.gate, c.inputs, this.ruleset);
    if (!c.wind) return r;
    return { ...r, wind: c.wind, ...(c.mods ? { mods: c.mods } : {}) };
  }

  /** Marks (judges) are shown once the outrun is long enough, or when it is over. */
  get notesVisible(): boolean {
    if (this.stage === 'done') return !!this.lastResult?.score;
    return this.stage === 'outrun' && (this.outrun?.ticks ?? 0) >= NOTES_DELAY_TICKS && !!this.lastResult?.score;
  }

  // ---- commands (training controls) ----

  selectHill(i: number): void {
    if (this.competitionWind || !this.canReconfigure()) return;
    this.hillIndex = ((i % this.hills.length) + this.hills.length) % this.hills.length;
    this.loadRecord();
    this.restart(false);
  }

  setGate(g: number): void {
    // in a competition only the gates the hill really has (every gate changes the points), and only before the jump
    const max = this.competitionWind ? modernTrack(this.hill).gateH.length : GATE_MAX;
    const gate = Math.max(GATE_MIN, Math.min(max, Math.round(g)));
    if (this.competitionWind ? this.stage !== 'bar' : !this.canReconfigure()) return;
    this.gate = gate;
    this.restart(false);
  }

  /** the seed of the current jump (wind and judges' marks) */
  get currentSeed(): number {
    return this.seed;
  }

  /** true while the wind is overridden (dev panel): such jumps never set a record */
  get testWind(): boolean {
    return this.forcedWind.ms !== null || !this.forcedWind.gusts;
  }

  get windSetting(): TestWind {
    return { ...this.forcedWind };
  }

  /** Dev tool. Does not touch the sim formulas: the wind state is overwritten the way the W1 test does (angle range 0° / 180°, gustiness 0). */
  setTestWind(w: TestWind): void {
    if (this.competitionWind) return;
    this.forcedWind = { ms: w.ms === null ? null : Math.max(-WIND_TEST_MAX_MS, Math.min(WIND_TEST_MAX_MS, w.ms)), gusts: w.gusts };
    if (this.canReconfigure()) this.restart(false);
  }

  /** dev panel: same seed (restart) or a new one */
  restartJump(newSeed: boolean): void {
    if (this.competitionWind) return;
    this.restart(newSeed);
  }

  /** dev panel: first jump of a link (`?seed=`) */
  setSeed(seed: number): void {
    if (this.competitionWind) return;
    this.seed = seed >>> 0;
    this.restart(false);
  }

  /** F5 */
  newWind(): void {
    if (!this.competitionWind && this.canReconfigure()) this.restart(true);
  }

  /** Enter after a jump; also Esc (abandon). */
  nextJump(): void {
    if (!this.competitionWind) this.restart(true);
  }

  get inCompetition(): boolean {
    return this.competitionWind !== null;
  }

  /** puts a jumper of the competition on the bar (Modern only); allowed at any stage, the competition decides when */
  beginCompetitionJump(c: CompetitionJump): void {
    if (this.ruleset !== 'modern') throw new Error('TrainingSession: competitions are Modern only');
    this.forcedWind = { ms: null, gusts: true };
    this.competitionWind = c.wind;
    this.competitionMods = c.mods ?? null;
    this.seed = c.seed >>> 0;
    this.gate = c.gate;
    this.restart(false);
  }

  /** back to training */
  endCompetition(): void {
    if (!this.competitionWind) return;
    this.competitionWind = null;
    this.competitionMods = null;
    this.completed = null;
    this.gate = GATE_DEFAULT;
    this.restart(true);
  }

  private canReconfigure(): boolean {
    return this.stage === 'bar' || this.stage === 'done';
  }

  private restart(newSeed: boolean): void {
    this.skiHeld = null;
    if (newSeed) this.seed = this.seedSource() >>> 0;
    this.present = new Rng(this.seed ^ 0x9e3779b9);
    this.jump = this.makeJump();
    this.rec = [];
    this.stage = 'bar';
    this.ponnPhase = 0;
    this.airTicks = 0;
    this.wobble = { started: false, takeoffTicks: 0, skiPitch: 0, skiWobble: WOBBLE.NONE, rng: this.present };
    this.barCounter = 0;
    this.knees = -1;
    this.startPending = false;
    this.outrun = null;
    this.lastResult = null;
    this.newRecord = false;
    this.takeoffKmh = null;
    this.flightWind = new FlightWind();
    this.updateRecordFlag();
    this.view = this.computeView();
    this.prevView = null;
  }

  private makeJump(): JumpState {
    if (this.ruleset === 'modern') return this.makeModernJump();
    const jump = createJump(this.hill.profile, { gate: this.gate, barLimit: false }, this.seed); // training: no bar limit
    const { ms, gusts } = this.forcedWind;
    if (ms !== null) {
      // sim value = −m/s·10 (> 0 = tailwind). 180° → cos = −1 (headwind), 0° → +1 (tailwind); constant: angle range collapsed, gustiness 0
      const angle = ms > 0 ? 180 : 0;
      jump.wind = { ...jump.wind, rangeMin: angle, rangeMax: angle, angle, gustiness: 0, strength: Math.round(Math.abs(ms) * 10), rising: false, value: Math.round(-ms * 10) };
    } else if (!gusts) {
      jump.wind = { ...jump.wind, rangeMin: jump.wind.angle, rangeMax: jump.wind.angle, gustiness: 0 };
    }
    return jump;
  }

  private makeModernJump(): ModernJumpState {
    const { ms, gusts } = this.forcedWind;
    let wind: WindSetup = this.competitionWind ?? seededWind(this.seed);
    if (ms !== null) wind = { mean: ms, sigma: gusts ? 0.3 : 0, gustRate: gusts ? 0.5 : 0 };
    else if (!gusts) wind = { ...wind, sigma: 0, gustRate: 0 };
    return createModernState(this.hill.profile, modernTrack(this.hill), { gate: this.gate, seed: this.seed, wind, mods: this.competitionMods ?? undefined });
  }

  /** what the jump of this moment is made in: the same gate, wind and athlete (the coach jumps it again, game/coach.ts) */
  get conditions(): JumpConditions | null {
    if (this.ruleset !== 'modern' || this.testWind) return null;
    return { track: modernTrack(this.hill), gate: this.gate, seed: this.seed, wind: this.competitionWind ?? seededWind(this.seed), mods: this.competitionMods ?? undefined };
  }

  /** one physics tick of either ruleset */
  private stepJump(j: JumpState, inp: JumpInput): JumpState {
    return isModern(j) ? stepModernState(j, inp) : step(j, inp);
  }

  // ---- one tick ----

  tick(input: TickInput): void {
    this.prevView = this.view;
    const ev = input.event;
    if (ev === 'escape') {
      this.nextJump();
      return;
    }
    if (this.stage !== 'done') this.rec.push({ takeoffHeld: input.takeoffHeld, event: ev });
    switch (this.stage) {
      case 'bar':
        this.tickBar(ev);
        break;
      case 'inrun':
      case 'flight':
        this.tickAir(ev, input.takeoffHeld);
        break;
      case 'outrun':
        this.tickOutrun(ev);
        break;
      case 'done':
        if (ev === 'enter') this.nextJump();
        else this.tickStopped();
        break;
    }
  }

  private tickBar(ev: KeyEvent | null): void {
    if (ev === 'right' || ev === 'enter') this.startPending = true;
    // SJ3: idle animations start only when none is playing
    if (this.barCounter === 0 && this.knees < 0) {
      if (ev === 'up') this.barCounter = 1000;
      else if (ev === 'left') this.barCounter = 2000;
      else if (ev === 'telemark') this.barCounter = 3000;
      else if (ev === 'twoFeet') this.knees = 0; // HD idle animation (not in SJ3): slapping the knees
    } else if (this.knees >= 0 && ++this.knees >= KNEES_PERIOD * KNEES_SLAPS) this.knees = -1;
    // SJ3: until (Out and JumperAnim = 164); the knee slapping also has to finish
    const start = this.startPending && this.view.jumperFrame === 164 && this.knees < 0;
    if (this.stillBar) {
      if (!start) {
        this.view = this.computeView();
        return;
      }
      // the replay begins with the start
      this.rec = [{ takeoffHeld: false, event: 'enter' }];
    }
    this.jump = this.stepJump(this.jump, { ...NO_INPUT, start });
    if (this.jump.disqualified) {
      this.lastResult = result(this.jump);
      this.stage = 'done';
    } else if (this.jump.phase !== 'onBar') {
      this.stage = 'inrun';
      this.barCounter = 0;
      this.knees = -1;
    }
    this.view = this.computeView();
  }

  private tickAir(ev: KeyEvent | null, takeoffHeld: boolean): void {
    const inp: JumpInput = {
      ...NO_INPUT,
      takeoff: takeoffHeld,
      rotateForward: ev === 'right',
      rotateBack: ev === 'left',
      landTelemark: ev === 'telemark',
      landTwoFeet: ev === 'twoFeet',
    };
    const before = this.jump;
    this.jump = this.stepJump(before, inp);
    const j = this.jump;
    if (isModern(j)) this.flightWind.add(j);
    if (before.phase !== 'flight' && j.phase === 'flight') this.takeoffKmh = jumpKmh(before);
    if (j.phase === 'finished' && j.touchdown) {
      this.stage = 'outrun';
      this.beginOutrun();
    } else {
      this.stage = j.phase === 'flight' ? 'flight' : 'inrun';
    }
    this.view = this.computeView();
  }

  // ---- views / animation frames (SJ3 animation blocks in hyppy) ----

  /**
   * SJ3: ssuunta / kulmas (SJ3.PAS:1913-1925) — the skis "float" after a mistimed take-off: tips up when late, tips down when early,
   * flat with no take-off. Modern decides early/late with its own timing (timingError, ±perfectBand = no wobble); the swing itself is
   * the Classic state machine with the press count (same scale, pushTicks = 16). One call per drawn flight tick; render only.
   */
  private modernSkiPitch(j: ModernJumpState): number {
    const w = this.wobble;
    if (w.started) {
      skiWobble(w);
      return w.skiPitch;
    }
    // first flight tick: SJ3 sets the mode after this tick's wobble step, so the swing starts on the next tick
    w.started = true;
    const m = j.modern;
    const e = timingError(m.c, m.mods, m.takeoffTicks);
    w.takeoffTicks = m.takeoffPush;
    w.skiWobble = m.takeoffPush === 0 || e === 0 ? WOBBLE.NONE : e < 0 ? WOBBLE.TIPS_UP : WOBBLE.TIPS_DOWN;
    return 0;
  }

  /** the view of the current tick; the start bar stays where the jumper of this jump sat */
  /** counts every view (JumperView.clock) */
  private viewClock = 0;
  private computeView(): JumperView {
    return { ...this.poseView(), clock: this.viewClock++ };
  }

  private poseView(): JumperView {
    const v = this.computeStageView();
    if (this.stage === 'bar' || this.barX === null) this.barX = v.x;
    return { ...v, barX: this.barX };
  }

  private computeStageView(): JumperView {
    const j = this.jump;
    const h = j.hill;
    const qx = h.takeoffEdgeX + 0.5;
    const rx = j.distX + qx;
    const trk = TrainingSession.smoothTrack ? trackOf(this.hill.def) : null;
    /** ground height under the jumper: smooth track or the interpolated grid */
    const gy = (x: number): number => (trk ? trk.y(x) : smoothGround(h, x));
    /** ski frame on the ground: the smooth slope with a dead band, or the integer MakiKulma */
    const skiOn = (x: number): number => {
      if (!trk) return skiOnGround(slope(h, Math.round(x)));
      this.skiHeld = hold(this.skiHeld, trk.idx(x));
      return skiOnGround(Math.round(this.skiHeld));
    };

    if (this.stage === 'bar') {
      let frame = 164;
      let spit: { x: number; y: number } | null = null;
      const y = gy(rx);
      if (this.barCounter > 0) {
        const k = this.barCounter;
        // SJ3: spit (kulmalaskuri 3025..3200): ballistic pixel pushed by the wind; it ends when it reaches the ground.
        // The original compares screen coordinates with the profile; here both are in world coordinates.
        if (k > 3024 && k < 4000) {
          const t = k - 3024;
          if (t === 1) this.spitVx = 0.6;
          this.spitVx += (j.wind.value - 20) / 10000;
          const sx = j.x + 4 + roundHalfAway(t * this.spitVx); // SJ3: x - Maki.X + 4 (x is the integer pixel column)
          const sy = ground(h, j.x) - 10 + Math.floor((t * t) / 160); // SJ3: y = round(kor) = Profiili(x)
          if (sy < ground(h, sx)) spit = { x: sx, y: sy };
          else this.barCounter = 0;
        }
        if (this.barCounter > 0) {
          const p = barPose(this.barCounter);
          frame = p.frame;
          this.barCounter = p.done ? 0 : this.barCounter + 1;
        }
      }
      // SJ3: SuksiLaskussa(MakiKulma(x)) — skis lie along the inrun
      const skiFrame = skiOn(trk ? rx : j.x);
      const extra: ExtraInfo | undefined = this.knees >= 0 ? { knees: this.knees } : undefined;
      return { x: rx, y, jumperFrame: frame, skiFrame, split: false, bodyX: rx, bodyY: y, spit, extra };
    }

    if ((this.stage === 'outrun' || (this.stage === 'done' && this.outrun?.stopped !== undefined && this.outrun.stopped >= 0)) && this.outrun) {
      const o = this.outrun;
      const bx = o.bodyX;
      // `attached` only says whether the skis go with a fallen jumper; on his feet he always stands on them
      const onSkis = o.attached || o.fall === 0;
      const extra: ExtraInfo = { t: o.ticks, joy: joyVariant(this.seed), joyReps: joyReps(this.seed) };
      if (o.jumperFrame >= 139 && o.jumperFrame <= 141) extra.joyT = o.ticks - o.startAnim - JOY_FROM;
      if (o.deep && o.ticks < DEEP_LANDING_TICKS) {
        extra.deep = o.ticks;
        extra.deepTele = o.landing === 1;
      }
      // braking crouch only when there is a reason: after a far landing, or braking uphill; otherwise the jumper rides in standing
      if (o.brake && (o.deep || uphill(h, o.skiX))) extra.brake = o.brake;
      if (o.skisOff >= 0) extra.skisOff = o.skisOff;
      return {
        x: o.skiX,
        y: gy(o.skiX),
        jumperFrame: o.jumperFrame,
        skiFrame: onSkis ? skiOn(o.skiX) : o.skiFrame,
        split: true,
        ...(onSkis ? { groundAngle: Math.atan((gy(o.skiX + 9) - gy(o.skiX - 6)) / 15) } : {}),
        bodyX: bx,
        bodyY: gy(bx),
        extra,
      };
    }

    if (j.phase === 'flight' || (j.phase === 'finished' && j.touchdown)) {
      // flight (the final touchdown tick is drawn as flight; the outrun starts on the next one)
      const useSlope = j.heightAboveGround < 6 && j.distX > 20;
      const skiPitch = isModern(j) ? this.modernSkiPitch(j) : j.skiPitch;
      const skiFrame = useSlope ? skiOnSlope(Math.floor(slope(h, j.x) / (j.heightAboveGround + 1))) : skiInFlight(skiPitch);
      let jumperFrame = flightPose(j.bodyAngle);
      const ponn = this.ponnPhase;
      if (this.ponnPhase < 25) jumperFrame = takeoffPose(this.ponnPhase++);
      const air: AirInfo = { ponn, bodyAngle: j.bodyAngle, ticks: ponn < 25 ? 0 : this.airTicks++, height: j.heightAboveGround };
      return { x: rx, y: j.posY, jumperFrame, skiFrame, split: false, bodyX: rx, bodyY: j.posY, air };
    }

    // inrun
    const skiFrame = skiOn(trk ? rx : j.x);
    let jumperFrame = inrunPose(skiFrame);
    if (j.inrunTicks < 28) jumperFrame = 165 + Math.floor(j.inrunTicks / 7);
    const ponn = this.ponnPhase;
    // SJ3: PonnAnim 24..50 → 112 — a take-off pressed long before the edge (≥ 24 ticks) runs the pose chain out while the jumper is
    // still on the table, so the flight pose 112 shows on the ground (the failed "too early" take-off). The HD chain does the same:
    // ponn ≥ 25 with ticks 0 draws the 112 end of the flight chain (tween.ts flightQ).
    if (j.takeoffTicks > 0) {
      jumperFrame = takeoffPose(ponn);
      this.ponnPhase++;
    }
    const y = gy(rx);
    const air: AirInfo | undefined = j.takeoffTicks > 0 ? { ponn, bodyAngle: j.bodyAngle, ticks: 0, height: 0 } : undefined;
    return { x: rx, y, jumperFrame, skiFrame, split: false, bodyX: rx, bodyY: y, air };
  }

  // ---- landing: result, records, outrun ----

  private beginOutrun(): void {
    const j = this.jump;
    const td = j.touchdown;
    if (!td) return;
    const res = result(j);
    // far / hard landing (HD deep crouch): at or beyond HS, or a high speed into the slope (from the last flight tick)
    const dx = j.distX + j.hill.takeoffEdgeX + 0.5 - this.view.x;
    const dy = j.posY - this.view.y;
    const t = (ground(j.hill, j.x + 3) - ground(j.hill, j.x - 3)) / 6; // slope under the skis (tan)
    const impact = (dy - dx * t) / Math.sqrt(1 + t * t);
    // Modern: the impact is the equivalent landing height itself (above the safe height = a hard landing)
    const hard = isModern(j) ? j.modern.hEq >= MODERN.hSafe : impact >= DEEP_LANDING_IMPACT;
    const deep = td.fall === FALL_NONE && (td.distanceDm >= this.hill.def.hs * 10 || hard);
    this.lastResult = res;
    this.jumpsMade++;
    this.completed = { seed: this.seed, hillId: this.hill.def.id, gate: this.gate, inputs: this.rec, wind: this.competitionWind, mods: this.competitionMods };
    const counts = !this.testWind; // a jump in a forced wind is a test: no session best, no hill record
    const training = !this.competitionWind; // the training best has no wind / gate points
    if (counts && training && res.score && (this.sessionBest === null || res.score.total > this.sessionBest)) {
      this.sessionBest = res.score.total;
    }
    if (counts && td.fall === FALL_NONE && td.distanceDm > this.hillRecord) {
      this.hillRecord = td.distanceDm;
      this.newRecord = true;
      this.saveRecord();
    }
    const kr = this.hill.profile.kr;
    this.outrun = {
      ticks: 0,
      startAnim: 100 - (j.landing === 2 ? 50 : 0),
      attached: this.present.next() < 0.5, // SJ3: random(2) "OK"
      skiDist: j.distX,
      bodyDist: j.distX,
      skiSpeed: j.speedX,
      bodySpeed: j.speedX,
      grade: kr !== 0 ? Math.round(td.distanceDm / kr) * 10 : 0,
      fall: td.fall,
      landing: j.landing,
      bodyAngle: j.bodyAngle,
      skiFrame: 71,
      jumperFrame: j.landing > 0 ? 113 + j.landing : 127,
      skiX: j.distX + j.hill.takeoffEdgeX + 0.5,
      bodyX: j.distX + j.hill.takeoffEdgeX + 0.5,
      deep,
      brake: 0,
      brakeTicks: 0,
      stopped: -1,
      skisOff: -1,
    };
  }

  /** SJ3 "*** LASKU ***" loop, ported from prototype 5 (_stepOutrun). */
  private tickOutrun(ev: KeyEvent | null): void {
    const o = this.outrun;
    if (!o) return;
    const h = this.hill.profile;
    const qx = h.takeoffEdgeX + 0.5;
    o.ticks++;

    o.skiDist += o.skiSpeed * 0.008;
    o.bodyDist += o.bodySpeed * 0.008;
    if (o.attached) o.skiDist = o.bodyDist;
    o.skiX = o.skiDist + qx;
    o.bodyX = o.bodyDist + qx;
    const sx = Math.round(o.skiX);
    const bx = Math.round(o.bodyX);

    o.skiFrame = skiOnSlope(slope(h, sx));
    o.jumperFrame = outrunPose(o.skiFrame, o.landing);
    if (o.ticks < 7 && o.landing > 0) o.jumperFrame = 113 + o.landing;

    let out = false;
    if (o.fall > 0) {
      if (o.ticks > 50 && o.bodySpeed > 0) o.bodySpeed -= 0.8;
      if (o.bodySpeed < 0) {
        o.bodySpeed = 0;
        if (o.attached) out = true;
      }
      const skiIdx = skiOnSlope(slope(h, bx)) - 71;
      if (o.fall === 1 || o.fall === 2) {
        const temp = Math.max(0, 2 - Math.floor(o.bodyAngle / 80));
        let f = 142 + Math.floor(o.ticks / 10) + temp;
        if (o.fall === 2) f = 142 + Math.floor((o.ticks - 6) / 10) + temp;
        if (f > 145) {
          f = 144;
          if (skiIdx === 4) f = 145;
          else if (skiIdx === 5) f = 146;
          else if (skiIdx === 6) f = 147;
          else if (skiIdx >= 7 && skiIdx <= 12) f = 148;
        }
        if (!(o.fall === 2 && o.ticks < 6)) o.jumperFrame = f;
      } else if (o.fall === 3 && o.ticks > 14) {
        let f = 151 + Math.floor((o.ticks - 14) / 10);
        if (f > 155) {
          f = 163;
          if (skiIdx >= 3 && skiIdx <= 4) f = 162;
          else if (skiIdx >= 5 && skiIdx <= 6) f = 161;
          else if (skiIdx >= 7 && skiIdx <= 12) f = 160;
        } else if (o.landing === 2) f += 5;
        o.jumperFrame = f;
      }
    } else {
      if (o.ticks > o.startAnim) o.jumperFrame = this.reactionFrame(o);
      // Not in SJ3 (the jumper slides to the end of the hill): brake so the skis stop BRAKE_MARGIN px before the end.
      // Presentation only (the result is fixed at the touchdown); prepares the uphill run-outs. v in px/tick.
      const v = o.skiSpeed * 0.008;
      const room = hillWidth(h) - 30 - BRAKE_MARGIN - o.skiX;
      if (o.brake > 0 || (v > 0 && room <= (v * v) / (2 * BRAKE_DECEL))) {
        const nv = Math.max(0, v - BRAKE_DECEL);
        o.skiSpeed = o.bodySpeed = nv / 0.008;
        o.brakeTicks++;
        o.brake = nv === 0 ? 0 : o.brakeTicks > 8 && nv > 0.3 ? 2 : 1;
        if (nv === 0) {
          o.stopped = 0;
          out = true;
        }
      }
    }

    if (ev === 'enter') out = true; // SJ3: only Esc/Enter interrupts the run-out
    if (sx > hillWidth(h) - 30 || o.ticks >= outrunMaxTicks(h)) out = true;

    this.view = this.computeView();
    if (out) this.stage = 'done';
  }

  /** SJ3: reaction after a clean landing, depends on the grade (% of K) */
  private reactionFrame(o: Outrun): number {
    const temp = Math.min(6, Math.floor((o.ticks - o.startAnim) / 12));
    let f = 136;
    if (temp === 0) f = 122 + o.landing * 6;
    else if (temp === 1) f = 123 + o.landing * 6;
    else if (temp === 2) f = 136;
    else if (o.grade <= 75) f = 137;
    else if (o.grade >= 105 && o.grade <= 200) {
      f = 139;
      if (temp > 3) f = o.grade > 114 ? 141 : 140;
    }
    return f;
  }

  /** After the braked stop ('done'): the reaction plays to its end, then the jumper takes the skis off (HD). Render only. */
  private tickStopped(): void {
    const o = this.outrun;
    if (!o || o.stopped < 0) return;
    o.ticks++;
    o.stopped++;
    o.brake = 0;
    const reactionOver = o.ticks > o.startAnim + 7 * 12;
    o.jumperFrame = o.ticks > o.startAnim ? this.reactionFrame(o) : 136;
    if (reactionOver) {
      o.jumperFrame = 136;
      o.skisOff = o.skisOff < 0 ? (o.stopped >= SKIS_OFF_DELAY ? 0 : -1) : o.skisOff + 1;
    }
    this.view = this.computeView();
  }

  // ---- records ----

  /** SJ3: first column whose distance reaches the hill record (HRLen); flag drawn 9 px above the ground. */
  private updateRecordFlag(): void {
    this.recordFlag = null;
    if (this.hillRecord <= 0) return;
    const h = this.hill.profile;
    for (let x = h.takeoffEdgeX + 2; x <= hillWidth(h); x++) {
      if (distanceDm(h, x - h.takeoffEdgeX - 1, ground(h, x)) >= this.hillRecord) {
        this.recordFlag = { x, y: ground(h, x) - 9 };
        return;
      }
    }
  }

  /** a longer jump made off the screen (a simulated CPU jump) moves the hill record; true = it did */
  noteRecord(dm: number): boolean {
    if (this.testWind || dm <= this.hillRecord) return false;
    this.hillRecord = dm;
    this.newRecord = false;
    this.saveRecord();
    this.updateRecordFlag();
    return true;
  }

  /** the stored record of any hill of the list, dm; 0 = none */
  recordOf(i: number): number {
    const h = this.hills[i];
    if (!h) return 0;
    try {
      const v = Number(this.store?.getItem(this.ruleset === 'modern' ? hrKeyModern(h.def.id) : hrKey(i)) ?? 0);
      return Number.isFinite(v) && v > 0 ? v : 0;
    } catch {
      return 0;
    }
  }

  private recordKey(): string {
    return this.ruleset === 'modern' ? hrKeyModern(this.hill.def.id) : hrKey(this.hillIndex);
  }

  private saveRecord(): void {
    try {
      this.store?.setItem(this.recordKey(), String(this.hillRecord));
    } catch {
      /* storage may be unavailable; the record then lives for this session only */
    }
  }

  private loadRecord(): void {
    this.hillRecord = 0;
    try {
      const v = Number(this.store?.getItem(this.recordKey()) ?? 0);
      if (Number.isFinite(v) && v > 0) this.hillRecord = v;
    } catch {
      /* ignore */
    }
  }
}

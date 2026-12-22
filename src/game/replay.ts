// Replays (docs/02 §7): a jump is fully determined by {seed, hill, gate} plus the input of every tick,
// because TrainingSession is deterministic. The file stores the inputs run-length encoded.
import type { ModernMods, WindSetup } from '../sim/modern';
import type { KeyEvent, TickInput } from './input';
import { TrainingSession, type KeyValueStore, type Ruleset, type TrainingHill } from './session';

export const REPLAY_VERSION = 1;

export interface Replay {
  version: number;
  seed: number;
  hillId: string;
  gate: number;
  /** total number of ticks (sum of the run lengths) */
  ticks: number;
  /** run-length pairs [code, count]; code = event index (0 = none) + 8 when take-off is held */
  inputs: [number, number][];
  /** physics ruleset (absent = classic: replays from before step F) */
  ruleset?: Ruleset;
  /** competition jumps: the wind of the competition instead of the seed's training wind */
  wind?: WindSetup;
  /** career jumps: the modifiers of the jumper */
  mods?: ModernMods;
}

const EVENTS: (KeyEvent | null)[] = [null, 'right', 'left', 'up', 'telemark', 'twoFeet', 'enter', 'escape'];
const HELD = 8;

export const encodeTick = (t: TickInput): number => EVENTS.indexOf(t.event) + (t.takeoffHeld ? HELD : 0);

export function decodeTick(code: number): TickInput {
  const event = EVENTS[code & (HELD - 1)];
  if (event === undefined) throw new Error(`replay: bad input code ${code}`);
  return { takeoffHeld: (code & HELD) !== 0, event };
}

export function encodeInputs(ticks: readonly TickInput[]): [number, number][] {
  const runs: [number, number][] = [];
  for (const t of ticks) {
    const code = encodeTick(t);
    const last = runs[runs.length - 1];
    if (last && last[0] === code) last[1]++;
    else runs.push([code, 1]);
  }
  return runs;
}

export function decodeInputs(runs: readonly (readonly [number, number])[]): TickInput[] {
  const out: TickInput[] = [];
  for (const [code, count] of runs) {
    const t = decodeTick(code);
    for (let i = 0; i < count; i++) out.push(t);
  }
  return out;
}

export function makeReplay(seed: number, hillId: string, gate: number, inputs: readonly TickInput[], ruleset: Ruleset = 'classic'): Replay {
  const r: Replay = { version: REPLAY_VERSION, seed: seed >>> 0, hillId, gate, ticks: inputs.length, inputs: encodeInputs(inputs) };
  if (ruleset !== 'classic') r.ruleset = ruleset;
  return r;
}

export function parseReplay(json: unknown): Replay {
  const r = json as Partial<Replay> | null;
  if (!r || r.version !== REPLAY_VERSION || typeof r.seed !== 'number' || typeof r.hillId !== 'string' || typeof r.gate !== 'number' || !Array.isArray(r.inputs)) {
    throw new Error('replay: unsupported file');
  }
  return r as Replay;
}

/** Longest tail the player waits for the run-out to end after the recorded input is used up. */
const MAX_TAIL_TICKS = 800;

/** Drives a fresh session with the recorded input; the session writes nothing to the record store. */
export class ReplayPlayer {
  readonly session: TrainingSession;
  private readonly inputs: TickInput[];
  private pos = 0;

  constructor(
    hills: TrainingHill[],
    readonly replay: Replay,
    store: KeyValueStore | null = null,
  ) {
    const index = hills.findIndex((h) => h.def.id === replay.hillId);
    if (index < 0) throw new Error(`replay: unknown hill "${replay.hillId}"`);
    const readOnly: KeyValueStore | null = store && { getItem: (k) => store.getItem(k), setItem: () => undefined };
    this.session = new TrainingSession(hills, () => replay.seed, readOnly, { ruleset: replay.ruleset ?? 'classic' });
    this.session.selectHill(index);
    if (replay.wind) this.session.beginCompetitionJump({ seed: replay.seed, wind: replay.wind, gate: replay.gate, mods: replay.mods });
    else this.session.setGate(replay.gate);
    this.inputs = decodeInputs(replay.inputs);
  }

  get finished(): boolean {
    return this.session.stage === 'done' || this.pos >= this.inputs.length + MAX_TAIL_TICKS;
  }

  /** one 1/70 s tick */
  tick(): void {
    if (this.finished) return;
    this.session.tick(this.inputs[this.pos] ?? { takeoffHeld: false, event: null });
    this.pos++;
  }

  /** runs to the end (tests, tools) */
  runAll(): TrainingSession {
    while (!this.finished) this.tick();
    return this.session;
  }
}

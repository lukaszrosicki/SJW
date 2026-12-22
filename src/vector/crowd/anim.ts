// The movement of a crowd. A stand is not baked frame by frame: every row is cut into a few groups of spectators (stretches of
// the row, each split into every other person), every group is baked once with the arms down and once with the arms up, and
// the game only lifts the groups and swaps the two pictures. One cut serves every kind of movement. Render only: `t` is the
// clock of the screen, never of the simulation. Pure.
import type { Reaction } from '../../audio/catalogue';
import type { Shape } from '../types';

export type CrowdDuring = 'none' | 'wave' | 'rows' | 'alternate' | 'random';

export const DURING_KINDS: readonly { id: CrowdDuring; label: string }[] = [
  { id: 'none', label: 'stoją' },
  { id: 'wave', label: 'fala wzdłuż trybuny' },
  { id: 'rows', label: 'skaczą rzędami' },
  { id: 'alternate', label: 'co druga osoba' },
  { id: 'random', label: 'pojedynczy, losowo' },
];

export interface CrowdAnim {
  during: CrowdDuring;
  /** height of a jump, fraction of the figure's height */
  amp: number;
  /** seconds of one round of the movement during the jump */
  period: number;
  /** the stands cheer or fall silent after the landing, together with their sound */
  react: boolean;
}

export const DEFAULT_CROWD_ANIM: Readonly<CrowdAnim> = Object.freeze({ during: 'none', amp: 0.18, period: 2.5, react: true });

const num = (v: unknown, d: number, lo: number, hi: number): number => (typeof v === 'number' && Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : d);

/** a stored animation, clamped; undefined when it is the default one */
export function normalizeCrowdAnim(raw: unknown): CrowdAnim | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const o = raw as Partial<CrowdAnim>;
  const out: CrowdAnim = {
    during: DURING_KINDS.find((k) => k.id === o.during)?.id ?? 'none',
    amp: num(o.amp, DEFAULT_CROWD_ANIM.amp, 0, 1),
    period: num(o.period, DEFAULT_CROWD_ANIM.period, 0.5, 20),
    react: o.react !== false,
  };
  return (Object.keys(out) as (keyof CrowdAnim)[]).every((k) => out[k] === DEFAULT_CROWD_ANIM[k]) ? undefined : out;
}

/** does the crowd ever move? One that does not is baked like any still layer */
export const crowdMoves = (a: CrowdAnim): boolean => a.during !== 'none' || a.react;

/** the most stretches a row is cut into, and the fewest places of a stretch */
export const MAX_SEGMENTS = 8;
export const MIN_SEGMENT_PLACES = 4;

/** how many places of a row with `places` of them make one stretch */
export const segmentLength = (places: number): number => Math.max(MIN_SEGMENT_PLACES, Math.ceil(places / MAX_SEGMENTS));

export interface CrowdGroup {
  block: number;
  row: number;
  rows: number;
  /** every other person: 0 or 1 */
  parity: number;
  /** the middle of the stretch along its row, 0..1 */
  along: number;
  /** figure height, layer px */
  h: number;
  /** stable random numbers of the group, 0..1 */
  rnd: [number, number, number];
  /** its spectators, in draw order */
  shapes: Shape[];
}

const rand = (a: number, b: number, c: number, d: number, e: number): number => {
  let h = 0x811c9dc5;
  for (const p of [a, b, c, d, e]) {
    h = Math.imul(h ^ p, 0x01000193);
    h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
    h ^= h >>> 13;
  }
  return (h >>> 0) / 4294967296;
};

/** the spectators cut into groups, in draw order: the rows as they came (the farthest first), then along the row */
export function crowdGroups(shapes: readonly Shape[]): CrowdGroup[] {
  const rows = new Map<string, Map<number, Shape[]>>();
  for (const s of shapes) {
    const f = s.fan;
    if (!f) continue;
    const key = `${f.block}:${f.row}`;
    let row = rows.get(key);
    if (!row) rows.set(key, (row = new Map()));
    const part = f.segment * 2 + (f.index % 2);
    const list = row.get(part);
    if (list) list.push(s);
    else row.set(part, [s]);
  }
  const out: CrowdGroup[] = [];
  for (const row of rows.values()) {
    for (const [part, list] of [...row.entries()].sort((a, b) => a[0] - b[0])) {
      const f = list[0]!.fan!;
      const parity = part % 2;
      out.push({
        block: f.block, row: f.row, rows: f.rows, parity,
        along: list.reduce((a, s) => a + s.fan!.along, 0) / list.length,
        h: list.reduce((a, s) => a + s.fan!.h, 0) / list.length,
        rnd: [rand(f.block, f.row, f.segment, parity, 1), rand(f.block, f.row, f.segment, parity, 2), rand(f.block, f.row, f.segment, parity, 3)],
        shapes: list,
      });
    }
  }
  return out;
}

/** how the stands take a landing: from `at` (seconds of the screen's clock) on */
export interface CrowdReaction {
  kind: Reaction;
  at: number;
}

/** how long the reaction lasts, the share of the groups that join in and the height of their jumps (times `amp`) */
export const REACTIONS: Record<Reaction, { seconds: number; share: number; jump: number }> = {
  weak: { seconds: 2.5, share: 0.35, jump: 0.5 },
  good: { seconds: 4, share: 0.75, jump: 0.9 },
  great: { seconds: 5.5, share: 1, jump: 1.1 },
  record: { seconds: 7, share: 1, jump: 1.35 },
  fall: { seconds: 3, share: 1, jump: 0 },
};

export interface Pose {
  /** layer px, negative = up */
  dy: number;
  /** the picture with raised arms */
  up: boolean;
}

const STAND: Pose = { dy: 0, up: false };
const frac = (v: number): number => v - Math.floor(v);
/** one hop in the first `window` of a round: the phase `f` runs 0..1 */
const hop = (f: number, window: number, height: number): Pose => (f < window ? { dy: -height * Math.sin((Math.PI * f) / window), up: true } : STAND);

/** where a group is at time `t` */
export function poseOf(a: CrowdAnim, g: CrowdGroup, t: number, reaction?: CrowdReaction | null): Pose {
  const height = a.amp * g.h;
  if (a.react && reaction) {
    const r = REACTIONS[reaction.kind];
    // nobody starts and stops at the very same moment
    const since = t - reaction.at - g.rnd[0] * 0.25;
    const lasts = r.seconds * (0.8 + 0.2 * g.rnd[1]);
    if (since >= 0 && since < lasts) {
      // a fall: the movement stops, and the stand sinks a little for a moment
      if (reaction.kind === 'fall') return since < 0.7 ? { dy: 0.06 * g.h * Math.sin((Math.PI * since) / 0.7), up: false } : STAND;
      if (g.rnd[2] >= r.share) return STAND;
      const period = 0.42 * (0.85 + 0.3 * g.rnd[1]);
      return { dy: -height * r.jump * Math.abs(Math.sin((Math.PI * since) / period)), up: true };
    }
  }
  const round = t / a.period;
  switch (a.during) {
    case 'none':
      return STAND;
    case 'wave':
      return hop(frac(round - g.along), 0.22, height);
    case 'rows':
      // the farthest row first, one block like another
      return hop(frac(round - g.row / Math.max(2, g.rows)), Math.min(0.4, 1.2 / Math.max(2, g.rows)), height);
    case 'alternate':
      return hop(frac(round + g.parity / 2), 0.4, height);
    case 'random':
      return hop(frac(round / (0.7 + 0.9 * g.rnd[0]) + g.rnd[1]), 0.2, height);
  }
}

/** does the whole crowd stand at time `t`? Then it is drawn as one still picture */
export const crowdStands = (a: CrowdAnim, t: number, reaction?: CrowdReaction | null): boolean =>
  a.during === 'none' && (!a.react || !reaction || t < reaction.at || t > reaction.at + 0.25 + REACTIONS[reaction.kind].seconds);

/** a spectator as he looks in a pose */
export function posed(s: Shape, pose: Pose): Shape {
  const up = pose.up ? s.fan?.up : undefined;
  const box = up?.box ?? s.box;
  if (!up && !pose.dy) return s;
  return { ...s, ...(up ? { image: up.image } : {}), box: [box[0], box[1] + pose.dy, box[2], box[3] + pose.dy] };
}

/** every spectator at time `t`, in the draw order of the groups (as the game draws them) */
export const posedShapes = (shapes: readonly Shape[], a: CrowdAnim, t: number, reaction?: CrowdReaction | null): Shape[] =>
  crowdGroups(shapes).flatMap((g) => {
    const pose = poseOf(a, g, t, reaction);
    return g.shapes.map((s) => posed(s, pose));
  });

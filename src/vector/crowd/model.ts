// The crowd of a "kibice" layer: where the spectators stand (on the picture of the stands layer, in fractions of that picture,
// so they move and grow with it), which figures they are and how full the stands are. Pure and deterministic: the same
// settings always put the same figure on the same place, and a fuller stand only ADDS spectators. No DOM.
import type { Attendance } from '../../audio/catalogue';
import { SEASONS, WEATHERS, seasonOf, weatherOf, type LightStyleId, type SeasonId, type WeatherId } from '../light/styles';
import type { Box, Shape, VecLayerId } from '../types';
import { builtinFigures, type CrowdFigure, type FigurePicture } from './figures';
import { normalizeCrowdAnim, segmentLength, type CrowdAnim } from './anim';

export type { CrowdFigure, FigurePicture } from './figures';

export type XY = [u: number, v: number];

export interface CrowdBlock {
  /** stays with the block: its spectators do not change when other blocks come and go */
  id: number;
  /** 'area': four corners where the feet stand (top left, top right, bottom right, bottom left), the top row is the farthest;
   *  'line': one row between two ends */
  kind: 'area' | 'line';
  /** fractions of the stands picture */
  points: XY[];
  /** area only */
  rows: number;
  /** height of a figure in the nearest row, fraction of the picture's height */
  size: number;
  /** from one spectator to the next in the nearest row, fraction of the picture's width */
  spacing: number;
  /** 0 = like soldiers, 1 = very uneven */
  jitter: number;
  /** area only: size (and spacing) of the farthest row compared with the nearest, 1 = the same */
  far: number;
}

/** own figures, for a season and / or a weather; without both it is the set for everything else */
export interface CrowdSet {
  season?: SeasonId;
  weather?: WeatherId;
  figures: CrowdFigure[];
}

export interface CrowdCfg {
  /** the layer of the stands: the crowd takes its parallax, its picture is what the places are measured on */
  host: VecLayerId;
  blocks: CrowdBlock[];
  /** missing = the built-in figures */
  sets?: CrowdSet[];
  /** the part of the places taken when the hill says "few" / "full" */
  few: number;
  full: number;
  /** how it moves; missing = stands during the jump and reacts to the landing */
  anim?: CrowdAnim;
  /** the spectators also sit on the seats of the stands sprites of the host layer (Sprite.seats, crowd/scene.ts) */
  fromSprites?: boolean;
}

export const DEFAULT_FEW = 0.35;
export const DEFAULT_FULL = 1;
export const MAX_BLOCKS = 24;
export const MAX_ROWS = 40;
export const MAX_FIGURES = 24;
/** the most spectators of one layer, at full attendance */
export const MAX_FANS = 4000;

export const newCrowd = (host: VecLayerId = 'stadium'): CrowdCfg => ({ host, blocks: [], few: DEFAULT_FEW, full: DEFAULT_FULL });

const num = (v: unknown, d: number, lo: number, hi: number): number => (typeof v === 'number' && Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : d);

const SVG_NAME = /^\w[\w.-]*\.svg$/i;
const fileOk = (f: unknown): f is string => typeof f === 'string' && SVG_NAME.test(f) && !f.includes('..');

function normalizePicture(raw: unknown): FigurePicture | undefined {
  const o = raw as Partial<FigurePicture> | null | undefined;
  if (!o || !fileOk(o.file)) return undefined;
  const w = num(o.w, 0, 0, 100000);
  const h = num(o.h, 0, 0, 100000);
  return w > 0 && h > 0 ? { file: o.file, w, h } : undefined;
}

function normalizeSets(raw: unknown): CrowdSet[] | undefined {
  const out: CrowdSet[] = [];
  for (const item of Array.isArray(raw) ? (raw as Partial<CrowdSet>[]) : []) {
    if (!item) continue;
    const season = SEASONS.find((s) => s.id === item.season)?.id;
    const weather = WEATHERS.find((w) => w.id === item.weather)?.id;
    if (out.some((s) => s.season === season && s.weather === weather)) continue;
    const figures = (Array.isArray(item.figures) ? item.figures : []).flatMap((f): CrowdFigure[] => {
      const base = normalizePicture(f);
      if (!base) return [];
      const up = normalizePicture((f as CrowdFigure).up);
      return [{ ...base, ...(up ? { up } : {}) }];
    }).slice(0, MAX_FIGURES);
    out.push({ ...(season ? { season } : {}), ...(weather ? { weather } : {}), figures });
  }
  return out.length ? out : undefined;
}

function normalizeBlocks(raw: unknown): CrowdBlock[] {
  const out: CrowdBlock[] = [];
  for (const item of Array.isArray(raw) ? (raw as Partial<CrowdBlock>[]) : []) {
    if (!item || out.length >= MAX_BLOCKS) continue;
    const kind = item.kind === 'line' ? 'line' : 'area';
    const points = (Array.isArray(item.points) ? item.points : []).flatMap((p): XY[] => (Array.isArray(p) && Number.isFinite(p[0]) && Number.isFinite(p[1]) ? [[num(p[0], 0, -2, 3), num(p[1], 0, -2, 3)]] : []));
    if (points.length !== (kind === 'line' ? 2 : 4)) continue;
    let id = Math.floor(num(item.id, 0, 0, 1e6));
    while (!id || out.some((b) => b.id === id)) id++;
    out.push({
      id, kind, points,
      rows: kind === 'line' ? 1 : Math.round(num(item.rows, 4, 1, MAX_ROWS)),
      size: num(item.size, 0.04, 0.002, 1),
      spacing: num(item.spacing, 0.01, 0.0005, 1),
      jitter: num(item.jitter, 0.4, 0, 1),
      far: kind === 'line' ? 1 : num(item.far, 0.85, 0.2, 1),
    });
  }
  return out;
}

/** a stored crowd, clamped; undefined when there is none */
export function normalizeCrowd(raw: unknown): CrowdCfg | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const o = raw as Partial<CrowdCfg>;
  const sets = normalizeSets(o.sets);
  const anim = normalizeCrowdAnim(o.anim);
  return {
    host: typeof o.host === 'string' && o.host ? o.host : 'stadium',
    blocks: normalizeBlocks(o.blocks),
    ...(sets ? { sets } : {}),
    few: num(o.few, DEFAULT_FEW, 0, 1),
    full: num(o.full, DEFAULT_FULL, 0, 1),
    ...(anim ? { anim } : {}),
    ...(o.fromSprites === true ? { fromSprites: true } : {}),
  };
}

export const newBlockId = (c: CrowdCfg): number => c.blocks.reduce((a, b) => Math.max(a, b.id), 0) + 1;

/** the own set a style shows: season and weather beat the season alone, which beats the weather alone, then the plain set */
export function pickCrowdSet(sets: readonly CrowdSet[] | undefined, style: LightStyleId): CrowdSet | undefined {
  let best: CrowdSet | undefined;
  let score = -1;
  for (const s of sets ?? []) {
    if (!s.figures.length || (s.season && s.season !== seasonOf(style)) || (s.weather && s.weather !== weatherOf(style))) continue;
    const n = (s.season ? 2 : 0) + (s.weather ? 1 : 0);
    if (n > score) [best, score] = [s, n];
  }
  return best;
}

export const figuresFor = (c: CrowdCfg, style: LightStyleId): readonly CrowdFigure[] => pickCrowdSet(c.sets, style)?.figures ?? builtinFigures(seasonOf(style));

/** every picture file the crowd can show in some style */
export function crowdFiles(c: CrowdCfg): string[] {
  const figures = [...(c.sets ?? []).flatMap((s) => s.figures), ...builtinFigures('winter'), ...builtinFigures('summer')];
  return [...new Set(figures.flatMap((f) => [f.file, ...(f.up ? [f.up.file] : [])]))];
}

export const fillOf = (c: CrowdCfg, stands: Attendance): number => (stands === 'few' ? c.few : stands === 'full' ? c.full : 0);

/** the part of the stands picture in layer px: where it lies and how large it is */
export interface PictureRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** one place of the stand, taken or not */
export interface Seat {
  block: number;
  row: number;
  rows: number;
  /** place in the row of `places`, and how far along the row it is (0..1) */
  index: number;
  places: number;
  along: number;
  /** feet, layer px */
  x: number;
  y: number;
  /** figure height, layer px */
  h: number;
  /** stable random numbers of this place, 0..1: the place is taken from fill `rank` up, `pick` chooses the figure */
  rank: number;
  pick: number;
}

/** a stable random number 0..1 from whole numbers */
export function hash01(...parts: number[]): number {
  let h = 0x811c9dc5;
  for (const p of parts) {
    h = Math.imul(h ^ (p | 0), 0x01000193);
    h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
    h ^= h >>> 13;
  }
  return (h >>> 0) / 4294967296;
}

const lerp = (a: XY, b: XY, t: number): XY => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];

/** every place of the crowd in draw order: block by block, the farthest row first, along the row */
export function seatsOf(c: CrowdCfg, picture: PictureRect, seed: number): Seat[] {
  const out: Seat[] = [];
  const px = (p: XY): [number, number] => [picture.x + p[0] * picture.w, picture.y + p[1] * picture.h];
  for (const b of c.blocks) {
    for (let row = 0; row < b.rows; row++) {
      const t = b.rows === 1 ? 1 : row / (b.rows - 1);
      const line = b.kind === 'line';
      const from = px(line ? b.points[0]! : lerp(b.points[0]!, b.points[3]!, t));
      const to = px(line ? b.points[1]! : lerp(b.points[1]!, b.points[2]!, t));
      const near = line ? 1 : b.far + (1 - b.far) * t;
      const height = b.size * picture.h * near;
      const gap = Math.max(0.5, b.spacing * picture.w * near);
      const length = Math.hypot(to[0] - from[0], to[1] - from[1]);
      const count = Math.floor(length / gap + 1e-6) + 1;
      // the row is centred between its ends
      const lead = (length - (count - 1) * gap) / 2;
      for (let index = 0; index < count; index++) {
        if (out.length >= MAX_FANS) return out;
        const r = (salt: number): number => hash01(seed, b.id, row, index, salt);
        const along = length > 0 ? (lead + index * gap) / length : 0.5;
        const off = (salt: number): number => (r(salt) * 2 - 1) * b.jitter;
        out.push({
          block: b.id, row, rows: b.rows, index, places: count, along,
          x: from[0] + (to[0] - from[0]) * along + off(1) * gap * 0.35,
          y: from[1] + (to[1] - from[1]) * along + off(2) * height * 0.12,
          h: height * (1 + off(3) * 0.12),
          rank: r(4),
          pick: r(5),
        });
      }
    }
  }
  return out;
}

export const takenSeats = (seats: readonly Seat[], fill: number): Seat[] => seats.filter((s) => s.rank < fill);

const round = (v: number): number => Math.round(v * 100) / 100;

/** the box of a figure picture standing on the seat; `base` fixes the scale (its height = the height of the figure) */
function boxOf(s: Seat, picture: FigurePicture, base: FigurePicture): Box {
  const k = s.h / (base.person ?? base.h);
  return [round(s.x - (picture.w * k) / 2), round(s.y - picture.h * k), round(s.x + (picture.w * k) / 2), round(s.y)];
}

/** the spectators as shapes, in draw order */
export function crowdShapes(seats: readonly Seat[], figures: readonly CrowdFigure[]): Shape[] {
  if (!figures.length) return [];
  return seats.map((s) => {
    const f = figures[Math.min(figures.length - 1, Math.floor(s.pick * figures.length))]!;
    return {
      d: [],
      image: f.file,
      box: boxOf(s, f, f),
      fan: { block: s.block, row: s.row, rows: s.rows, index: s.index, segment: Math.floor(s.index / segmentLength(s.places)), along: round(s.along), h: round(s.h), ...(f.up ? { up: { image: f.up.file, box: boxOf(s, f.up, f) } } : {}) },
    };
  });
}

// What the vector scene reads from a pack hill, in canvas px of the profile SVG (= grid px, the same numbers as
// PackImport.profilePx): the physics profile split at the take-off edge and the guide lines: the ones written into the SVG
// (maybe edited by hand in Affinity) win, the others are computed from the editor's "Linie" parameters. Pure (no DOM): also a
// tiny SVG reader for the guide lines (transforms applied), per-column queries and the places of the distance boards.
import { computeGuides, normalizeGuides, GUIDES, type GuideId, type GuidesCfg } from './guides';
import type { PackConfig } from './packLayers';
import type { PackImport } from '../sim';
import { pathToPoints } from '../sim/hill/profileSvg';

export type Pt = [number, number];

export interface ArtLine {
  pts: Pt[];
  /** a filled area (pylon, supports, ground under the hanging part): the outline is closed */
  closed: boolean;
}

/** everything the scene needs from a hill; all coordinates in canvas px */
export interface ArtInput {
  /** the hill's name, for the long run-out board */
  name?: string;
  /** canvas size (viewBox) */
  w: number;
  h: number;
  /** the physics profile left of the take-off edge (inrun) and right of it (landing slope + run-out) */
  inrun: Pt[];
  landing: Pt[];
  /** top of the take-off edge */
  edge: { x: number; y: number };
  /** guide lines by id (SCENE_GUIDES) */
  guides: Record<string, ArtLine>;
  /** metres per 4 px (1 px = pk/4 m), K and HS in metres of chord: for the distance boards */
  pk: number;
  kr: number;
  hs: number;
}

// ---- reading guide lines from the SVG text ----
type Mat = [number, number, number, number, number, number];
const IDENT: Mat = [1, 0, 0, 1, 0, 0];
const mul = (m: Mat, n: Mat): Mat => [
  m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1],
  m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3],
  m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5],
];

function parseTransform(t: string | undefined): Mat {
  let m = IDENT;
  if (!t) return m;
  for (const f of t.matchAll(/([a-zA-Z]+)\s*\(([^)]*)\)/g)) {
    const a = (f[2] as string).split(/[\s,]+/).filter(Boolean).map(Number);
    const name = (f[1] as string).toLowerCase();
    if (name === 'translate') m = mul(m, [1, 0, 0, 1, a[0] ?? 0, a[1] ?? 0]);
    else if (name === 'scale') m = mul(m, [a[0] ?? 1, 0, 0, a[1] ?? a[0] ?? 1, 0, 0]);
    else if (name === 'matrix' && a.length === 6) m = mul(m, a as Mat);
  }
  return m;
}

/**
 * paths with one of the given ids, with every transform of their groups applied and the viewBox origin subtracted (canvas px).
 * The editor writes its guide lines at the top level now; older files had them inside the transformed profile group, which
 * `liftGuides` (guides.ts) repairs when the file is opened.
 */
export function readSvgLines(svg: string, ids: readonly string[]): Record<string, ArtLine> {
  const out: Record<string, ArtLine> = {};
  const root = /<svg\b[^>]*>/i.exec(svg);
  const vb = (/\bviewBox\s*=\s*"([^"]*)"/i.exec(root?.[0] ?? '')?.[1] ?? '0 0 0 0').trim().split(/[\s,]+/).map(Number);
  const vx = vb[0] ?? 0;
  const vy = vb[1] ?? 0;
  const stack: Mat[] = [IDENT];
  const clean = svg.replace(/<!--[\s\S]*?-->/g, '');
  for (const m of clean.matchAll(/<(\/?)([a-zA-Z][\w:-]*)((?:[^>"']|"[^"]*"|'[^']*')*?)(\/?)>/g)) {
    const [, closing, rawTag, attrs, selfClose] = m as unknown as [string, string, string, string, string];
    const tag = rawTag.toLowerCase();
    if (tag !== 'g' && tag !== 'path' && tag !== 'svg') continue;
    if (closing) {
      if (tag === 'g' && stack.length > 1) stack.pop();
      continue;
    }
    const mat = mul(stack[stack.length - 1] as Mat, parseTransform(/\btransform\s*=\s*"([^"]*)"/.exec(attrs)?.[1]));
    if (tag === 'g' && !selfClose) stack.push(mat);
    if (tag !== 'path') continue;
    const id = /\bid\s*=\s*"([^"]*)"/.exec(attrs)?.[1];
    const d = /\bd\s*=\s*"([^"]*)"/.exec(attrs)?.[1];
    if (!id || !d || !ids.includes(id)) continue;
    const pts = pathToPoints(d, 0.5).map(([x, y]) => [mat[0] * x + mat[2] * y + mat[4] - vx, mat[1] * x + mat[3] * y + mat[5] - vy] as Pt);
    if (pts.length >= 2) out[id] = { pts, closed: /z\s*$/i.test(d.trim()) };
  }
  return out;
}

// ---- per-column queries (one column = one file px of the picture) ----
/** a polyline with its segments bucketed by integer x, so that "where does the vertical line x cross it" is cheap */
export class ColumnIndex {
  private buckets = new Map<number, number[]>();
  private segs: [number, number, number, number][] = [];

  constructor(line: ArtLine) {
    const p = line.pts;
    const n = p.length;
    const count = line.closed ? n : n - 1;
    for (let i = 0; i < count; i++) {
      const a = p[i] as Pt;
      const b = p[(i + 1) % n] as Pt;
      if (a[0] === b[0]) continue; // vertical pieces never cross a vertical line in the half-open rule
      const id = this.segs.push([a[0], a[1], b[0], b[1]]) - 1;
      for (let x = Math.floor(Math.min(a[0], b[0])); x <= Math.floor(Math.max(a[0], b[0])); x++) {
        let bk = this.buckets.get(x);
        if (!bk) this.buckets.set(x, (bk = []));
        bk.push(id);
      }
    }
  }

  /** sorted y of all crossings with the vertical line at x (half-open on x, so a shared vertex counts once) */
  crossings(x: number): number[] {
    const ys: number[] = [];
    for (const id of this.buckets.get(Math.floor(x)) ?? []) {
      const [ax, ay, bx, by] = this.segs[id] as [number, number, number, number];
      if ((ax <= x && bx > x) || (bx <= x && ax > x)) ys.push(ay + ((x - ax) / (bx - ax)) * (by - ay));
    }
    return ys.sort((u, v) => u - v);
  }
}

// ---- the input of a scene ----
/** the guide lines the scene uses */
export const SCENE_GUIDES: GuideId[] = ['snow', 'base-hill', 'base-ramp', 'bands', 'ramp-pylon', 'hill-supports', 'hill-ground'];

/** the profile in canvas px split at the edge column: the drop under the edge belongs to neither side */
export function splitProfile(profile: readonly Pt[], edgeX: number): { inrun: Pt[]; landing: Pt[] } {
  const inrun = profile.filter((p) => p[0] <= edgeX);
  while (inrun.length > 1 && (inrun[inrun.length - 2] as Pt)[0] === edgeX) inrun.splice(inrun.length - 1, 1);
  const landing = profile.filter((p) => p[0] >= edgeX);
  while (landing.length > 1 && (landing[1] as Pt)[0] === edgeX) landing.shift();
  return { inrun: inrun.map((p) => [p[0], p[1]]), landing: landing.map((p) => [p[0], p[1]]) };
}

/** null when the profile has no take-off edge */
export function artInputFrom(imp: PackImport, svg: string, cfg: PackConfig): ArtInput | null {
  if (!imp.lines.edge) return null;
  const edge = { x: Math.round(imp.lines.edge.x), y: imp.lines.edge.y1 };
  const { inrun, landing } = splitProfile(imp.profilePx as Pt[], edge.x);
  const fromSvg = readSvgLines(svg, GUIDES.map((g) => g.id));
  const missing = SCENE_GUIDES.filter((id) => !fromSvg[id]);
  const computed = missing.length ? computeGuides(imp, cfg.base.kr, cfg.base.pk, normalizeGuides(cfg.guides as Partial<GuidesCfg> | undefined, cfg.snow), missing) : null;
  const guides: Record<string, ArtLine> = {};
  for (const id of SCENE_GUIDES) {
    const s = fromSvg[id];
    const fill = computed?.fills[id];
    const line = computed?.lines[id];
    if (s) guides[id] = s;
    else if (fill) guides[id] = { pts: fill as Pt[], closed: true };
    else if (line) guides[id] = { pts: line as Pt[], closed: false };
  }
  return { w: imp.canvas.w, h: imp.canvas.h, inrun, landing, edge, guides, pk: cfg.base.pk, kr: cfg.base.kr, hs: cfg.base.hs ?? Math.round(1.2 * cfg.base.kr) };
}

/** distance boards every `step` m of chord from the edge, up to HS (grid x of each) */
export function distanceBoards(input: ArtInput, step: number): { x: number; m: number }[] {
  const land = new ColumnIndex({ pts: input.landing, closed: false });
  const s = input.pk / 4;
  const out: { x: number; m: number }[] = [];
  let next = step;
  const end = Math.max(...input.landing.map((p) => p[0]));
  for (let x = Math.ceil(input.edge.x) + 1; x <= end && next <= input.hs + 1e-9; x += 0.25) {
    const yx = land.crossings(x)[0];
    if (yx === undefined) continue;
    if (Math.hypot(x - input.edge.x, yx - input.edge.y) * s >= next) {
      out.push({ x, m: next });
      next += step;
    }
  }
  return out;
}

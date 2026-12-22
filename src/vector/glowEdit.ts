// What the editor does with a light (tab "Światła"): its handles, dragging them, adding and removing points of a row.
// Pure; every function returns a new light.
import { MAX_POINTS, type Glow, type LampsGlow, type XY } from './glow';
import { rowLine } from './glowShapes';

/**
 * A handle: 'all' moves the whole light, 'source' and 'target' the ends of a beam ('target' also of a floodlight's beam),
 * a number moves that point of a row.
 */
export type HandleId = 'all' | 'source' | 'target' | number;

export interface Handle {
  id: HandleId;
  x: number;
  y: number;
}

const round = (v: number): number => Math.round(v * 10) / 10;

export function handlesOf(g: Glow): Handle[] {
  if (g.kind === 'beam') {
    return [{ id: 'source', x: g.x, y: g.y }, { id: 'target', x: g.tx, y: g.ty }, { id: 'all', x: (g.x + g.tx) / 2, y: (g.y + g.ty) / 2 }];
  }
  if (g.kind === 'matrix') return [{ id: 'all', x: g.x, y: g.y }, ...(g.beam ? [{ id: 'target' as const, x: g.beam.tx, y: g.beam.ty }] : [])];
  if (g.points.length === 1) return [{ id: 'all', x: g.points[0]![0], y: g.points[0]![1] }];
  const mean = (k: 0 | 1): number => g.points.reduce((a, p) => a + p[k], 0) / g.points.length;
  // the handle of the whole row hangs under its middle, so that it does not cover a point
  return [...g.points.map((p, i) => ({ id: i, x: p[0], y: p[1] })), { id: 'all', x: mean(0), y: mean(1) + 8 }];
}

/** moves a handle of a light by (dx, dy) */
export function moveGlow(from: Glow, id: HandleId, dx: number, dy: number): Glow {
  const mx = (v: number): number => round(v + dx);
  const my = (v: number): number => round(v + dy);
  if (from.kind === 'lamps') return { ...from, points: from.points.map((p, i): XY => (id === 'all' || id === i ? [mx(p[0]), my(p[1])] : [p[0], p[1]])) };
  if (from.kind === 'beam') {
    return {
      ...from,
      ...(id === 'all' || id === 'source' ? { x: mx(from.x), y: my(from.y) } : {}),
      ...(id === 'all' || id === 'target' ? { tx: mx(from.tx), ty: my(from.ty) } : {}),
    };
  }
  // a floodlight takes its beam along
  const beam = from.beam && (id === 'all' || id === 'target') ? { ...from.beam, tx: mx(from.beam.tx), ty: my(from.beam.ty) } : from.beam;
  return { ...from, ...(id === 'all' ? { x: mx(from.x), y: my(from.y) } : {}), ...(beam ? { beam } : {}) };
}

/** the beam made `length` long, in the same direction */
export function withLength<T extends { tx: number; ty: number }>(b: T, x: number, y: number, length: number): T {
  const old = Math.hypot(b.tx - x, b.ty - y);
  const ux = old ? (b.tx - x) / old : 0;
  const uy = old ? (b.ty - y) / old : 1;
  return { ...b, tx: round(x + ux * length), ty: round(y + uy * length) };
}

const toSegment = (x: number, y: number, a: readonly [number, number], b: readonly [number, number]): number => {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(x - a[0] - dx * t, y - a[1] - dy * t);
};

/** the part of the row nearest to (x, y): between point `after` and the next one, and how far away it is */
export function nearestPart(g: LampsGlow, x: number, y: number): { after: number; distance: number } {
  let best = { after: 0, distance: Infinity };
  for (let i = 0; i + 1 < g.points.length; i++) {
    const line = rowLine(g.points.slice(Math.max(0, i - 1), i + 3), g.curve);
    // the curve of this part lies between its two points in the little line above
    const per = g.curve === 'smooth' && line.length > g.points.length ? (line.length - 1) / (Math.min(g.points.length, i + 3) - Math.max(0, i - 1) - 1) : 1;
    const first = (i > 0 ? 1 : 0) * per;
    for (let k = first; k < first + per; k++) {
      const distance = toSegment(x, y, line[k]!, line[k + 1]!);
      if (distance < best.distance) best = { after: i, distance };
    }
  }
  return best;
}

/** a new point after `after`; without a place: half way along that part (after the last point: the row goes on) */
export function addPoint(g: LampsGlow, after: number, at?: XY): { glow: LampsGlow; index: number } {
  if (g.points.length >= MAX_POINTS) return { glow: g, index: after };
  const i = Math.max(0, Math.min(g.points.length - 1, after));
  const a = g.points[i]!;
  const b = g.points[i + 1];
  let p: XY;
  if (at) p = [round(at[0]), round(at[1])];
  else if (b) p = [round((a[0] + b[0]) / 2), round((a[1] + b[1]) / 2)];
  else {
    const before = g.points[i - 1] ?? [a[0] - 20, a[1]];
    p = [round(2 * a[0] - before[0]), round(2 * a[1] - before[1])];
  }
  const points = [...g.points.slice(0, i + 1), p, ...g.points.slice(i + 1)];
  return { glow: { ...g, points }, index: i + 1 };
}

export function removePoint(g: LampsGlow, index: number): LampsGlow {
  return g.points.length <= 1 ? g : { ...g, points: g.points.filter((_p, i) => i !== index) };
}

/** a row with more than one lamp needs a line to stand on */
export const withLine = (g: LampsGlow): LampsGlow =>
  g.points.length > 1 || (g.count <= 1 && !g.gap) ? g : { ...g, points: [g.points[0]!, [g.points[0]![0] + 30, g.points[0]![1]]] };

/** an independent copy (points, beam and housing of their own) */
export const copyGlow = <T extends Glow>(g: T): T => JSON.parse(JSON.stringify(g)) as T;

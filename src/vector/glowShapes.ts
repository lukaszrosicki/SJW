// How the placed lights are drawn (glow.ts): beams, rows of lamps along a line or a curve, floodlights of rows × columns,
// and the housing of a floodlight. All shapes of a light are blended with "screen". Pure and deterministic.
import { withAlpha } from './light/colour';
import { Painter, Path, type Pt } from './path';
import { MAX_LAMPS, type BeamForm, type Glow, type Housing, type LampsGlow, type MatrixGlow, type XY } from './glow';
import type { Box, Paint, Shape } from './types';

const r3 = (v: number): number => Math.round(v * 1000) / 1000;
const DEG = Math.PI / 180;
/** without the last bits of floating point: a lamp half way between 20 and 40 stands at 30 */
const tidy = (v: number): number => Math.round(v * 1e6) / 1e6;

// ---------------------------------------------------------------- the line of a row

/** pieces of a curve between two of its points */
const CURVE_STEPS = 24;

/** the line the lamps stand on, as a polyline: the points themselves or a smooth curve (Catmull-Rom) through them */
export function rowLine(points: readonly XY[], curve: LampsGlow['curve']): Pt[] {
  if (curve !== 'smooth' || points.length < 3) return points.map((p) => [p[0], p[1]] as Pt);
  const out: Pt[] = [[points[0]![0], points[0]![1]]];
  for (let i = 0; i + 1 < points.length; i++) {
    const p1 = points[i]!;
    const p2 = points[i + 1]!;
    const p0 = points[i - 1] ?? p1;
    const p3 = points[i + 2] ?? p2;
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6] as const;
    const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6] as const;
    for (let k = 1; k <= CURVE_STEPS; k++) {
      const t = k / CURVE_STEPS;
      const u = 1 - t;
      const mix = (a: number, b: number, c: number, d: number): number => u * u * u * a + 3 * u * u * t * b + 3 * u * t * t * c + t * t * t * d;
      out.push(k === CURVE_STEPS ? [p2[0], p2[1]] : [mix(p1[0], c1[0], c2[0], p2[0]), mix(p1[1], c1[1], c2[1], p2[1])]);
    }
  }
  return out;
}

const lengths = (line: readonly Pt[]): number[] => {
  const out = [0];
  for (let i = 1; i < line.length; i++) out.push(out[i - 1]! + Math.hypot(line[i]![0] - line[i - 1]![0], line[i]![1] - line[i - 1]![1]));
  return out;
};

export const rowLength = (l: LampsGlow): number => lengths(rowLine(l.points, l.curve)).pop()!;

/** a lamp: where it stands and the direction of the line there, degrees */
export interface LampPlace {
  x: number;
  y: number;
  angle: number;
}

/** the lamps at equal distances along the line: `count` of them from end to end, or one every `gap` px from the start */
export function lampPlaces(l: LampsGlow): LampPlace[] {
  const line = rowLine(l.points, l.curve);
  const along = lengths(line);
  const total = along[along.length - 1]!;
  const count = l.gap ? Math.min(MAX_LAMPS, Math.floor(total / l.gap + 1e-6) + 1) : l.count;
  let seg = 0;
  return Array.from({ length: count }, (_, i): LampPlace => {
    const s = l.gap ? i * l.gap : count === 1 ? 0 : i === count - 1 ? total : (total * i) / (count - 1);
    while (seg < line.length - 2 && along[seg + 1]! < s) seg++;
    const a = line[seg]!;
    const b = line[seg + 1] ?? a;
    const len = (along[seg + 1] ?? along[seg]!) - along[seg]!;
    const t = len > 0 ? Math.max(0, Math.min(1, (s - along[seg]!) / len)) : 0;
    const angle = len > 0 ? Math.atan2(b[1] - a[1], b[0] - a[0]) / DEG : 0;
    return { x: tidy(a[0] * (1 - t) + b[0] * t), y: tidy(a[1] * (1 - t) + b[1] * t), angle };
  });
}

export const lampSpots = (l: LampsGlow): Pt[] => lampPlaces(l).map((p) => [p.x, p.y] as Pt);

/** the lamps of a floodlight, row by row */
export function matrixPlaces(m: MatrixGlow): LampPlace[] {
  const cos = Math.cos(m.angle * DEG);
  const sin = Math.sin(m.angle * DEG);
  return Array.from({ length: m.rows * m.cols }, (_, i): LampPlace => {
    const u = ((i % m.cols) - (m.cols - 1) / 2) * m.gapX;
    const v = (Math.floor(i / m.cols) - (m.rows - 1) / 2) * m.gapY;
    return { x: m.x + u * cos - v * sin, y: m.y + u * sin + v * cos, angle: m.angle };
  });
}

/** how far the lamps of a floodlight reach from its centre */
export const matrixReach = (m: MatrixGlow): number => Math.hypot(((m.cols - 1) / 2) * m.gapX, ((m.rows - 1) / 2) * m.gapY) + (m.long ? m.long.length / 2 : m.size);

// ---------------------------------------------------------------- drawing

const radial = (x: number, y: number, r: number, color: string, a: number): Paint => ({
  kind: 'radial', x: r3(x), y: r3(y), r: r3(r),
  stops: [[0, withAlpha(color, r3(a))], [0.32, withAlpha(color, r3(a * 0.45))], [1, withAlpha(color, 0.0001)]],
});

/** how many nested cones make a soft edge */
const SOFT_STEPS = 6;

/** the trapezoid of a beam from (x, y) to (tx, ty) */
function trapezoid(g: Painter, x: number, y: number, tx: number, ty: number, form: BeamForm, color: string, strength: number): void {
  const len = Math.hypot(tx - x, ty - y);
  if (len < 1) return;
  const nx = -(ty - y) / len;
  const ny = (tx - x) / len;
  const steps = form.softness > 0 ? SOFT_STEPS : 1;
  const total = Math.min(0.98, strength * 0.65);
  // equal parts: laid over each other they add up to `total` in the middle
  const part = 1 - (1 - total) ** (1 / steps);
  const mid = part * (1 - form.falloff);
  const end = part * Math.max(0, 1 - 2 * form.falloff);
  const fade = (a: number): string => withAlpha(color, a > 0 ? r3(a) : 0.0001);
  for (let i = 0; i < steps; i++) {
    const wide = 1 - (i / steps) * form.softness * 0.9;
    const a = (form.w0 / 2) * wide;
    const b = (form.w1 / 2) * wide;
    const pts: Pt[] = [[x + nx * a, y + ny * a], [tx + nx * b, ty + ny * b], [tx - nx * b, ty - ny * b], [x - nx * a, y - ny * a]];
    g.poly(pts, { kind: 'linear', x0: r3(x), y0: r3(y), x1: r3(tx), y1: r3(ty), stops: [[0, fade(part)], [0.55, fade(mid)], [1, fade(end)]] });
  }
}

const core = (g: Painter, x: number, y: number, r: number, color: string, strength: number): void =>
  g.fill(new Path().circle(x, y, r), withAlpha(color, r3(Math.max(0.2, strength))));

/** the shine of a round lamp */
const shine = (g: Painter, x: number, y: number, r: number, color: string, strength: number): void =>
  g.fill(new Path().circle(x, y, r), radial(x, y, r, color, strength));

/** the rings of the shine of an elongated lamp, from the outside in: [how far from the axis (0..1), brightness there] */
const RINGS: readonly [number, number][] = [[1, 0.04], [0.72, 0.11], [0.5, 0.24], [0.32, 0.42], [0.18, 0.62]];

/** a stroke whose bounds are only as wide as it really is (the tiles and the memory follow the bounds) */
function capsule(g: Painter, x: number, y: number, ux: number, uy: number, half: number, width: number, paint: string): void {
  const h = Math.max(0.01, half);
  g.stroke(new Path().move(x - ux * h, y - uy * h).line(x + ux * h, y + uy * h), paint, width, { cap: 'round' });
  const s = g.shapes[g.shapes.length - 1]!;
  const pad = width / 2 + 1;
  const box: Box = [x - Math.abs(ux) * h - pad, y - Math.abs(uy) * h - pad, x + Math.abs(ux) * h + pad, y + Math.abs(uy) * h + pad];
  s.box = box;
}

/** an elongated lamp: a bright rod with a shine around it that reaches `reach` px from its axis */
function longLamp(g: Painter, x: number, y: number, angle: number, length: number, thickness: number, reach: number, color: string, strength: number): void {
  const ux = Math.cos(angle * DEG);
  const uy = Math.sin(angle * DEG);
  const half = (length - thickness) / 2;
  let was = 0;
  for (const [far, bright] of RINGS) {
    const width = 2 * reach * far;
    if (width <= thickness) continue;
    // each ring adds what is missing to the brightness it stands for ("screen" adds up like this)
    const now = bright * strength;
    capsule(g, x, y, ux, uy, half, width, withAlpha(color, r3(Math.max(0.001, 1 - (1 - now) / (1 - was)))));
    was = now;
  }
  capsule(g, x, y, ux, uy, half, thickness, withAlpha(color, r3(Math.max(0.2, strength))));
}

function row(g: Painter, l: LampsGlow): void {
  for (const p of lampPlaces(l)) {
    if (l.long) longLamp(g, p.x, p.y, l.long.angle ?? p.angle, l.long.length, l.long.thickness, l.radius, l.color, l.strength);
    else {
      shine(g, p.x, p.y, l.radius, l.color, l.strength);
      core(g, p.x, p.y, l.size ?? Math.max(0.6, l.radius * 0.17), l.color, l.strength);
    }
  }
}

function matrix(g: Painter, m: MatrixGlow): void {
  if (m.beam) trapezoid(g, m.x, m.y, m.beam.tx, m.beam.ty, m.beam, m.color, m.beam.strength);
  if (m.radius > 0) shine(g, m.x, m.y, matrixReach(m) + m.radius, m.color, m.strength * 0.65);
  for (const p of matrixPlaces(m)) {
    if (m.long) longLamp(g, p.x, p.y, m.angle + (m.long.angle ?? 0), m.long.length, m.long.thickness, m.long.thickness * 1.6, m.color, m.strength);
    else {
      shine(g, p.x, p.y, m.size * 2.4, m.color, m.strength * 0.8);
      core(g, p.x, p.y, m.size, m.color, m.strength);
    }
  }
}

function draw(g: Painter, item: Glow): void {
  if (item.kind === 'lamps') return row(g, item);
  if (item.kind === 'matrix') return matrix(g, item);
  const len = Math.hypot(item.tx - item.x, item.ty - item.y);
  if (len < 1) return;
  trapezoid(g, item.x, item.y, item.tx, item.ty, item, item.color, item.strength);
  // the glare at the source
  shine(g, item.x, item.y, 5 + len * 0.025, item.color, item.strength);
  core(g, item.x, item.y, 1.3, item.color, item.strength);
}

export function glowShapes(list: readonly Glow[]): Shape[] {
  const g = new Painter();
  for (const item of list) g.as(item.kind, () => draw(g, item));
  return g.shapes.map((s) => ({ ...s, blend: 'screen' as const }));
}

/** the picture of the housing, centred on the floodlight and turned with it */
export function housingShape(m: MatrixGlow, h: Housing): Shape {
  const cos = Math.cos(m.angle * DEG);
  const sin = Math.sin(m.angle * DEG);
  const cx = m.x + h.dx * cos - h.dy * sin;
  const cy = m.y + h.dx * sin + h.dy * cos;
  const rx = (Math.abs(cos) * h.w + Math.abs(sin) * h.h) / 2;
  const ry = (Math.abs(sin) * h.w + Math.abs(cos) * h.h) / 2;
  const box: Box = [cx - rx, cy - ry, cx + rx, cy + ry];
  const rect: Box = [cx - h.w / 2, cy - h.h / 2, cx + h.w / 2, cy + h.h / 2];
  return {
    d: [0, box[0], box[1], 1, box[2], box[1], 1, box[2], box[3], 1, box[0], box[3], 3],
    image: h.file, box, role: 'housing',
    ...(m.angle ? { turn: { rect, angle: m.angle } } : {}),
  };
}

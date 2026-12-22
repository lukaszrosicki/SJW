// Everything that stands behind the landing hill: grandstands, the judges' tower, floodlights with their beams, the screen,
// flags, the boards along the run-out. It all stands on the profile line, so the jumper always passes in front. Pure.
import { clamp, sample } from '../curve';
import { Path, type Pt } from '../path';
import { flag, snowflake, standFlags } from './flags';
import { bar, blocks, type HillKit } from './kit';
import { alpha, mix } from './tint';
import type { FanRow } from './fans';

/** the column where the landing hill falls no steeper than `deg` for good */
export function flatFrom(k: HillKit, deg: number): number {
  const { geo } = k;
  const lim = Math.tan((deg * Math.PI) / 180);
  let x = geo.end - 8;
  while (x > geo.edge + 20 && (geo.landing(x + 4) - geo.landing(x - 4)) / 8 < lim) x -= 4;
  return x;
}

export interface StandPlan {
  x0: number;
  x1: number;
  rows: number;
  /** one step: height, and how far the row behind is moved aside (the block leans away) */
  rise: number;
  skew: number;
}

/** the blocks of the grandstand along the flat part */
export function standPlan(k: HillKit): StandPlan[] {
  const { geo } = k;
  const from = flatFrom(k, 17);
  const to = geo.end - 130;
  const out: StandPlan[] = [];
  const room = to - from;
  if (room < 60) return out;
  const n = Math.max(1, Math.round(room / 104));
  const w = room / n;
  // a hill for the juniors has a low stand, a large one the full height
  const rows = clamp(Math.round(2 + geo.kr / 15), 4, 8);
  for (let i = 0; i < n; i++) out.push({ x0: from + i * w, x1: from + (i + 1) * w - 9, rows, rise: 5, skew: 1.5 });
  return out;
}

const STAND_FOOT = 9;

export function stands(k: HillKit): FanRow[] {
  const { g, pal, geo } = k;
  const out: FanRow[] = [];
  const guests = standFlags(k.build.country ?? 'PL');
  standPlan(k).forEach((s, block) => {
    const y0 = Math.min(geo.landing(s.x0), geo.landing(s.x1)) - STAND_FOOT;
    const deep = s.rows * s.rise;
    const lean = s.rows * s.skew;
    // the back wall and the side with its struts
    g.poly([[s.x0 + lean - 1.5, y0 - deep - 7], [s.x1 - lean + 1.5, y0 - deep - 7], [s.x1 + 2, y0 + 1], [s.x0 - 2, y0 + 1]], pal.concrete[0]!);
    const base = (x: number): number => geo.landing(x) + 2;
    g.poly([[s.x0 - 2, y0], [s.x1 + 2, y0], ...sample(base, s.x0 - 2, s.x1 + 2, 6).reverse()], pal.concrete[1]!);
    g.rect(s.x0 - 2.5, y0 - 1, s.x1 - s.x0 + 5, 2.6, pal.concrete[3]!);
    g.rect(s.x0 - 2.5, y0 - 1, s.x1 - s.x0 + 5, 0.8, pal.concrete[4]!);
    // the steps
    for (let i = s.rows - 1; i >= 0; i--) {
      const y = y0 - i * s.rise;
      const a = s.x0 + i * s.skew;
      const b = s.x1 - i * s.skew;
      g.poly([[a, y], [b, y], [b - s.skew, y - s.rise], [a + s.skew, y - s.rise]], i % 2 ? pal.steel[2]! : mix(pal.steel[2]!, pal.steel[1]!, 0.4));
      g.rect(a, y - 0.7, b - a, 0.7, pal.steel[3]!);
      const mid = (a + b) / 2;
      const rowOf = (from: number, to: number, part: number): void => void out.push({ block: block * 2 + part, row: s.rows - 1 - i, rows: s.rows, x0: from, y0: y - 0.4, x1: to, y1: y - 0.4 });
      rowOf(a + 1.2, mid - 2.6, 0);
      rowOf(mid + 2.6, b - 1.2, 1);
    }
    // the stairs in the middle
    const mid = (s.x0 + s.x1) / 2;
    g.rect(mid - 2.2, y0 - deep, 4.4, deep, pal.concrete[2]!);
    for (let y = y0 - deep; y < y0; y += 1.7) g.rect(mid - 2.2, y, 4.4, 0.6, pal.concrete[4]!);
    // the top: a wall, a rail, flags
    const top = y0 - deep - 7;
    g.rect(s.x0 + lean - 2.5, top, s.x1 - s.x0 - 2 * lean + 5, 1.6, pal.steel[3]!);
    g.rect(s.x0 + lean - 2.5, top, s.x1 - s.x0 - 2 * lean + 5, 0.5, pal.steel[4]!);
    const wide = s.x1 - s.x0 - 2 * lean;
    const n = Math.max(2, Math.round(wide / 26));
    for (let i = 0; i < n; i++) flag(k, guests[(block * n + i) % guests.length]!, s.x0 + lean + 2 + (i * (wide - 12)) / Math.max(1, n - 1), top, 15, 10.5);
  });
  return out;
}

/** the upper edge of the stands over a stretch of the hill (world px); Infinity = nothing stands there */
export function standTop(k: HillKit, x0: number, x1: number): number {
  let top = Infinity;
  for (const s of standPlan(k)) {
    if (s.x1 < x0 || s.x0 > x1) continue;
    top = Math.min(top, Math.min(k.geo.landing(s.x0), k.geo.landing(s.x1)) - STAND_FOOT - s.rows * s.rise - 7);
  }
  return top;
}

/** what lies over the feet of the first row: the parapet of the stands */
export function standFronts(k: HillKit): void {
  const { g, pal, geo } = k;
  for (const s of standPlan(k)) {
    const y0 = Math.min(geo.landing(s.x0), geo.landing(s.x1)) - STAND_FOOT;
    g.rect(s.x0 - 2.5, y0 - 1.6, s.x1 - s.x0 + 5, 3.2, pal.concrete[3]!);
    g.rect(s.x0 - 2.5, y0 - 1.6, s.x1 - s.x0 + 5, 0.9, pal.concrete[4]!);
  }
}

/** what fits on a board: without the size in brackets, and only the first part of a long double name */
export const boardName = (name: string): string => {
  const whole = name.replace(/\s*\(.*/, '').toUpperCase();
  // (a short first word says nothing: BAD MITTERNDORF is MITTERNDORF)
  return (whole.length > 14 ? whole.split(/[-\u2013 ]/).find((w) => w.length > 3)! : whole).slice(0, 14);
};

/** the boards along the run-out: red, white, blue, light blue, with the hill's name */
export function boards(k: HillKit, name: string): void {
  const { g, pal, geo } = k;
  const from = flatFrom(k, 13);
  const to = geo.end;
  const y = geo.landing;
  const H = 8.6;
  const wide = 46;
  const label = boardName(name);
  for (let a = from, i = 0; a < to - 2; a += wide, i++) {
    const b = Math.min(to, a + wide - 0.7);
    const face = pal.boards[i % pal.boards.length]!;
    const line = (d: number): Pt[] => sample((x) => y(x) - d, a, b, 6);
    g.poly([...line(H), ...line(0).reverse()], face);
    g.poly([...line(1.6), ...line(0).reverse()], alpha(pal.ink, 0.16));
    g.poly([...line(H), ...line(H - 0.8).reverse()], alpha(pal.white, 0.5));
    if (b - a < wide * 0.8) continue;
    const mid = (a + b) / 2;
    const ink = face === pal.white ? pal.blue : pal.white;
    if (i % 2 === 0 && label) {
      const size = Math.min(6.4, (wide * 1.35) / label.length);
      g.text(label, mid, y(mid) - H * 0.47, size, ink, Math.atan((y(mid + 8) - y(mid - 8)) / 16));
    } else {
      // three snowflakes, well inside the board
      const flakes = new Path();
      for (const [dx, r] of [[-13, 2.3], [0, 3], [13, 2.3]] as const) flakes.d.push(...snowflake(mid + dx, y(mid + dx) - H * 0.52, r).d);
      g.stroke(flakes, ink, 0.55, { cap: 'round', join: 'round' });
    }
  }
}

/** a jumper in the V-style as a plain mark, w px wide */
export function jumperMark(k: HillKit, x: number, y: number, w: number, ink: string): void {
  const u = w / 20;
  const p = (dx: number, dy: number): Pt => [x + dx * u, y + dy * u];
  k.g.poly([p(-10, 5.4), p(9.5, -2.6), p(10.4, -3.8), p(9.6, -3.9), p(-10, 4.4)], ink);
  k.g.poly([p(-6, 2.4), p(-4.6, 0.4), p(1.6, -2), p(6, -5.4), p(7.6, -5.2), p(7.8, -3.8), p(3, -0.4), p(-3.4, 2.4), p(-5, 3)], ink);
  k.g.fill(new Path().circle(p(8.6, -5.8)[0], p(8.6, -5.8)[1], 1.5 * u), ink);
}

/** the judges' tower: five cabins, one step higher each, beside the K point */
export function judges(k: HillKit): void {
  const { g, pal, geo } = k;
  const kx = geo.edge + (flatFrom(k, 17) - geo.edge) * 0.8;
  const x0 = kx - 40;
  const cab = 13;
  const w = cab * 5;
  const ground = geo.landing(x0 + w) + 4;
  const y0 = geo.landing(x0) - 34;
  // the wall under the cabins follows their steps
  const wall: Pt[] = [[x0 + 2, ground], [x0 + 2, y0 + 12]];
  for (let i = 0; i < 5; i++) wall.push([x0 + i * cab + (i ? 0 : 2), y0 + 15 + i * 3.2], [x0 + (i + 1) * cab - (i === 4 ? 2 : 0), y0 + 15 + i * 3.2]);
  wall.push([x0 + w - 2, ground]);
  blocks(k, new Path().poly(wall), [x0 + 2, y0 + 8, x0 + w - 2, ground], 4, [pal.concrete[1]!, pal.concrete[2]!, pal.concrete[3]!]);
  g.rect(x0 + w - 13, y0 + 28, 11, ground - y0 - 28, alpha(pal.concrete[0]!, 0.35));
  for (let i = 0; i < 5; i++) {
    const x = x0 + i * cab;
    const y = y0 + i * 3.2;
    g.rect(x, y, cab, 17, pal.wood[2]!);
    g.rect(x + cab - 1.2, y, 1.2, 17, pal.wood[0]!);
    g.rect(x, y + 11.5, cab, 5.5, pal.wood[1]!);
    if (k.lit) g.as('glow', () => g.rect(x + 1.2, y + 2, cab - 3, 9, pal.window));
    else {
      g.rect(x + 1.2, y + 2, cab - 3, 9, pal.glass[1]);
      g.poly([[x + 1.2, y + 2], [x + cab - 4, y + 2], [x + 2.4, y + 11], [x + 1.2, y + 11]], pal.glass[2]);
      g.poly([[x + 4, y + 2], [x + 6, y + 2], [x + 1.6, y + 9], [x + 1.2, y + 6.5]], pal.glass[3]);
    }
    // the judge
    g.fill(new Path().circle(x + cab / 2, y + 7.2, 1.7), k.lit ? pal.ink : '#e0a880');
    g.poly([[x + cab / 2 - 3, y + 11], [x + cab / 2 - 2.2, y + 8.8], [x + cab / 2 + 2.2, y + 8.8], [x + cab / 2 + 3, y + 11]], pal.ink);
    g.rect(x - 1, y - 2, cab + 2, 2.4, pal.roof[1]!);
    if (k.season === 'winter') g.fill(new Path().move(x - 1.4, y - 1.4).cubic(x - 1, y - 4.6, x + cab + 1, y - 4.6, x + cab + 1.4, y - 1.4).close(), pal.piste[2]);
  }
  flag(k, k.build.country ?? 'PL', x0 + 4, y0 - 2, 16, 10);
}

export interface Lamp {
  x: number;
  y: number;
  /** where its beam falls */
  to: Pt;
}

/** where the masts stand: a few along the landing hill and the run-out */
export function lampPlan(k: HillKit): Lamp[] {
  const { geo } = k;
  const from = geo.edge + 56;
  const to = geo.end - 26;
  const n = clamp(Math.round((to - from) / 230) + 1, 3, 7);
  // between the blocks of the stands, not in front of them
  const gaps = standPlan(k).flatMap((s, i) => (i ? [s.x0 - 4.5] : [s.x0 - 9])).concat(standPlan(k).slice(-1).map((s) => s.x1 + 7));
  return Array.from({ length: n }, (_, i) => {
    const want = from + ((to - from) * i) / (n - 1);
    const inside = gaps.length && want > gaps[0]! - 30 && want < gaps[gaps.length - 1]! + 20;
    const x = inside ? gaps.reduce((a, b) => (Math.abs(b - want) < Math.abs(a - want) ? b : a)) : want;
    // the last one stands past the screen and lights the end of the run-out
    if (i === n - 1) return { x, y: geo.landing(x) - 92, to: [x + 6, geo.landing(x) + 5] as Pt };
    return { x, y: geo.landing(x) - 92, to: [x - 52, geo.landing(Math.max(geo.edge + 4, x - 52)) + 5] as Pt };
  });
}

export function masts(k: HillKit): void {
  const { g, pal, geo } = k;
  for (const l of lampPlan(k)) {
    const foot = geo.landing(l.x) + 3;
    g.poly([[l.x - 0.9, l.y + 8], [l.x + 0.9, l.y + 8], [l.x + 2.1, foot], [l.x - 2.1, foot]], pal.steel[2]!);
    g.poly([[l.x - 0.9, l.y + 8], [l.x - 0.2, l.y + 8], [l.x - 0.9, foot], [l.x - 2.1, foot]], pal.steel[4]!);
    bar(g, [l.x - 9, l.y + 11], [l.x, l.y + 17], 0.8, pal.steel[2]!);
    bar(g, [l.x + 9, l.y + 11], [l.x, l.y + 17], 0.8, pal.steel[2]!);
    // the head: 4 × 3 lamps in a frame
    const w = 24;
    const h = 17;
    g.rect(l.x - w / 2, l.y - h / 2, w, h, pal.steel[1]!);
    g.rect(l.x - w / 2, l.y - h / 2, w, 0.9, pal.steel[3]!);
    g.as('glow', () => {
      for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) {
        const cx = l.x - w / 2 + 3.3 + i * 5.8;
        const cy = l.y - h / 2 + 3.3 + j * 5.2;
        g.fill(new Path().circle(cx, cy, 2.25), k.lit ? pal.lamp[1] : pal.steel[4]!);
        g.fill(new Path().circle(cx, cy, 1.7), k.lit ? pal.lamp[0] : '#f4f8fd');
      }
    });
  }
}

/** the light of the masts at dusk and night: a halo at the head and a beam in two steps that ends on the snow */
export function beams(k: HillKit): void {
  if (!k.lit) return;
  const { g, pal } = k;
  const power = k.time === 'night' ? 1 : k.time === 'dusk' ? 0.72 : 0.5;
  const c = pal.lamp[1];
  g.as('glow', () => {
    for (const l of lampPlan(k)) {
      const dx = l.to[0] - l.x;
      const dy = l.to[1] - l.y;
      const len = Math.hypot(dx, dy);
      const nx = -dy / len;
      const ny = dx / len;
      for (const [near, far, a] of [[9, 62, 0.15], [6, 34, 0.17]] as const) {
        g.poly(
          [[l.x + nx * near, l.y + ny * near], [l.x - nx * near, l.y - ny * near], [l.to[0] - nx * far, l.to[1] - ny * far], [l.to[0] + nx * far, l.to[1] + ny * far]],
          { kind: 'linear', x0: l.x, y0: l.y, x1: l.to[0], y1: l.to[1], stops: [[0, alpha(c, a * 2.6 * power)], [0.3, alpha(c, a * 1.5 * power)], [0.75, alpha(c, a * 0.85 * power)], [1, alpha(c, a * 0.3 * power)]] },
        );
      }
      for (const [rad, a] of [[44, 0.34], [19, 0.6]] as const) g.fill(new Path().circle(l.x, l.y, rad), { kind: 'radial', x: l.x, y: l.y, r: rad, stops: [[0, alpha(pal.lamp[0], a * power)], [0.4, alpha(c, a * 0.4 * power)], [1, alpha(c, 0)]] });
    }
  });
}

/** the big screen at the end of the run-out */
export function screen(k: HillKit): void {
  const { g, pal, geo } = k;
  if (geo.kr < 55) return; // the smallest hills do without
  const w = 66;
  const h = 40;
  const x = geo.end - 118;
  const foot = geo.landing(x + w / 2) + 2;
  const y = foot - 66;
  for (const px of [x + 10, x + w - 14]) {
    g.rect(px, y + h, 4, foot - y - h, pal.steel[1]!);
    g.rect(px, y + h, 1.4, foot - y - h, pal.steel[3]!);
  }
  bar(g, [x + 12, y + h + 3], [x + w - 12, foot - 9], 1, pal.steel[2]!);
  bar(g, [x + w - 12, y + h + 3], [x + 12, foot - 9], 1, pal.steel[2]!);
  g.rect(x - 2.4, y - 2.4, w + 4.8, h + 4.8, pal.steel[0]!);
  g.rect(x - 2.4, y - 2.4, w + 4.8, 1, pal.steel[3]!);
  g.as('glow', () => {
    g.rect(x, y, w, h, { kind: 'linear', x0: x, y0: y, x1: x + w * 0.4, y1: y + h, stops: [[0, pal.sky[0]], [1, pal.sky[1]]] });
    const clip = new Path().rect(x, y, w, h);
    g.fill(new Path().poly([[x, y + h * 0.86], [x + w * 0.28, y + h * 0.5], [x + w * 0.46, y + h * 0.74], [x + w * 0.74, y + h * 0.4], [x + w, y + h * 0.7], [x + w, y + h], [x, y + h]]), alpha(pal.white, 0.3), clip);
    jumperMark(k, x + w * 0.52, y + h * 0.42, 40, pal.white);
    g.rect(x, y + h - 6, w, 6, pal.red);
    g.rect(x + 3, y + h - 4, 20, 2, pal.white);
  });
}

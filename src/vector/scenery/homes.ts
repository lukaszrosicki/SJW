// Houses other than the chalet of town.ts: painted timber houses, farms under huge roofs, Japanese houses, town fronts and
// blocks of a city. All stand on (x, y), light from the left. Pure.
import { Path, type Pt } from '../path';
import type { Kit } from './kit';
import { alpha, mix } from './tint';

export type HouseKind = 'timber' | 'plaster' | 'stone' | 'cabin' | 'framed' | 'farm' | 'minka';

/** a window: white frame, cross, light inside when the lamps are on */
export function window(k: Kit, x: number, y: number, w: number, h: number, frame: string): void {
  const { g, pal } = k;
  g.rect(x - w * 0.16, y - w * 0.16, w * 1.32, h + w * 0.32, frame);
  const glass = (): void => g.rect(x, y, w, h, k.lit ? pal.window : pal.glass[0]);
  if (k.lit) g.as('glow', glass);
  else {
    glass();
    g.poly([[x, y], [x + w * 0.8, y], [x, y + h * 0.8]], pal.glass[2]);
  }
  g.rect(x + w * 0.44, y, w * 0.12, h, frame);
  g.rect(x, y + h * 0.42, w, w * 0.12, frame);
}

function chimney(k: Kit, x: number, y: number, u: number): void {
  const { g, pal } = k;
  g.rect(x, y - 4.6 * u, 2.4 * u, 5 * u, pal.concrete[3]!);
  g.rect(x + 1.4 * u, y - 4.6 * u, u, 5 * u, pal.concrete[1]!);
  g.rect(x - 0.4 * u, y - 5.4 * u, 3.2 * u, 1.1 * u, k.season === 'winter' ? pal.piste[3] : pal.concrete[4]!);
}

/** a sloping roof seen from the side: eaves a–b, ridge c–d, thick snow in winter, rows of tiles in summer */
function longRoof(k: Kit, a: Pt, b: Pt, c: Pt, d: Pt, u: number): void {
  const { g, pal } = k;
  g.poly([a, b, c, d], pal.roof[1]!);
  const on = (p: Pt, q: Pt, t: number): Pt => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
  if (k.season === 'winter') {
    const hem = 0.14;
    g.poly([on(a, d, hem), on(b, c, hem), [c[0] - 0.2 * u, c[1] - 0.9 * u], [d[0] + 0.2 * u, d[1] - 0.9 * u]], pal.piste[2]);
    g.poly([on(a, d, 0.5), on(on(a, b, 0.62), on(d, c, 0.62), 0.44), on(d, c, 0.84), [d[0] + 0.2 * u, d[1] - 0.9 * u]], pal.piste[3]);
    g.line([on(a, d, hem), on(b, c, hem)], pal.piste[1], 0.7 * u);
  } else {
    const rows = new Path();
    for (let q = 1; q < 7; q++) rows.move(...on(a, d, q / 7)).line(...on(b, c, q / 7));
    g.stroke(rows, pal.roof[0]!, 0.32 * u);
    g.poly([on(a, d, 0.1), on(on(a, b, 0.5), on(d, c, 0.5), 0.1), on(d, c, 0.3), d], alpha(pal.roof[2]!, 0.5));
    g.line([d, c], pal.roof[2]!, 0.8 * u);
  }
}

/**
 * a painted house with its long side to the viewer and the gable on the left in the light: vertical boards, white corners;
 * `framed` = plaster between dark timbers
 */
export function cabin(k: Kit, x: number, y: number, w: number, tone: readonly [string, string, string], framed: boolean): void {
  const { g, pal, r } = k;
  const u = w / 28;
  const winter = k.season === 'winter';
  const x0 = x - w / 2;
  const xf = x0 + w * 0.36;
  const x1 = x0 + w;
  const h = w * (framed ? 0.4 : r.range(0.3, 0.36));
  const eave = y - h;
  const ridge = eave - w * (framed ? 0.36 : 0.27);
  const gm = (x0 + xf) / 2;
  // gable in the light, long side a step darker
  g.poly([[x0, y], [x0, eave], [gm, ridge + 0.6 * u], [xf, eave], [xf, y]], tone[2]);
  g.rect(xf, eave, x1 - xf, h, tone[1]);
  g.rect(xf, eave, x1 - xf, 2.2 * u, alpha(pal.ink, 0.26));
  if (framed) {
    const beams = new Path();
    const post = (px: number): void => void beams.move(px, eave).line(px, y - 1.8 * u);
    for (const q of [0, 0.25, 0.5, 0.75, 1]) post(xf + (x1 - xf) * q);
    post(x0 + 0.3 * u);
    const mid = y - h * 0.48;
    beams.move(x0, mid).line(x1, mid).move(x0, eave).line(xf, eave).move(gm, ridge).line(gm, eave);
    for (const q of [0, 0.75]) beams.move(xf + (x1 - xf) * q, mid).line(xf + (x1 - xf) * (q + 0.25), eave).move(xf + (x1 - xf) * q, y - 2 * u).line(xf + (x1 - xf) * (q + 0.25), mid);
    beams.move(gm - 2.6 * u, eave).line(gm, eave - 4 * u).line(gm + 2.6 * u, eave);
    g.stroke(beams, pal.wood[1]!, 0.62 * u);
  } else {
    const boards = new Path();
    for (let bx = x0 + 1.4 * u; bx < x1; bx += 1.4 * u) {
      const top = bx < xf ? eave - (1 - Math.abs(bx - gm) / (gm - x0)) * (eave - ridge) + 0.8 * u : eave;
      boards.move(bx, top).line(bx, y);
    }
    g.stroke(boards, alpha(tone[0], 0.55), 0.22 * u);
    for (const q of [x0, xf - 0.4 * u, x1 - 0.8 * u]) g.rect(q, eave, 0.8 * u, h, pal.white);
  }
  g.rect(x0 - 0.3 * u, y - 1.6 * u, w + 0.6 * u, 2 * u, pal.concrete[2]!);
  g.rect(x0 - 0.3 * u, y - 1.6 * u, xf - x0 + 0.3 * u, 2 * u, pal.concrete[3]!);
  // windows and the door
  const floors = framed ? [y - h * 0.4, y - h * 0.9] : [y - h * 0.72];
  const s = 2 * u;
  floors.forEach((wy, f) => {
    for (const q of [0.14, 0.46, 0.8]) if (!(f === 0 && q === 0.46)) window(k, xf + (x1 - xf) * q - s / 2, wy, s, s * 1.3, pal.white);
    for (const dx of [-2.4, 0.8]) window(k, gm + dx * u, wy, s * 0.8, s * 1.3, pal.white);
  });
  window(k, gm - 0.8 * u, eave - (eave - ridge) * 0.42, 1.6 * u, 2 * u, pal.white);
  const door = xf + (x1 - xf) * 0.46;
  g.rect(door - 1.6 * u, y - 5.6 * u, 3.2 * u, 4.2 * u, pal.white);
  g.rect(door - 1.1 * u, y - 5.1 * u, 2.2 * u, 3.7 * u, tone[0]);
  // the roof: the long slope and the verge of the gable
  const over = 1.8 * u;
  longRoof(k, [xf - 0.6 * u, eave + over * 0.55], [x1 + over, eave + over * 0.55], [x1 + over * 0.4 - (gm - x0) * 0.5, ridge], [gm, ridge], u);
  const verge: Pt[] = [[x0 - over, eave + over * 0.7], [gm, ridge - 0.2 * u], [xf + 0.2 * u, eave + over * 0.4]];
  g.line(verge, framed ? pal.wood[1]! : pal.white, 1.1 * u, { join: 'miter' });
  g.line(verge.map(([a, b]) => [a, b - 1.05 * u] as const), winter ? pal.piste[3] : pal.roof[2]!, (winter ? 1.3 : 0.7) * u, { join: 'round', cap: 'round' });
  chimney(k, xf + (x1 - xf) * 0.4, ridge + 0.8 * u, u);
}

/** a farm of the Black Forest: stone below, timber above, all under one huge hipped roof that comes down to the windows */
export function farm(k: Kit, x: number, y: number, w: number): void {
  const { g, pal } = k;
  const u = w / 34;
  const winter = k.season === 'winter';
  const x0 = x - w / 2 + 2 * u;
  const x1 = x + w / 2 - 2 * u;
  const h = 10 * u;
  const eave = y - h;
  const ridge = eave - 13 * u;
  g.rect(x0, y - 4.6 * u, x1 - x0, 4.6 * u, pal.wall[1]!);
  g.rect(x0, y - 4.6 * u, 9 * u, 4.6 * u, pal.wall[2]!);
  g.rect(x0, eave, x1 - x0, h - 4.6 * u, pal.wood[1]!);
  g.rect(x0, eave, 9 * u, h - 4.6 * u, pal.wood[2]!);
  for (let i = 0; i < 6; i++) window(k, x0 + 1.6 * u + i * 4.7 * u, eave + 2.3 * u, 2.1 * u, 2.2 * u, pal.white);
  for (const q of [1.8, 6, 15.4, 20, 24.6]) window(k, x0 + q * u, y - 3.7 * u, 1.9 * u, 2 * u, pal.white);
  g.rect(x0 + 10.4 * u, y - 4 * u, 3 * u, 4 * u, pal.wood[0]!);
  // the balcony with boxes of flowers
  g.rect(x0 - u, y - 5.8 * u, x1 - x0 + 2 * u, 1.5 * u, pal.wood[3]!);
  g.rect(x0 - u, y - 6.1 * u, x1 - x0 + 2 * u, 0.6 * u, winter ? pal.piste[3] : pal.red);
  // the roof
  const a: Pt = [x0 - 3.4 * u, eave + 2.2 * u];
  const b: Pt = [x1 + 3.4 * u, eave + 2.2 * u];
  g.poly([a, b, [b[0], b[1] + 0.9 * u], [a[0], a[1] + 0.9 * u]], pal.wood[0]!);
  longRoof(k, a, b, [x1 - 6 * u, ridge], [x0 + 7 * u, ridge], u);
  // the hip on the left: in the light, with a small window under its peak
  g.poly([a, [x0 + 7 * u, ridge], [x0 + 6.4 * u, eave + 2.2 * u]], winter ? pal.piste[3] : pal.roof[2]!);
  g.line([[x0 + 7 * u, ridge], [x0 + 6.4 * u, eave + 2.2 * u]], winter ? pal.piste[1] : pal.roof[0]!, 0.4 * u);
  for (const q of [13, 20]) {
    g.poly([[x0 + (q - 2) * u, eave - 3.2 * u], [x0 + q * u, eave - 6 * u], [x0 + (q + 2) * u, eave - 3.2 * u]], pal.wood[1]!);
    window(k, x0 + (q - 0.6) * u, eave - 4.6 * u, 1.2 * u, 1.3 * u, pal.white);
    g.line([[x0 + (q - 2.6) * u, eave - 3 * u], [x0 + q * u, eave - 6.4 * u], [x0 + (q + 2.6) * u, eave - 3 * u]], winter ? pal.piste[3] : pal.roof[2]!, 0.9 * u, { join: 'round', cap: 'round' });
  }
  chimney(k, x0 + 22 * u, ridge + 0.6 * u, u);
}

/** a roof with upturned eaves: middle, row of the eaves, half width there, height, half width of the ridge */
export function curvedRoof(k: Kit, x: number, y: number, half: number, h: number, ridge: number): void {
  const { g, pal } = k;
  const u = h / 9;
  const side = (s: number, to = 0): Path => new Path().move(x + s * ridge, y - h + to).cubic(x + s * (ridge + (half - ridge) * 0.18), y - h * 0.42 + to, x + s * half * 0.72, y - h * 0.08 + to, x + s * half, y - 1.6 * u + to);
  const body = (lift: number): Path => {
    const p = side(-1, lift);
    p.line(x - half * 0.8, y + 1.3 * u).line(x + half * 0.8, y + 1.3 * u).line(x + half, y - 1.6 * u + lift);
    p.cubic(x + half * 0.72, y - h * 0.08 + lift, x + ridge + (half - ridge) * 0.18, y - h * 0.42 + lift, x + ridge, y - h + lift);
    return p.close();
  };
  g.fill(body(0), pal.roof[1]!);
  const ribs = new Path();
  for (let i = -5; i <= 5; i++) ribs.move(x + (ridge * i) / 5.4, y - h).line(x + (half * 0.86 * i) / 5.4, y);
  g.stroke(ribs, pal.roof[0]!, 0.42 * u, {}, body(0));
  if (k.season === 'winter') {
    const snow = new Path().move(x - ridge - u, y - h - 0.4 * u).cubic(x - ridge - (half - ridge) * 0.2, y - h * 0.5, x - half * 0.72, y - h * 0.24, x - half * 0.92, y - 2.2 * u);
    snow.line(x - half * 0.5, y - 2.8 * u).line(x - half * 0.1, y - 2 * u).line(x + half * 0.36, y - 3.2 * u).line(x + half * 0.62, y - 2.6 * u);
    snow.cubic(x + half * 0.5, y - h * 0.36, x + ridge + (half - ridge) * 0.16, y - h * 0.6, x + ridge, y - h - 0.4 * u).close();
    g.fill(snow, pal.piste[2]);
    g.poly([[x - ridge, y - h], [x + ridge * 0.4, y - h], [x + half * 0.1, y - h * 0.44], [x - half * 0.66, y - 2.8 * u]], pal.piste[3], snow);
  }
  // the edge of the eaves and the ridge beam
  g.poly([[x - half, y - 1.6 * u], [x - half * 0.8, y], [x + half * 0.8, y], [x + half, y - 1.6 * u], [x + half * 0.8, y + 1.3 * u], [x - half * 0.8, y + 1.3 * u]], pal.roof[0]!);
  g.rect(x - half * 0.8, y + 1 * u, half * 1.6, 0.7 * u, pal.wood[3]!);
  g.rect(x - ridge - u, y - h - 1.3 * u, 2 * ridge + 2 * u, 1.6 * u, k.season === 'winter' ? pal.piste[3] : pal.roof[2]!);
}

/** a Japanese house: low, dark timber, paper windows, a deep curved roof */
export function minka(k: Kit, x: number, y: number, w: number): void {
  const { g, pal } = k;
  const u = w / 28;
  const x0 = x - w * 0.42;
  const wide = w * 0.84;
  const h = 7.6 * u;
  g.rect(x0 - u, y - 1.4 * u, wide + 2 * u, 1.8 * u, pal.concrete[3]!);
  g.rect(x0, y - h, wide, h - 1.4 * u, pal.wood[1]!);
  const n = 5;
  const step = (wide - u) / n;
  for (let i = 0; i < n; i++) {
    const a = x0 + u + i * step;
    const paper = (): void => g.rect(a, y - h + 1.6 * u, step - u, h - 4 * u, k.lit ? pal.window : i % 2 ? pal.wall[1]! : pal.wall[2]!);
    if (k.lit) g.as('glow', paper);
    else paper();
    g.rect(a + (step - u) / 2 - 0.12 * u, y - h + 1.6 * u, 0.24 * u, h - 4 * u, pal.wood[2]!);
    g.rect(a, y - h + 3 * u, step - u, 0.24 * u, pal.wood[2]!);
  }
  curvedRoof(k, x, y - h + 0.6 * u, w * 0.56, 8.4 * u, w * 0.24);
}

/** a closed row of town fronts from x0 to x1: coloured plaster, three floors, steep roofs */
export function fronts(k: Kit, x0: number, x1: number, y: number, h: number): void {
  const { g, pal, r } = k;
  const winter = k.season === 'winter';
  let last = -1;
  for (let x = x0; x < x1 - h * 0.2; ) {
    const w = h * r.range(0.42, 0.62);
    const tall = h * r.range(0.86, 1.16);
    let i = r.int(0, pal.paint.length - 1);
    if (i === last) i = (i + 1) % pal.paint.length;
    last = i;
    const tone = pal.paint[i]!;
    const top = y - tall;
    g.rect(x, top, w, tall, tone[1]);
    g.rect(x + w * 0.84, top, w * 0.16, tall, tone[0]);
    g.rect(x, top, w * 0.08, tall, tone[2]);
    const n = w > h * 0.5 ? 3 : 2;
    const cell = (w * 0.86) / n;
    for (let f = 0; f < 4; f++) for (let c = 0; c < n; c++) window(k, x + w * 0.09 + cell * (c + 0.28), top + tall * (0.09 + f * 0.225), cell * 0.42, tall * 0.11, f ? pal.white : tone[2]);
    g.rect(x, y - tall * 0.05, w, tall * 0.06, pal.concrete[2]!);
    // a gable or a sloping roof
    if (r.next() < 0.45) {
      const p = w * 0.42;
      g.poly([[x - 0.4, top], [x + w / 2, top - p], [x + w + 0.4, top]], tone[1]);
      window(k, x + w * 0.42, top - p * 0.5, w * 0.16, p * 0.3, pal.white);
      g.line([[x - 0.8, top + 0.4], [x + w / 2, top - p], [x + w + 0.8, top + 0.4]], winter ? pal.piste[3] : pal.roof[1]!, h * 0.045, { join: 'miter' });
    } else {
      const p = w * r.range(0.3, 0.4);
      g.poly([[x - 0.6, top + 0.3], [x + w * 0.1, top - p], [x + w * 0.9, top - p], [x + w + 0.6, top + 0.3]], winter ? pal.piste[2] : pal.roof[1]!);
      g.poly([[x + w * 0.6, top + 0.3], [x + w * 0.58, top - p], [x + w * 0.9, top - p], [x + w + 0.6, top + 0.3]], winter ? pal.piste[1] : pal.roof[0]!);
      g.rect(x - 0.6, top - 0.2, w + 1.2, 0.8, pal.white);
      g.rect(x + w * 0.24, top - p - h * 0.06, h * 0.05, h * 0.09, pal.concrete[2]!);
    }
    x += w;
  }
}

/** the blocks of a city from x0 to x1: glass, brick and concrete, up to h px high; the tall ones stand towards the middle */
export function cityBlocks(k: Kit, x0: number, x1: number, y: number, h: number, air: number): void {
  const { g, pal, r } = k;
  const winter = k.season === 'winter';
  const c = (v: string): string => (air ? mix(v, pal.sky[2], air) : v);
  const mid = (x0 + x1) / 2;
  const list: { x: number; w: number; t: number }[] = [];
  for (let x = x0; x < x1; ) {
    const w = h * r.range(0.2, 0.36);
    const near = 1 - Math.min(1, Math.abs(x + w / 2 - mid) / ((x1 - x0) / 2));
    list.push({ x, w, t: h * (0.26 + 0.5 * near * r.range(0.6, 1.1) + r.range(0, 0.24)) });
    x += w * r.range(0.72, 1.12);
  }
  list.sort((a, b) => b.t - a.t);
  for (const { x, w, t } of list) {
    const top = y - t;
    const glassy = r.next() < 0.42;
    const tone = glassy ? ([pal.glass[0], pal.glass[1], pal.glass[2]] as const) : pal.paint[r.int(0, pal.paint.length - 1)]!;
    const wall = glassy ? mix(tone[1], pal.sky[1], 0.25) : tone[1];
    g.rect(x, top, w, t + 2, c(wall));
    g.rect(x + w * 0.7, top, w * 0.3, t + 2, c(mix(wall, tone[0], 0.75)));
    const cells = new Path();
    const cols = Math.max(3, Math.round(w / 3.1));
    const step = (w * 0.94) / cols;
    const lamps = new Path();
    for (let yy = top + 2.2; yy < y - 2; yy += 3.5) for (let i = 0; i < cols; i++) {
      const at = x + w * 0.03 + step * (i + 0.18);
      (k.lit && r.next() < 0.5 ? lamps : cells).rect(at, yy, step * 0.64, 2);
    }
    g.fill(cells, c(glassy ? pal.glass[2] : mix(pal.glass[0], wall, 0.25)));
    g.as('glow', () => g.fill(lamps, c(pal.window)));
    g.rect(x - 0.4, top - 1, w + 0.8, 1.5, c(winter ? pal.piste[3] : pal.concrete[4]!));
    if (r.next() < 0.4) g.rect(x + w * 0.3, top - 3.6, w * 0.3, 2.8, c(pal.concrete[2]!));
    if (t > h * 0.72 && r.next() < 0.6) g.line([[x + w * 0.5, top - 3], [x + w * 0.5, top - 12]], c(pal.steel[1]!), 0.5);
  }
}

// What stands over the towns: churches, a stave church, a pagoda with its gate, a lookout, a mast on a hill, a town hall with two
// towers, a castle. Each stands on (x, y) and is `h` px high. Pure.
import { Path, type Pt } from '../path';
import { curvedRoof, window } from './homes';
import type { Kit, LandmarkId } from './kit';
import { alpha, mix } from './tint';

export function landmark(k: Kit, id: LandmarkId, x: number, y: number, h: number): void {
  const { pal } = k;
  switch (id) {
    case 'church':
      return church(k, x, y, h, 'spire', pal.wall, pal.roof);
    case 'onion':
      return church(k, x, y, h, 'onion', [pal.wall[1]!, mix(pal.wall[1]!, pal.wall[2]!, 0.5), pal.white], [pal.forest[2]!, pal.forest[3]!, pal.forest[4]!]);
    case 'kirk':
      return church(k, x, y, h, 'spire', [pal.concrete[3]!, pal.concrete[4]!, pal.white], [mix(pal.red, pal.ink, 0.45), mix(pal.red, pal.ink, 0.2), pal.red]);
    case 'stave':
      return stave(k, x, y, h);
    case 'pagoda':
      return pagoda(k, x, y, h);
    case 'lookout':
      return lookout(k, x, y, h);
    case 'mast':
      return mast(k, x, y, h * 1.8);
    case 'cityhall':
      return cityhall(k, x, y, h);
    case 'castle':
      return castle(k, x, y, h);
    case 'tower':
      return tower(k, x, y, h);
    case 'none':
  }
}

/** a church: the nave to the right of a tower with a spire or an onion; `wall` and `roof` = shade, body, light */
export function church(k: Kit, x: number, y: number, h: number, top: 'spire' | 'onion', wall: readonly string[], roof: readonly string[]): void {
  const { g, pal } = k;
  const w = h * 0.2;
  const winter = k.season === 'winter';
  const nave = w * 1.9;
  g.rect(x + w * 0.4, y - h * 0.24, nave, h * 0.24, wall[1]!);
  g.poly([[x + w * 0.4, y - h * 0.42], [x + w * 0.4 + nave * 0.92, y - h * 0.42], [x + w * 0.4 + nave * 1.06, y - h * 0.22], [x + w * 0.4, y - h * 0.22]], winter ? pal.piste[2] : roof[1]!);
  g.rect(x + w * 0.4, y - h * 0.235, nave * 1.06, h * 0.016, winter ? pal.piste[1] : roof[0]!);
  const pane = (px: number, py: number, pw: number, ph: number): void => {
    const p = new Path().move(px, py + ph).line(px, py + pw * 0.5).cubic(px, py - pw * 0.2, px + pw, py - pw * 0.2, px + pw, py + pw * 0.5).line(px + pw, py + ph).close();
    if (k.lit) g.as('glow', () => g.fill(p, pal.window));
    else g.fill(p, pal.glass[0]);
  };
  for (let i = 0; i < 3; i++) pane(x + w * 0.62 + nave * (0.12 + i * 0.27), y - h * 0.18, w * 0.17, h * 0.11);
  g.rect(x - w / 2, y - h * 0.56, w, h * 0.56, wall[2]!);
  g.rect(x + w * 0.18, y - h * 0.56, w * 0.32, h * 0.56, wall[0]!);
  g.rect(x - w * 0.58, y - h * 0.575, w * 1.16, h * 0.02, pal.wood[1]!);
  pane(x - w * 0.2, y - h * 0.5, w * 0.36, h * 0.11);
  pane(x - w * 0.18, y - h * 0.16, w * 0.36, h * 0.16);
  g.fill(new Path().circle(x - w * 0.02, y - h * 0.31, w * 0.2), wall[2]!);
  g.fill(new Path().circle(x - w * 0.02, y - h * 0.31, w * 0.15), pal.ink);
  if (top === 'spire') {
    g.poly([[x - w * 0.66, y - h * 0.56], [x - w * 0.3, y - h * 0.64], [x, y - h * 0.94], [x + w * 0.3, y - h * 0.64], [x + w * 0.66, y - h * 0.56]], roof[1]!);
    g.poly([[x, y - h * 0.94], [x + w * 0.3, y - h * 0.64], [x + w * 0.66, y - h * 0.56], [x + w * 0.08, y - h * 0.56]], roof[0]!);
    if (winter) g.poly([[x - w * 0.66, y - h * 0.56], [x - w * 0.3, y - h * 0.64], [x - w * 0.02, y - h * 0.92], [x - w * 0.14, y - h * 0.68], [x - w * 0.26, y - h * 0.58]], pal.piste[3]);
  } else {
    // the onion: a swelling, a waist, a small lantern and a second, smaller bulb
    const bulb = (cy: number, rad: number, tall: number): void => {
      const half = (s: number): Path => new Path().move(x, cy - tall).cubic(x + s * rad * 0.1, cy - tall * 0.55, x + s * rad * 1.35, cy - tall * 0.52, x + s * rad * 0.62, cy).line(x, cy).close();
      g.fill(half(-1), roof[2]!);
      g.fill(half(1), roof[0]!);
      g.fill(new Path().move(x, cy - tall).cubic(x - rad * 0.05, cy - tall * 0.5, x - rad * 0.45, cy - tall * 0.5, x - rad * 0.2, cy).line(x + rad * 0.2, cy).cubic(x + rad * 0.3, cy - tall * 0.5, x + rad * 0.05, cy - tall * 0.5, x, cy - tall).close(), roof[1]!);
      if (winter) g.fill(new Path().move(x - rad * 0.86, cy - tall * 0.4).cubic(x - rad * 0.7, cy - tall * 0.7, x - rad * 0.16, cy - tall * 0.6, x, cy - tall).cubic(x - rad * 0.16, cy - tall * 0.52, x - rad * 0.5, cy - tall * 0.56, x - rad * 0.86, cy - tall * 0.4).close(), pal.piste[3]);
    };
    g.poly([[x - w * 0.6, y - h * 0.56], [x - w * 0.36, y - h * 0.62], [x + w * 0.36, y - h * 0.62], [x + w * 0.6, y - h * 0.56]], roof[1]!);
    bulb(y - h * 0.62, w * 0.56, h * 0.2);
    g.rect(x - w * 0.16, y - h * 0.83, w * 0.32, h * 0.06, wall[2]!);
    bulb(y - h * 0.83, w * 0.22, h * 0.11);
  }
  g.line([[x, y - h * 0.94], [x, y - h]], pal.ink, Math.max(0.4, h * 0.008));
  g.line([[x - w * 0.09, y - h * 0.976], [x + w * 0.09, y - h * 0.976]], pal.ink, Math.max(0.4, h * 0.008));
}

/** a stave church: dark timber, roofs over roofs, dragon heads on the ridges */
function stave(k: Kit, x: number, y: number, h: number): void {
  const { g, pal } = k;
  const winter = k.season === 'winter';
  const u = h / 40;
  const tier = (top: number, wall: number, half: number, peak: number, inner: number): void => {
    g.rect(x - half * 0.78, y - top * u, half * 1.56, wall * u, pal.wood[1]!);
    g.rect(x + half * 0.2, y - top * u, half * 0.58, wall * u, pal.wood[0]!);
    const boards = new Path();
    for (let i = -6; i <= 6; i++) boards.move(x + (half * 0.78 * i) / 6.5, y - top * u).line(x + (half * 0.78 * i) / 6.5, y - (top - wall) * u);
    g.stroke(boards, pal.wood[0]!, 0.3 * u);
    const e = y - top * u;
    g.poly([[x - half, e + 1.4 * u], [x - inner, e - peak * u], [x + inner, e - peak * u], [x + half, e + 1.4 * u]], pal.roof[0]!);
    g.poly([[x - half, e + 1.4 * u], [x - inner, e - peak * u], [x + inner * 0.2, e - peak * u], [x + half * 0.1, e + 1.4 * u]], winter ? pal.piste[2] : pal.roof[1]!);
    if (winter) g.poly([[x - half * 0.94, e + 0.8 * u], [x - inner, e - peak * u - 0.5 * u], [x, e - peak * u - 0.5 * u], [x - half * 0.4, e - 0.6 * u]], pal.piste[3]);
    g.line([[x - inner, e - peak * u], [x - inner - 2.4 * u, e - (peak + 2.4) * u]], pal.wood[2]!, 0.6 * u);
    g.line([[x + inner, e - peak * u], [x + inner + 2.4 * u, e - (peak + 2.4) * u]], pal.wood[2]!, 0.6 * u);
  };
  tier(6, 6, 13 * u, 4.6, 8 * u);
  tier(14, 4, 8.6 * u, 5, 4.6 * u);
  tier(22.5, 4, 5 * u, 4.6, 2.2 * u);
  g.rect(x - 1.8 * u, y - 5.4 * u, 3.6 * u, 5.4 * u, pal.wood[3]!);
  g.poly([[x - 2.2 * u, y - 27 * u], [x, y - 38 * u], [x + 2.2 * u, y - 27 * u]], pal.roof[1]!);
  g.poly([[x, y - 38 * u], [x + 2.2 * u, y - 27 * u], [x + 0.3 * u, y - 27 * u]], pal.roof[0]!);
  g.line([[x, y - 38 * u], [x, y - 41 * u]], pal.ink, 0.45 * u);
}

/** a pagoda of five roofs with a hall and, in front, a vermilion gate */
function pagoda(k: Kit, x: number, y: number, h: number): void {
  const { g, pal } = k;
  const u = h / 52;
  const [shade, body, light] = pal.paint[0]!;
  for (let i = 0; i < 4; i++) {
    const half = (8.4 - i * 1.25) * u;
    const foot = y - i * 9.6 * u;
    g.rect(x - half, foot - 8 * u, half * 2, 8 * u, body);
    g.rect(x + half * 0.4, foot - 8 * u, half * 0.6, 8 * u, shade);
    for (const q of [-0.62, -0.1, 0.42]) window(k, x + half * q, foot - 5.6 * u, 2 * u, 3 * u, light);
    g.rect(x - half * 1.1, foot - 1.1 * u, half * 2.2, 0.9 * u, pal.wood[3]!);
    curvedRoof(k, x, foot - 7.6 * u, half * 1.72, 4.6 * u, half * 0.7);
  }
  g.line([[x, y - 41 * u], [x, y - 52 * u]], pal.wood[3]!, 0.8 * u);
  for (let i = 0; i < 4; i++) g.rect(x - (1.7 - i * 0.3) * u, y - (43.5 + i * 2) * u, (3.4 - i * 0.6) * u, 0.7 * u, pal.wood[4]!);
  torii(k, x - 27 * u, y + 2 * u, 17 * u);
}

/** a gate: two leaning posts, a tie beam and a curved lintel */
export function torii(k: Kit, x: number, y: number, w: number): void {
  const { g, pal } = k;
  const [shade, body, light] = pal.paint[0]!;
  const h = w * 0.92;
  const t = w * 0.085;
  for (const s of [-1, 1]) {
    g.poly([[x + s * w * 0.31 - t / 2, y - h * 0.84], [x + s * w * 0.31 + t / 2, y - h * 0.84], [x + s * w * 0.37 + t / 2, y], [x + s * w * 0.37 - t / 2, y]], body);
    g.rect(x + s * w * 0.37 - t * 0.8, y - t, t * 1.6, t * 1.1, pal.ink);
  }
  g.rect(x - w * 0.42, y - h * 0.66, w * 0.84, t * 0.9, body);
  g.rect(x - t * 0.5, y - h * 0.84, t, h * 0.2, shade);
  const beam = (dy: number, half: number, thick: number, c: string): void =>
    g.fill(new Path().move(x - half, y - h * dy - t * 0.7).cubic(x - half * 0.4, y - h * dy + t * 0.2, x + half * 0.4, y - h * dy + t * 0.2, x + half, y - h * dy - t * 0.7).line(x + half * 0.95, y - h * dy + thick).line(x - half * 0.95, y - h * dy + thick).close(), c);
  beam(0.88, w * 0.47, t, light);
  beam(0.95, w * 0.52, t * 0.7, k.season === 'winter' ? pal.piste[3] : pal.ink);
}

/** a lookout: a cabin with a gallery on four splayed legs */
function lookout(k: Kit, x: number, y: number, h: number): void {
  const { g, pal } = k;
  const u = h / 50;
  const winter = k.season === 'winter';
  const top = y - 33 * u;
  for (const [a, b, c] of [[-6, -10.5, 3], [6, 10.5, 1], [-2, -3.6, 4], [2, 3.6, 2]] as const) g.poly([[x + (a - 0.9) * u, top], [x + (a + 0.9) * u, top], [x + (b + 1.3) * u, y], [x + (b - 1.3) * u, y]], pal.wood[c]!);
  for (const q of [0.3, 0.62]) g.rect(x - (6.4 + 4 * q) * u, top + 33 * u * q, (12.8 + 8 * q) * u, 1.1 * u, pal.wood[1]!);
  g.rect(x - 10 * u, top - 1.6 * u, 20 * u, 2.4 * u, pal.wood[2]!);
  const rail = new Path();
  for (let i = -6; i <= 6; i++) rail.move(x + i * 1.6 * u, top - 1.6 * u).line(x + i * 1.6 * u, top - 4.6 * u);
  g.rect(x - 7 * u, top - 10 * u, 14 * u, 8.6 * u, pal.wood[2]!);
  g.rect(x + 2.6 * u, top - 10 * u, 4.4 * u, 8.6 * u, pal.wood[0]!);
  for (const q of [-5.8, -2, 1.8]) window(k, x + q * u, top - 8.6 * u, 3 * u, 3.6 * u, pal.white);
  g.stroke(rail, pal.wood[3]!, 0.5 * u);
  g.rect(x - 10 * u, top - 5 * u, 20 * u, 0.8 * u, winter ? pal.piste[3] : pal.wood[4]!);
  g.poly([[x - 9.6 * u, top - 9.6 * u], [x, top - 15.4 * u], [x + 9.6 * u, top - 9.6 * u]], winter ? pal.piste[1] : pal.roof[0]!);
  g.poly([[x - 9.6 * u, top - 10 * u], [x, top - 16 * u], [x + 2 * u, top - 10 * u]], winter ? pal.piste[3] : pal.roof[2]!);
  g.line([[x, top - 15 * u], [x, y - 53 * u]], pal.steel[1]!, 0.5 * u);
}

/** a slender tower with a round room and an antenna */
function mast(k: Kit, x: number, y: number, h: number): void {
  const { g, pal } = k;
  const u = h / 60;
  const winter = k.season === 'winter';
  g.poly([[x - 1.7 * u, y - 40 * u], [x + 1.7 * u, y - 40 * u], [x + 3.4 * u, y], [x - 3.4 * u, y]], pal.concrete[4]!);
  g.poly([[x + 0.4 * u, y - 40 * u], [x + 1.7 * u, y - 40 * u], [x + 3.4 * u, y], [x + 0.8 * u, y]], pal.concrete[2]!);
  const ring = (at: number, half: number, th: number, c: string, d: string): void => {
    g.poly([[x - half * u, y - at * u], [x + half * u, y - at * u], [x + (half - 1.4) * u, y - (at - th) * u], [x - (half - 1.4) * u, y - (at - th) * u]], c);
    g.poly([[x + half * 0.3 * u, y - at * u], [x + half * u, y - at * u], [x + (half - 1.4) * u, y - (at - th) * u], [x + half * 0.28 * u, y - (at - th) * u]], d);
  };
  ring(41, 7.4, 3, pal.concrete[4]!, pal.concrete[2]!);
  const glass = (): void => ring(44, 6.8, 3, k.lit ? pal.window : pal.glass[1], k.lit ? pal.window : pal.glass[0]);
  if (k.lit) g.as('glow', glass);
  else glass();
  ring(46.4, 7.8, 2.5, winter ? pal.piste[3] : pal.red, winter ? pal.piste[1] : mix(pal.red, pal.ink, 0.35));
  g.rect(x - 2.4 * u, y - 49 * u, 4.8 * u, 2.8 * u, pal.concrete[3]!);
  g.poly([[x - 0.7 * u, y - 49 * u], [x + 0.7 * u, y - 49 * u], [x + 0.2 * u, y - 60 * u], [x - 0.2 * u, y - 60 * u]], pal.red);
  g.rect(x - 0.6 * u, y - 55 * u, 1.2 * u, 2 * u, pal.white);
}

/** a town hall of brick with two square towers */
function cityhall(k: Kit, x: number, y: number, h: number): void {
  const { g, pal } = k;
  const [shade, body, light] = pal.paint[0]!;
  const u = h / 44;
  const block = (a: number, w: number, tall: number): void => {
    g.rect(x + a * u, y - tall * u, w * u, tall * u, body);
    g.rect(x + (a + w * 0.72) * u, y - tall * u, w * 0.28 * u, tall * u, shade);
    g.rect(x + a * u, y - tall * u, w * 0.1 * u, tall * u, light);
    g.rect(x + (a - 0.6) * u, y - (tall + 1) * u, (w + 1.2) * u, 1.6 * u, k.season === 'winter' ? pal.piste[3] : light);
  };
  block(-10, 20, 17);
  block(-20, 11, 40);
  block(9, 11, 44);
  for (const [a, tall] of [[-20, 40], [9, 44]] as const) {
    for (let f = 0; f < 6; f++) for (let c = 0; c < 2; c++) window(k, x + (a + 2 + c * 3.6) * u, y - (tall - 11 - f * 4.4) * u, 1.5 * u, 2.2 * u, light);
    g.fill(new Path().circle(x + (a + 4.6) * u, y - (tall - 5) * u, 2.7 * u), pal.white);
    g.line([[x + (a + 4.6) * u, y - (tall - 3.2 + 3.4) * u], [x + (a + 4.6) * u, y - (tall - 5) * u], [x + (a + 6) * u, y - (tall - 5) * u]], pal.ink, 0.5 * u);
  }
  for (let c = 0; c < 6; c++) for (let f = 0; f < 3; f++) window(k, x + (-7.4 + c * 2.7) * u, y - (14 - f * 4.2) * u, 1.4 * u, 2.4 * u, light);
}

/** a castle: a keep, a round tower with a pointed roof, walls with merlons */
function castle(k: Kit, x: number, y: number, h: number): void {
  const { g, pal } = k;
  const u = h / 40;
  const winter = k.season === 'winter';
  const wall = (a: number, b: number, tall: number, foot = 0): void => {
    g.rect(x + a * u, y - tall * u, (b - a) * u, (tall + foot) * u, pal.wall[1]!);
    g.rect(x + (a + (b - a) * 0.66) * u, y - tall * u, (b - a) * 0.34 * u, (tall + foot) * u, pal.wall[0]!);
  };
  // the rock it stands on
  g.fill(new Path().smooth([[x - 26 * u, y + 7 * u], [x - 20 * u, y - 2 * u], [x - 8 * u, y - 5 * u], [x + 12 * u, y - 4 * u], [x + 21 * u, y], [x + 27 * u, y + 7 * u]]).close(), pal.rock[2]!);
  g.poly([[x + 4 * u, y - 4 * u], [x + 21 * u, y], [x + 27 * u, y + 7 * u], [x + 9 * u, y + 7 * u]], pal.rock[1]!);
  wall(-19, 17, 12);
  const merlons = new Path();
  for (let a = -19; a < 17; a += 3) merlons.rect(x + a * u, y - 13.6 * u, 1.7 * u, 1.8 * u);
  g.fill(merlons, pal.wall[2]!);
  const peak = (a: number, b: number, e: number, t: number): void => {
    const m = (a + b) / 2;
    g.poly([[x + (a - 1) * u, y - e * u], [x + m * u, y - t * u], [x + (b + 1) * u, y - e * u]], pal.roof[1]!);
    g.poly([[x + m * u, y - t * u], [x + (b + 1) * u, y - e * u], [x + (m + 0.6) * u, y - e * u]], pal.roof[0]!);
    if (winter) g.poly([[x + (a - 1) * u, y - e * u], [x + m * u, y - t * u], [x + (m - 0.6) * u, y - (e + (t - e) * 0.3) * u], [x + (a + 1.6) * u, y - (e + 0.6) * u]], pal.piste[3]);
  };
  wall(-6, 7, 25);
  peak(-6, 7, 25, 33);
  wall(-20, -12, 21);
  peak(-20, -12, 21, 34);
  wall(12, 18, 17);
  peak(12, 18, 17, 27);
  for (const [a, b] of [[-4, 21], [0.5, 21], [4, 21], [-4, 16.5], [0.5, 16.5], [-17.4, 17], [14, 13.6], [-10, 8], [9, 8]] as const) window(k, x + a * u, y - b * u, 1.5 * u, 2.2 * u, pal.wall[2]!);
}

/** a white ferry on the water, bow to the left */
export function ferry(k: Kit, x: number, y: number, w: number): void {
  const { g, pal } = k;
  const u = w / 30;
  g.poly([[x - 15 * u, y - 3.6 * u], [x + 14 * u, y - 3.6 * u], [x + 13 * u, y], [x - 12.4 * u, y]], pal.white);
  g.poly([[x - 13.4 * u, y - 1.4 * u], [x + 13.3 * u, y - 1.4 * u], [x + 13 * u, y], [x - 12.4 * u, y]], pal.blue);
  g.rect(x - 9 * u, y - 6.4 * u, 20 * u, 2.8 * u, pal.white);
  g.rect(x - 6 * u, y - 8.8 * u, 13 * u, 2.4 * u, pal.concrete[4]!);
  for (const [a, n, yy] of [[-8, 9, 5.7], [-5, 6, 8.2]] as const) {
    const panes = new Path();
    for (let i = 0; i < n; i++) panes.rect(x + (a + i * 2) * u, y - yy * u, 1.2 * u, 1.1 * u);
    if (k.lit) g.as('glow', () => g.fill(panes, pal.window));
    else g.fill(panes, pal.glass[0]);
  }
  g.poly([[x + u, y - 8.8 * u], [x + 4.2 * u, y - 8.8 * u], [x + 4.6 * u, y - 12 * u], [x + 1.6 * u, y - 12 * u]], pal.red);
  g.poly([[x - 16.5 * u, y + 0.4 * u], [x + 17 * u, y + 0.2 * u], [x + 23 * u, y + 1.1 * u], [x - 14 * u, y + 1.2 * u]], pal.water[3]);
  const wake: Pt[] = [[x - 12 * u, y + 1.4 * u], [x + 12 * u, y + 1.4 * u], [x + 9 * u, y + 4.4 * u], [x - 8 * u, y + 4.2 * u]];
  g.poly(wake, mix(pal.water[2], pal.white, 0.35));
}

/** the tower of Calgary: a slender concrete shaft, a red pod with a band of windows, a mast */
function tower(k: Kit, x: number, y: number, h: number): void {
  const { g, pal } = k;
  const c = pal.concrete;
  const w = h * 0.034;
  const pod = y - h * 0.78;
  g.poly([[x - w * 1.9, y], [x - w, y - h * 0.3], [x - w * 0.8, pod], [x + w * 0.8, pod], [x + w, y - h * 0.3], [x + w * 1.9, y]], c[3]!);
  g.poly([[x + w * 0.2, y], [x + w * 0.16, pod], [x + w * 0.8, pod], [x + w, y - h * 0.3], [x + w * 1.9, y]], c[2]!);
  g.poly([[x - w * 1.9, y], [x - w, y - h * 0.3], [x - w * 0.8, pod], [x - w * 0.4, pod], [x - w * 0.5, y - h * 0.3], [x - w, y]], c[4]!);
  const ring = (d: number, half: number, high: number, col: string): void => g.rect(x - half, pod - d, half * 2, high, col);
  g.poly([[x - w * 0.8, pod + h * 0.03], [x - h * 0.075, pod], [x + h * 0.075, pod], [x + w * 0.8, pod + h * 0.03]], c[1]!);
  ring(h * 0.03, h * 0.08, h * 0.03, pal.red);
  ring(h * 0.055, h * 0.076, h * 0.025, k.lit ? pal.window : pal.glass[1]);
  ring(h * 0.055, h * 0.03, h * 0.025, k.lit ? pal.lamp[1] : pal.glass[2]);
  ring(h * 0.08, h * 0.08, h * 0.025, pal.red);
  g.rect(x - h * 0.08, pod - h * 0.08, h * 0.05, h * 0.08, alpha('#ffffff', 0.22));
  g.poly([[x - h * 0.06, pod - h * 0.08], [x - h * 0.02, pod - h * 0.115], [x + h * 0.02, pod - h * 0.115], [x + h * 0.06, pod - h * 0.08]], k.season === 'winter' ? pal.snow[3]! : c[3]!);
  g.poly([[x - 0.9, pod - h * 0.11], [x - 0.3, y - h], [x + 0.3, y - h], [x + 0.9, pod - h * 0.11]], pal.red);
}

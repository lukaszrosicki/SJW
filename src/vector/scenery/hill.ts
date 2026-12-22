// The ski jump itself: the start tower with its booth, the inrun on trusses, the take-off table, the landing hill with its
// lines and the wall under it. The profile is only read (hill2/adapter.ts): the top edge of every surface is the profile. Pure.
import { distanceBoards, type ArtInput } from '../input';
import { clamp, sample } from '../curve';
import { Path, type Pt } from '../path';
import { flag } from './flags';
import { bar, blocks, person, type HillKit } from './kit';
import { mix } from './tint';

/** depth of the snow side of the landing hill and of the wall under it, px */
const sideOf = (k: HillKit, x: number): number => {
  const { geo } = k;
  const t = clamp((x - geo.edge) / Math.max(1, geo.end - geo.edge), 0, 1);
  return 6 + 7 * Math.sin(Math.PI * clamp(t * 1.25 + 0.05, 0, 1)) + 2 * t;
};
const WALL = 9;
/** length of the free standing part of an inrun on the slope, and the height of its curb, px */
const TABLE = 74;
const CURB = 8.5;
export const hillFoot = (k: HillKit, x: number): number => k.geo.landing(Math.max(k.geo.edge + 1, x)) + sideOf(k, x) + WALL;

/** the terrain under the inrun, y(x): high at the back, down to the foot of the table */
export function backGround(k: HillKit): (x: number) => number {
  const { geo } = k;
  const base = geo.landing(geo.edge + 1) + 24;
  if (k.build.inrun === 'slope') {
    // the inrun lies on the mountain; only the table stands out of it
    const from = geo.edge - TABLE;
    return (x) => {
      const t = clamp((x - from) / TABLE, 0, 1);
      return (geo.inrun(Math.max(geo.start, Math.min(x, geo.edge))) - Math.max(0, geo.start - x) * 0.3 + CURB) * (1 - t * t) + base * t * t;
    };
  }
  return (x) => base - (geo.edge - x) * 0.19 - 5 * Math.sin((geo.edge - x) / 41) - 2.4 * Math.sin((geo.edge - x) / 17 + 1);
}

/** a braced steel tower between two columns */
export function trestle(k: HillKit, x0: number, x1: number, top0: number, top1: number, foot: (x: number) => number, thick: number): void {
  const { g, pal } = k;
  const f0 = foot(x0);
  const f1 = foot(x1);
  const high = Math.max(f0 - top0, f1 - top1);
  const bays = Math.max(1, Math.round(high / Math.max(14, (x1 - x0) * 1.15)));
  const at = (left: boolean, t: number): Pt => (left ? [x0, top0 + (f0 - top0) * t] : [x1, top1 + (f1 - top1) * t]);
  for (let i = 0; i < bays; i++) {
    const a = i / bays;
    const b = (i + 1) / bays;
    bar(g, at(true, a), at(false, b), thick * 0.42, pal.steel[2]!);
    bar(g, at(false, a), at(true, b), thick * 0.42, pal.steel[1]!);
    if (i) bar(g, at(true, a), at(false, a), thick * 0.5, pal.steel[2]!, pal.steel[3]);
  }
  for (const left of [false, true]) {
    const a = at(left, 0);
    const b = at(left, 1);
    g.rect(a[0] - thick / 2, a[1], thick, b[1] - a[1], pal.steel[1]!);
    g.rect(a[0] - thick / 2, a[1], thick * 0.36, b[1] - a[1], pal.steel[3]!);
    // the footing: a plain block in the ground
    g.poly([[b[0] - thick * 1.1, b[1] - 2.6], [b[0] + thick * 1.1, b[1] - 2.6], [b[0] + thick * 1.4, b[1] + 2.5], [b[0] - thick * 1.4, b[1] + 2.5]], pal.concrete[2]!);
    g.poly([[b[0] + thick * 0.2, b[1] - 2.6], [b[0] + thick * 1.1, b[1] - 2.6], [b[0] + thick * 1.4, b[1] + 2.5], [b[0] + thick * 0.3, b[1] + 2.5]], pal.concrete[1]!);
  }
}

/** the inrun: girder, trestles, wall of the table, snow or ceramic track, railing and lamps */
export function inrun(k: HillKit): void {
  const { g, pal, geo } = k;
  const { start, edge } = geo;
  const y = geo.inrun;
  const ground = backGround(k);
  const slope = k.build.inrun === 'slope';
  const wall = edge - (slope ? TABLE : clamp((edge - start) * 0.27, 46, 84));
  const GIRDER = 9;
  // the trestles stand closer where the inrun is low
  const from = start + 24;
  if (k.build.inrun === 'piers') {
    const n = k.build.legs ?? 4;
    for (let i = 0; i < n; i++) {
      const x = from + ((wall - 12 - from) * (i + 0.35)) / n;
      const top = y(x) + GIRDER - 1;
      const foot = ground(x) + 5;
      const w = clamp((foot - top) * 0.07, 3, 7);
      g.poly([[x - w * 1.5, top], [x + w * 1.5, top], [x + w * 0.8, top + w * 1.4], [x + w * 1.1, foot], [x - w * 1.1, foot], [x - w * 0.8, top + w * 1.4]], pal.concrete[3]!);
      g.poly([[x + w * 0.2, top], [x + w * 1.5, top], [x + w * 0.8, top + w * 1.4], [x + w * 1.1, foot], [x + w * 0.2, foot]], pal.concrete[1]!);
    }
  }
  const room = k.build.legs ? (wall - 13 - from) / k.build.legs : 0;
  for (let x = from; k.build.inrun === 'trestle' && x < wall - 14; ) {
    const high = ground(x) - y(x);
    const w = clamp(high * 0.24, 9, 19);
    trestle(k, x, x + w, y(x) + GIRDER, y(x + w) + GIRDER, ground, clamp(high * 0.045, 1.8, 3));
    x += room || w + clamp(high * 0.4, 18, 34);
  }
  // the girder: a truss between two chords
  const lo = (x: number): number => y(x) + GIRDER;
  const hi = (x: number): number => y(x) + 3.4;
  const xs = (a: number, b: number, f: (x: number) => number): Pt[] => sample(f, a, b, 3);
  g.poly([...xs(start - 1, wall + 2, hi), ...xs(start - 1, wall + 2, (x) => lo(x) + (slope ? 1.5 : 0)).reverse()], pal.steel[slope ? 1 : 0]!);
  const web = new Path();
  if (slope) for (let x = start + 5; x < wall; x += 5) web.move(x, hi(x)).line(x, lo(x) + 1.5);
  else for (let x = start, i = 0; x + 5.5 < wall; x += 5.5, i++) web.move(x, i % 2 ? hi(x) : lo(x)).line(x + 5.5, i % 2 ? lo(x + 5.5) : hi(x + 5.5));
  g.stroke(web, pal.steel[slope ? 0 : 3]!, slope ? 0.5 : 0.75);
  g.line(xs(start - 1, wall + 2, lo), pal.steel[2]!, 1.5);
  g.line(xs(start - 1, wall + 2, (x) => lo(x) - 0.55), pal.steel[3]!, 0.5);
  // the table: a block of masonry down to the ground
  const base = (x: number): number => Math.max(ground(x), geo.landing(edge + 1) + 14) + 4;
  const block = new Path().poly([...xs(wall, edge, (x) => y(x) + 2.5), [edge, base(edge)], [wall, base(wall)]]);
  g.as('flood', () => blocks(k, block, [wall, y(wall), edge, base(edge)], 4.4, [pal.concrete[1]!, pal.concrete[2]!, pal.concrete[3]!]));
  g.poly([[edge - 6, y(edge) + 2.5], [edge, y(edge) + 2.5], [edge, base(edge)], [edge - 6, base(edge)]], `${pal.concrete[0]!}80`);
  g.poly([[wall - 2, y(wall) + 2.5], [wall + 3, y(wall) + 2.5], [wall + 3, base(wall)], [wall - 2, base(wall)]], pal.concrete[3]!);
  // a door and a window in it
  const dx = wall + (edge - wall) * 0.52;
  g.rect(dx - 0.8, base(dx) - 16.8, 9.6, 14.8, pal.concrete[0]!);
  g.rect(dx, base(dx) - 16, 8, 14, pal.wood[2]!);
  g.rect(dx, base(dx) - 16, 3.8, 14, pal.wood[3]!);
  // the capping under the track
  g.poly([...xs(wall - 3, edge + 1.4, (x) => y(x) + 2), ...xs(wall - 3, edge + 1.4, (x) => y(x) + 5.4).reverse()], pal.concrete[4]!);
  g.line(xs(wall - 3, edge + 1.4, (x) => y(x) + 5.4), pal.concrete[0]!, 0.6);
  // the track
  const track = [...xs(start - 4, edge, y), ...xs(start - 4, edge, (x) => y(x) + 3.4).reverse()];
  g.as('flood', () => {
    g.poly(track, k.season === 'winter' ? pal.piste[3] : pal.concrete[4]!);
    g.poly([...xs(start - 4, edge, (x) => y(x) + 1.7), ...xs(start - 4, edge, (x) => y(x) + 3.4).reverse()], k.season === 'winter' ? pal.piste[1] : pal.concrete[3]!);
  });
  g.line(xs(start - 4, edge, (x) => y(x) + 3.4), pal.steel[1]!, 0.5);
  g.rect(edge - 1.6, y(edge) - 0.2, 1.8, 5.8, pal.red);
  // railing on the far side
  const h = 6;
  const posts = new Path();
  for (let x = start + 4; x < edge - 14; x += 6) posts.move(x, y(x)).line(x, y(x) - h);
  g.stroke(posts, pal.steel[3]!, 0.6);
  g.line(xs(start + 4, edge - 14, (x) => y(x) - h * 0.52), pal.steel[3]!, 0.5);
  g.line(xs(start + 4, edge - 14, (x) => y(x) - h), pal.steel[4]!, 1);
  for (let x = start + 30; x < edge - 24; x += 38) {
    g.line([[x, y(x)], [x, y(x) - 12]], pal.steel[2]!, 0.8);
    g.rect(x - 1.7, y(x) - 13.4, 3.4, 1.7, pal.steel[1]!);
    g.as('glow', () => {
      g.fill(new Path().circle(x, y(x) - 11.4, k.lit ? 9 : 4), { kind: 'radial', x, y: y(x) - 11.4, r: k.lit ? 9 : 4, stops: [[0, `${pal.lamp[1]}${k.lit ? 'aa' : '66'}`], [1, `${pal.lamp[1]}00`]] });
      g.fill(new Path().circle(x, y(x) - 11.4, 1.3), pal.lamp[0]);
    });
  }
}

/** the coaches' stand beside the table */
export function coaches(k: HillKit): void {
  const { g, pal, geo } = k;
  const y = geo.inrun;
  const x1 = geo.edge - 34;
  const x0 = x1 - 46;
  const top = Math.min(y(x0), y(x1)) - 5;
  const posts = new Path();
  for (let x = x0 + 1; x <= x1; x += 9) posts.move(x, top).line(x, y(x) + 2);
  g.stroke(posts, pal.wood[1]!, 1.4);
  g.rect(x0 - 1, top, x1 - x0 + 2, 2, pal.wood[2]!);
  g.rect(x0 - 1, top, x1 - x0 + 2, 0.7, pal.wood[4]!);
  const coats = [pal.red, pal.blue, '#e8eef6', '#1f7a4c', '#24344f', pal.red, pal.boards[3]!];
  coats.forEach((c, i) => {
    const x = x0 + 4 + i * 6.3;
    person(g, x, top, 9, c, i % 2 ? pal.white : pal.ink, '#dba883', '#24304a', i === 2 || i === 5 ? 'up' : 'down');
    if (i === 2) flag(k, k.build.country ?? 'PL', x + 2.7, top - 8, 6, 6.5);
    if (i === 5) flag(k, k.build.country === 'NO' ? 'AT' : 'NO', x + 2.7, top - 8, 6, 6.5);
  });
  const rail = new Path();
  for (let x = x0; x <= x1 + 0.5; x += 5.1) rail.move(x, top).line(x, top - 4.4);
  g.stroke(rail, pal.wood[3]!, 0.6);
  g.line([[x0 - 1, top - 4.4], [x1 + 1, top - 4.4]], pal.wood[4]!, 0.9);
}

/** the landing hill and the run-out */
export function landing(k: HillKit, input: ArtInput): void {
  const { g, pal, geo } = k;
  const { edge, end } = geo;
  const y = geo.landing;
  const winter = k.season === 'winter';
  const side = (x: number): number => sideOf(k, x);
  const xs = (a: number, b: number, f: (x: number) => number): Pt[] => sample(f, a, b, 4);
  const x0 = edge - 1;
  const at = (d: number, share = 0) => (x: number): number => y(Math.max(edge + 1, x)) + d + side(x) * share;
  // the wall: dark planks on a beam
  g.poly([...xs(x0, end, at(0, 0.9)), ...xs(x0, end, at(WALL, 1)).reverse()], pal.steel[1]!);
  const planks = new Path();
  for (let x = edge + 6; x < end; x += 6) planks.move(x, at(0, 1)(x)).line(x, at(WALL, 1)(x));
  g.stroke(planks, pal.steel[0]!, 0.6);
  g.line(xs(x0, end, at(WALL * 0.36, 1)), pal.steel[2]!, 1.1);
  g.line(xs(x0, end, at(WALL, 1)), pal.steel[0]!, 1.2);
  // the surface: three tones from the lit crest to the shade over the wall
  const tones = winter ? pal.piste : pal.mat;
  g.as('flood', () => {
    g.poly([...xs(x0, end, at(0)), ...xs(x0, end, at(0.8, 1)).reverse()], tones[1]);
    g.poly([...xs(x0, end, at(0)), ...xs(x0, end, at(0, 0.66)).reverse()], tones[2]);
    g.poly([...xs(x0, end, at(0)), ...xs(x0, end, at(0, 0.3)).reverse()], tones[3]);
    // in summer a white kerb marks the far edge, so the line of the landing reads on the green as well as on the snow
    if (!winter) g.line(xs(x0, end, at(0.45)), pal.white, 0.9);
    // the shade under the table and grooming: short strokes along the fall line
    const comb = new Path();
    for (let x = edge + 16; x < end - 6; x += 8.5) {
      const slope = (y(x + 2) - y(x - 2)) / 4;
      comb.move(x, y(x) + side(x) * 0.34).line(x - side(x) * 0.4 * slope, y(x) + side(x) * 0.8);
    }
    g.stroke(comb, tones[1], 0.55);
    g.poly([...xs(x0, edge + 26, at(0)), ...xs(x0, edge + 26, at(0, 0.8)).reverse()], { kind: 'linear', x0: edge, y0: 0, x1: edge + 26, y1: 0, stops: [[0, `${tones[0]}ff`], [1, `${tones[0]}00`]] });
  });
  // lines and numbers
  const step = geo.kr >= 160 ? 20 : 10;
  const boards = distanceBoards(input, 5).filter((d) => d.m >= geo.kr * 0.45);
  const near = (m: number): { x: number; m: number } | undefined => boards.reduce<{ x: number; m: number } | undefined>((a, b) => (!a || Math.abs(b.m - m) < Math.abs(a.m - m) ? b : a), undefined);
  const stripe = (x: number, w: number, c: string): void => g.poly([[x - w / 2, y(x - w / 2)], [x + w / 2, y(x + w / 2)], [x + w / 2 - side(x) * 0.25, y(x + w / 2) + side(x) * 0.95], [x - w / 2 - side(x) * 0.25, y(x - w / 2) + side(x) * 0.95]], c);
  g.as('flood', () => {
    for (const d of boards) if (d.m % step === 0) stripe(d.x, 0.9, winter ? pal.blue : pal.white);
    const kp = near(geo.kr);
    const hs = near(geo.hs);
    if (kp) stripe(kp.x, 2.4, pal.red);
    if (hs) stripe(hs.x, 2.4, pal.blue);
  });
  g.as('flood', () => boards.forEach((d) => {
    if (d.m % step) return;
    const foot = at(WALL * 0.5, 1)(d.x);
    g.rect(d.x - 5, foot - 3, 10, 6.4, pal.white);
    g.rect(d.x - 5, foot + 2.5, 10, 0.9, Math.abs(d.m - geo.kr) < step / 2 ? pal.red : pal.blue);
    g.text(String(d.m), d.x, foot - 0.2, 4.6, pal.ink);
  }));
  // the frozen edge under the snow
  if (winter) {
    const ice = new Path();
    for (let x = edge + 3; x < end - 3; ) {
      const w = 1.4 + 1.6 * Math.abs(Math.sin(x * 12.9898));
      const l = 0.8 + 3 * Math.pow(Math.abs(Math.sin(x * 78.233)), 2.2) * (0.4 + 0.6 * Math.abs(Math.sin(x / 37)));
      ice.poly([[x, at(-0.3, 1)(x)], [x + w, at(-0.3, 1)(x + w)], [x + w * 0.5, at(l, 1)(x)]]);
      x += w + 0.7 + 3 * Math.abs(Math.sin(x * 3.7));
    }
    g.as('flood', () => g.fill(ice, mix(tones[1], tones[2], 0.4)));
  }
}

// The scenery of a hill: profile + style + time of day + how full the stands are → layers of shapes. Nothing is read from disk,
// so every hill, a generated one too, gets the whole picture at once. Planes, back to front: sky, clouds, mountains, wooded
// hills, the town, then the world of the hill (parallax 1). The far planes travel a fixed way over the whole jump, whatever the
// size of the hill, and they are lined up on the view of the run-out. Pure and deterministic.
import type { Attendance } from '../../audio/catalogue';
import { DEFAULT_CROWD_ANIM } from '../crowd/anim';
import { clamp, sample } from '../curve';
import { cameraFloor, type SceneFrame } from '../frame';
import { readHill } from '../hill2/adapter';
import { seasonOf, weatherOf, type LightStyleId } from '../light/styles';
import { Painter, Path, vertical, type Pt } from '../path';
import { makeRng, makeWave, type Rng } from '../rng';
import type { Shape, VecLayer, VecLayerId, VecScene } from '../types';
import { fans } from './fans';
import { lumps, rock, spruce, treetops, tuft, wood, type TreeTones } from './flora';
import { backGround, coaches, hillFoot, inrun, landing } from './hill';
import { DEFAULT_BUILD, isLit, person, type HillBuild, type HillKit, type Kit } from './kit';
import { PALETTES, skyOf, type SceneryId } from './palette';
import { beams, boards, flatFrom, judges, masts, screen, standFronts, standTop, stands } from './stadium';
import { startHouse } from './start';
import { STYLES, type SceneryStyle } from './styles';
import { alpha, mix, tintShapes } from './tint';
import { fold, islandChurch, leafTree, mixedWood, mountains, town, trees, water } from './valley';


/** how far a plane travels over a whole jump, px, and the most of the camera's movement it follows */
interface Plane {
  id: VecLayerId;
  z: number;
  wayX: number;
  wayY: number;
  maxX: number;
  maxY: number;
  /** air over it: 0 beside the hill .. 1 */
  depth: number;
}
const PLANE = {
  sky: { id: 'sky', z: -70, wayX: 0, wayY: 0, maxX: 0, maxY: 0, depth: 0 },
  clouds: { id: 'clouds', z: -68, wayX: 46, wayY: 14, maxX: 0.05, maxY: 0.05, depth: 0.4 },
  mountains: { id: 'mtn-far', z: -60, wayX: 110, wayY: 40, maxX: 0.13, maxY: 0.135, depth: 0.8 },
  hills: { id: 'ridges', z: -50, wayX: 210, wayY: 62, maxX: 0.24, maxY: 0.21, depth: 0.45 },
  town: { id: 'forest', z: -30, wayX: 380, wayY: 96, maxX: 0.42, maxY: 0.33, depth: 0.2 },
} as const satisfies Record<string, Plane>;

/** the scene of a recipe that names a scenery: a winter day with empty stands, to be drawn again in any style (light/apply.ts) */
export function sceneryOf(id: SceneryId, seed: number, frame: SceneFrame, build: HillBuild = DEFAULT_BUILD): VecScene {
  const draw = (style: LightStyleId, crowd: Attendance): VecScene => ({ ...sceneryScene(id, seed, frame, style, crowd, build), restyle: draw });
  return draw('day', 'empty');
}

export function sceneryScene(id: SceneryId, seed: number, frame: SceneFrame, style: LightStyleId, crowd: Attendance, build: HillBuild = DEFAULT_BUILD): VecScene {
  const pal = PALETTES[id];
  const form = STYLES[id];
  const season = seasonOf(style);
  const time = weatherOf(style);
  const geo = readHill(frame);
  const W = frame.fovW;
  const H = frame.fovH;
  const rx = Math.max(0, geo.w - W);
  const ry = Math.max(0, geo.h - H);
  const layers: VecLayer[] = [];
  const lit = isLit(time);
  const kit = (salt: number): Kit => ({ g: new Painter(), pal, r: makeRng(seed, salt), season, time, lit });

  /** the row of a plane that lies on screen row y in the view of the run-out */
  const plane = (p: Plane, salt: number, draw: (k: Kit, at: { w: number; h: number; row: (y: number) => number; px: number }) => void): void => {
    const px = rx ? Math.min(p.maxX, p.wayX / rx) : 0;
    const py = ry ? Math.min(p.maxY, p.wayY / ry) : 0;
    const w = Math.ceil(W + px * rx);
    const h = Math.ceil(H + py * ry);
    const k = kit(salt);
    draw(k, { w, h, row: (y) => y + py * ry, px });
    layers.push({ id: p.id, parallax: px, parallaxY: py, z: p.z, w, h, shapes: tintShapes(k.g.shapes, time, p.depth) });
  };
  // where the run-out is on the screen when the camera has come down
  const outrun = geo.landing(geo.end) - ry;

  plane(PLANE.sky, 10, (k, at) => sky(k, at.w, at.h, outrun));
  plane(PLANE.clouds, 11, (k, at) => clouds(k, at.w, at.row(0), outrun));
  plane(PLANE.mountains, 12, (k, at) => mountains(k, form, seed, at.w, at.h, clamp(outrun - 50 - form.lift * 0.4, 78, 118), at.row(outrun - 38 - form.lift)));
  plane(PLANE.hills, 13, (k, at) => {
    form.folds.forEach((f, i) => fold(k, seed, 21 + i, at.w, at.h, at.row(outrun - f.up - form.lift * 0.5), f));
    if (form.water) {
      const shore = at.row(outrun - form.water.up - form.lift * 0.3);
      water(k, form.water, at.w, at.h, shore);
      if (id === 'julijskie') islandChurch(k, form.water, at.w, shore);
    }
  });
  plane(PLANE.town, 14, (k, at) => {
    // from a column of the plane to the world and back, with the camera on the run-out
    const world = (x: number): number => x - at.px * rx + rx;
    town(k, form, seed, at.w, at.h, at.row(outrun - 55), build.landmark, (x0, x1) => at.row(standTop({ ...k, geo, build }, world(x0), world(x1)) - ry));
  });

  // the world of the hill
  const world = (layer: VecLayerId, z: number, shapes: Shape[], more: Partial<VecLayer> = {}): void => {
    if (shapes.length) layers.push({ id: layer, parallax: 1, parallaxY: 1, z, w: Math.ceil(geo.w), h: Math.ceil(geo.h), shapes, ...more });
  };
  const hk = (salt: number): HillKit => ({ ...kit(salt), geo, build });
  const back = hk(30);
  behindInrun(back, form);
  back.g.as('flood', () => judges(back));
  const rows = back.g.as('flood', () => stands(back));
  masts(back);
  screen(back);
  world('ground', -5, tintShapes(back.g.shapes, time, 0));
  const people = fans(makeRng(seed, 31), rows, season, time, crowd === 'full' ? 0.97 : crowd === 'few' ? 0.3 : 0, 7.4);
  world('stadium', -4, people, { crowd: DEFAULT_CROWD_ANIM });
  const mid = hk(32);
  mid.g.as('flood', () => standFronts(mid));
  const glow = hk(33);
  beams(glow);
  world('glow-back', -3.5, glow.g.shapes);
  const name = frame.input.name ?? '';
  mid.g.as('flood', () => {
    coaches(mid);
    boards(mid, name);
  });
  terrain(mid, seed);
  startHouse(mid);
  inrun(mid);
  landing(mid, frame.input);
  mid.g.as('foreground', () => foreground(mid, form, seed));
  world('hill', -3, tintShapes(mid.g.shapes, time, 0));

  const top = skyOf(pal, time)[0];
  return { layers, backdrop: top, floor: cameraFloor(frame) };
}

function sky(k: Kit, w: number, h: number, horizon: number): void {
  const { g, r, pal } = k;
  const s = skyOf(pal, k.time);
  g.as('glow', () => {
    const low = clamp(horizon - 10, 60, h);
    g.rect(0, 0, w, h, vertical(0, low, [0, s[0]], [0.42, s[1]], [0.78, s[2]], [1, s[3]]));
    if (k.time === 'night') {
      const stars = new Path();
      for (let i = 0; i < 90; i++) stars.circle(r.range(0, w), Math.pow(r.next(), 1.4) * low * 0.8, r.range(0.18, 0.55));
      g.fill(stars, '#dfe9ff');
      const mx = w * 0.78;
      const my = low * 0.22;
      g.fill(new Path().circle(mx, my, 34), { kind: 'radial', x: mx, y: my, r: 34, stops: [[0, '#bcd2ff55'], [1, '#bcd2ff00']] });
      g.fill(new Path().circle(mx, my, 8.5), '#f3f6ff');
      g.fill(new Path().circle(mx + 2.4, my - 1.6, 1.9).circle(mx - 2.6, my + 2.6, 1.4).circle(mx - 1.2, my - 3.6, 1), '#ccd9f4');
    } else if (k.time !== 'overcast' && k.time !== 'fog') {
      const low1 = k.time !== 'day';
      const x = w * (low1 ? 0.3 : 0.16);
      const y = low1 ? low * 0.66 : low * 0.2;
      const c = low1 ? '#ffe2a6' : '#fff6cf';
      g.fill(new Path().circle(x, y, 60), { kind: 'radial', x, y, r: 60, stops: [[0, alpha(c, 0.6)], [0.3, alpha(c, 0.22)], [1, alpha(c, 0)]] });
      g.fill(new Path().circle(x, y, 8), '#fffbe8');
    }
  });
}

/** a heap of cloud on a flat base, three tones */
function cloud(k: Kit, x: number, y: number, w: number): void {
  const { g, pal, r } = k;
  const n = 7;
  const balls: Pt[] = [];
  const size: number[] = [];
  for (let i = 0; i < n; i++) {
    const u = i / (n - 1);
    const rad = w * (0.055 + 0.115 * Math.pow(Math.sin(Math.PI * (0.06 + u * 0.88)), 1.2)) * r.range(0.85, 1.2);
    balls.push([x + w * (u - 0.5) * 0.8, y - rad * 0.75]);
    size.push(rad);
  }
  const clip = new Path().rect(x - w, y - w, w * 2, w);
  const heap = (dx: number, dy: number, s: number): Path => {
    const p = new Path();
    balls.forEach(([bx, by], i) => p.circle(bx + dx * size[i]!, by + dy * size[i]!, size[i]! * s));
    return p;
  };
  const streak = (dx: number, dy: number, len: number, hh: number, c: string): void => g.poly([[x + dx - len / 2, y + dy], [x + dx - len * 0.36, y + dy - hh], [x + dx + len * 0.36, y + dy - hh], [x + dx + len / 2, y + dy]], c);
  g.fill(heap(0, 0, 1), pal.cloud[0], clip);
  g.fill(heap(-0.1, -0.13, 0.9), pal.cloud[1], clip);
  g.fill(heap(-0.22, -0.28, 0.72), pal.cloud[2], clip);
  streak(0, 0.4, w * 1.16, 1.6, pal.cloud[1]);
  streak(w * 0.12, 1.6, w * 0.66, 1.1, pal.cloud[0]);
}

function clouds(k: Kit, w: number, top: number, horizon: number): void {
  const { r } = k;
  const kinds: readonly (readonly [row: number, wide: number])[] = [[0.13, 92], [0.4, 34], [0.24, 58], [0.08, 46], [0.33, 44]];
  const n = Math.round(w / 118);
  for (let i = 0; i < n; i++) {
    const [row, wide] = kinds[i % kinds.length]!;
    cloud(k, ((i + r.range(0.1, 0.9)) * w) / n, top + horizon * (row + r.range(-0.03, 0.03)), wide * r.range(0.85, 1.15));
  }
}

/** a dark, closed wood behind the hill: the slope of the inrun and the whole landing hill stand out against it */
function behindInrun(k: HillKit, form: SceneryStyle): void {
  const { pal, geo, g } = k;
  const ground = backGround(k);
  const slope = k.build.inrun === 'slope';
  const side = (x: number): number => (x < geo.edge ? ground(x) - (slope ? 5 : 10) : geo.landing(Math.max(geo.edge + 1, x)) + 4);
  const flat = flatFrom(k, 15);
  // the line runs on over the table without the step of the edge
  const line = (x: number): number => {
    const t = clamp((x - geo.edge + 40) / 80, 0, 1);
    return t <= 0 || t >= 1 ? side(x) : side(geo.edge - 40) * (1 - t) + side(geo.edge + 40) * t;
  };
  // the last row stands on the edge of the snow: no strip of nothing between the trees and the ground
  for (const [up, size, air] of [[17, 32, 0.17], [8, 33, 0.09], [0, 31, 0.02], [-11, 26, 0]] as const) {
    const y = (x: number): number => line(x) - up * (x < flat - 60 ? 1 : clamp((flat - x) / 60, 0.2, 1));
    g.poly([...sample((x) => y(x) - size * 0.4, -8, flat + 30, 8), [flat + 30, geo.h], [-8, geo.h]], mix(pal.forest[0]!, pal.sky[2], air));
    mixedWood(k, form, y, -10, flat + 26, size, air);
  }
}

/** the ground in front of the hill, down to the lowest row of the camera */
function terrain(k: HillKit, seed: number): void {
  const { g, pal, geo, r } = k;
  const winter = k.season === 'winter';
  const back = backGround(k);
  const top = (x: number): number => (x < geo.edge ? Math.min(back(x), hillFoot(k, geo.edge)) : hillFoot(k, x) - 3);
  const wave = makeWave(seed, 51);
  const tones = winter ? [mix(pal.snow[0]!, pal.snow[1]!, 0.35), mix(pal.snow[0]!, pal.snow[1]!, 0.75), pal.snow[1]!, mix(pal.snow[1]!, pal.snow[2]!, 0.55)] : [pal.ground[0]!, pal.ground[1]!, pal.ground[2]!, pal.ground[3]!];
  const edge = sample(top, -4, geo.w + 4, 6);
  g.poly([...edge, [geo.w + 4, geo.h], [-4, geo.h]], tones[2]!);
  const body = new Path().poly([...edge, [geo.w + 4, geo.h], [-4, geo.h]]);
  // long folds that follow the slope, each deeper one a step darker
  [[24, 1], [58, 0]].forEach(([d, c], i) => {
    const y = (x: number): number => top(x) + d! + 9 * wave(x, 120 + 40 * i) + 4 * wave(x + 300, 47);
    g.fill(new Path().poly([...sample(y, -4, geo.w + 4, 5), [geo.w + 4, geo.h], [-4, geo.h]]), tones[c!]!, body);
    // the lit lip of the fold
    g.line(sample((x) => y(x) - 0.7, -4, geo.w + 4, 5), winter ? tones[3]! : tones[c! + 1]!, 1.5, { join: 'round' });
  });
  for (let i = 0, n = Math.round(geo.w / 60); i < n; i++) {
    const x = ((i + r.range(0, 1)) * geo.w) / n;
    const s = r.range(18, 44);
    const y = top(x) + r.range(8, 20);
    g.fill(new Path().smooth([[x - s, y + (top(x - s) - top(x))], [x, y - 4], [x + s, y + (top(x + s) - top(x))], [x + s * 0.2, y + 5], [x - s, y + (top(x - s) - top(x))]]).close(), tones[3]!, body);
  }
}

/** the shade of a thing on the slope and the snow (or grass) heaped round its foot: without them it would hang over the ground */
function seat(k: HillKit, x: number, y: number, half: number, tilt: number, after: boolean): void {
  const { g, pal } = k;
  const winter = k.season === 'winter';
  const lens = (cx: number, cy: number, a: number, up: number, down: number): Path => {
    const at = (u: number, v: number): Pt => [cx + u * a, cy + u * a * tilt + v];
    return new Path().smooth([at(-1, 0), at(-0.55, -up), at(0, -up * 1.15), at(0.55, -up), at(1, 0), at(0.55, down), at(0, down * 1.15), at(-0.55, down), at(-1, 0)]).close();
  };
  if (!after) g.fill(lens(x + half * 0.5, y + half * 0.1, half * 1.3, half * 0.2, half * 0.24), winter ? mix(pal.snow[0]!, pal.forest[1]!, 0.2) : mix(pal.ground[0]!, pal.forest[0]!, 0.45));
  else {
    g.fill(lens(x, y + half * 0.13, half * 0.62, half * 0.17, half * 0.1), winter ? mix(pal.snow[1]!, pal.snow[2]!, 0.35) : pal.ground[2]!);
    if (winter) g.fill(lens(x - half * 0.14, y + half * 0.07, half * 0.4, half * 0.12, half * 0.03), pal.snow[2]!);
  }
}

/** the slope goes down into a closed wood: what lies under the hill is never an empty field, nor when the whole hill is shown */
function lowerWood(k: HillKit, t: TreeTones, seed: number): void {
  const { g, pal, geo } = k;
  const r = makeRng(seed, 62);
  const wave = makeWave(seed, 63);
  const back = backGround(k);
  // one line without the step at the table
  const raw = (x: number): number => (x < geo.edge ? Math.min(back(x), hillFoot(k, geo.edge)) : hillFoot(k, x));
  const line = (x: number): number => (raw(x - 24) + raw(x - 8) + raw(x + 8) + raw(x + 24)) / 4 + 124 + 13 * wave(x, 130) + 5 * wave(x + 90, 41);
  const H = 36;
  let end = geo.w + 10;
  while (end > 0 && line(end) - H > geo.h) end -= 20;
  if (end <= 0) return;
  const body = mix(pal.forest[0]!, pal.forest[1]!, 0.4);
  g.poly([...sample((x) => line(x) - H * 0.3, -8, end + 20, 8), [end + 20, geo.h], [-8, geo.h]], body);
  for (let row = 0; row < 3; row++) wood(g, r, t, (x) => line(x) + row * H * 0.5, -10, end + 10, H, 0.46, 0);
  const crown = k.season === 'winter' ? mix(t.tones[1], pal.snow[1]!, 0.55) : t.tones[2];
  // deeper rows are larger and calmer: a dark mass, not a pattern
  for (let row = 3; row < 60; row++) {
    const y = (x: number): number => line(x) + (row - 3) * H * 0.8 + H * 1.6;
    if (y(-8) - H > geo.h) break;
    let to = end;
    while (to > 0 && y(to) - H > geo.h) to -= 20;
    const p = treetops(r, y, -10, to + 10, H * 1.35);
    g.fill(p.body, row % 2 ? t.tones[0] : body);
    g.fill(p.light, mix(crown, body, Math.min(0.86, 0.3 + (row - 3) * 0.12)));
  }
}

/** what stands in front of the hill: spruces, boulders, bushes, a television crew. All of it lower than the profile */
function foreground(k: HillKit, form: SceneryStyle, seed: number): void {
  const { g, pal, geo } = k;
  const r: Rng = makeRng(seed, 61);
  const winter = k.season === 'winter';
  const back = backGround(k);
  // the trees in front stay a step calmer than the snow of the hill: the eye belongs to the jumper
  const t: TreeTones = { ...trees(pal, k.season), ...(winter ? { snow: [pal.snow[1]!, pal.snow[2]!] as const } : {}) };
  const snow = winter ? ([pal.snow[2]!, pal.snow[3]!] as const) : undefined;
  const roof = (x: number): number => (x < geo.edge + 2 ? back(x) - (free(x) ? 8 : -2) : hillFoot(k, x) + 2);
  type Thing = { y: number; draw: () => void };
  const things: Thing[] = [];
  const free = (x: number): boolean => x < geo.edge && k.build.inrun !== 'slope';
  const leaves = form.leaves;
  const level = (x: number): number => (x < geo.edge ? back(x) : hillFoot(k, x));
  const put = (x: number, y: number, half: number, draw: () => void): void => {
    const tilt = clamp((level(x + 9) - level(x - 9)) / 18, -0.2, 0.75);
    things.push({ y, draw: () => {
      seat(k, x, y, half, tilt, false);
      draw();
      seat(k, x, y, half, tilt, true);
    } });
  };
  lowerWood(k, t, seed);
  // groups of trees, larger towards the viewer
  for (let x = -6; x < geo.w; ) {
    const len = r.range(60, 170);
    for (let q = x; q < x + len; q += r.range(6, 15)) {
      if (q > geo.edge - 92 && q < geo.edge + 6) continue;
      const deep = 12 + Math.pow(r.next(), 0.7) * 96;
      const h = (22 + deep * 0.36) * r.range(0.8, 1.2);
      const y = Math.max(roof(q) + deep, roof(q) + h * (free(q) ? 0.55 : 1.02) + 5);
      if (y - h * 0.4 > geo.h) continue;
      const qx = q;
      if (leaves && r.next() < leaves.front) put(qx, y, h * 0.26, () => leafTree(k, form, qx, y, h * 1.05));
      else put(qx, y, h * 0.36, () => spruce(g, r, t, qx, y, h));
    }
    x += len + r.range(18, 52);
  }
  for (let x = r.range(6, 40); x < geo.w; x += r.range(44, 120)) {
    const w = r.range(14, 34);
    const y = roof(x) + w * 0.7 + r.range(6, 60);
    const qx = x;
    put(qx + w * 0.2, y, w * 0.8, () => {
      rock(g, r, pal.rock, qx, y, w, w * r.range(0.5, 0.68), snow);
      rock(g, r, pal.rock, qx + w * 0.56, y + 2, w * 0.5, w * 0.3, snow);
      if (!winter) for (let i = 0; i < 5; i++) tuft(g, r, pal.ground[i % 2 ? 3 : 4]!, qx + w * r.range(-0.7, 0.9), y + 2.5, w * 0.2);
    });
    if (r.next() < 0.7) things.push({ y: y + 1, draw: () => lumps(g, r, winter ? [pal.bush[0]!, pal.bush[1]!, pal.bush[2]!, pal.snow[3]!] : pal.bush, qx - w * 0.9, y + 3, w * 0.9, w * 0.42) });
  }
  // the television crew on a platform beside the run-out
  const cx = flatFrom(k, 14) + 36;
  const cy = Math.min(geo.h - 5, hillFoot(k, cx) + 24);
  things.push({ y: cy + 30, draw: () => crew(k, cx, cy) });
  things.sort((a, b) => a.y - b.y);
  for (const e of things) e.draw();
}

function crew(k: HillKit, x: number, y: number): void {
  const { g, pal } = k;
  g.rect(x - 26, y, 60, 2.2, pal.wood[2]!);
  g.rect(x - 26, y, 60, 0.7, pal.wood[4]!);
  const legs = new Path();
  for (let q = x - 24; q <= x + 33; q += 9.4) legs.move(q, y + 2).line(q, y + 40);
  g.stroke(legs, pal.wood[0]!, 1.2);
  [[-14, pal.blue], [8, pal.red], [25, pal.blue]].forEach(([dx, c], i) => {
    const q = x + (dx as number);
    person(g, q, y, 10.5, c as string, i === 1 ? pal.white : pal.ink, '#dba883', '#24304a', 'fore');
    g.line([[q + 5, y], [q + 6.4, y - 7.4], [q + 8, y]], pal.steel[0]!, 0.5);
    g.rect(q + 4, y - 9.8, 6, 2.8, pal.steel[0]!);
    g.poly([[q + 4, y - 9.4], [q + 1.8, y - 10], [q + 1.8, y - 7], [q + 4, y - 7.6]], pal.steel[1]!);
  });
}


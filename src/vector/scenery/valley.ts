// The planes between the mountains and the hill: the far ranges, the folds of the valley, open water with its islands and the
// town on the near slope. What stands where comes from the style (styles.ts). Pure and deterministic.
import { clamp, sample } from '../curve';
import type { SeasonId } from '../light/styles';
import { Path, vertical, type Pt } from '../path';
import { makeRng, makeWave } from '../rng';
import type { Paint } from '../types';
import { bareTree, broadleaf, crown, roundtops, treetops, wood, type TreeTones } from './flora';
import { cabin, cityBlocks, farm, fronts, minka, type HouseKind } from './homes';
import type { Kit, LandmarkId } from './kit';
import { church, ferry, landmark } from './landmarks';
import { fells, range, volcano, waterfall, type RidgePoint } from './mountains';
import type { SceneryPalette } from './palette';
import type { Fold, SceneryStyle, Water } from './styles';
import { alpha, mix } from './tint';
import { house } from './town';

/** the small deviations of a hill within its style: the ridge turned round, moved along and a little higher or lower */
export function vary(ridge: readonly RidgePoint[], seed: number): RidgePoint[] {
  const s = ((seed % 100) + 100) % 100;
  const shift = ((s % 5) * 0.03) * (s % 3 === 1 ? -1 : 1);
  const turned = s % 2 ? ridge.map(([x, h]) => [1 - x, h] as const).reverse() : ridge;
  const grow = 1 + ((s % 7) - 3) * (s % 10 ? 0.022 : 0);
  return turned.map(([x, h]) => [x + (s % 10 ? shift : 0), h * grow] as const);
}

export function mountains(k: Kit, style: SceneryStyle, seed: number, w: number, bottom: number, h: number, base: number): void {
  const { g, pal } = k;
  const winter = k.season === 'winter';
  const air = pal.sky[2];
  const tones = { rock: pal.massif, snow: pal.snow, belt: [mix(pal.forest[1]!, air, 0.26), mix(pal.forest[2]!, air, 0.3)] as const, air };
  const open = winter ? ([mix(pal.snow[1]!, pal.snow[2]!, 0.35), pal.snow[2]!, pal.snow[4]!] as const) : ([pal.meadow[0]!, pal.meadow[1]!, pal.meadow[2]!] as const);
  style.mountains.forEach((m, i) => {
    const r = makeRng(seed, 5 + i);
    if (m.kind === 'range') {
      const ridge = vary(m.ridge, seed);
      range(g, r, tones, ridge, w, h, base, { haze: m.haze, winter, belt: m.belt ? m.belt[winter ? 0 : 1] : 0, detail: !!m.detail });
      // (in winter the falls are ice and lie under the snow)
      for (const u of winter ? [] : (m.falls ?? [])) {
        const at = (seed % 2 ? 1 - u : u) * w;
        const high = h * 0.42;
        waterfall(g, at, base - high, high, [mix(pal.snow[2]!, air, 0.2), mix(pal.white, air, 0.1)]);
      }
    } else if (m.kind === 'fells') fells(g, r, open, [mix(pal.forest[1]!, air, 0.12), mix(pal.forest[2]!, air, 0.14)], air, vary(m.ridge, seed), w, h, base, { haze: m.haze, wooded: m.wooded, belt: m.belt ?? 0 });
    else volcano(g, tones, w * (seed % 2 ? 1 - m.at : m.at), w * m.half, h * m.high, base, winter);
  });
  g.rect(0, base - 0.5, w, bottom - base + 1, mix(pal.massif[2]!, air, 0.4));
}

/** one fold of the valley: a closed crest of tree tops, below it the wood sinks into the mist; or open ground with clumps */
export function fold(k: Kit, seed: number, salt: number, w: number, h: number, base: number, f: Fold): void {
  const { g, pal, r } = k;
  const winter = k.season === 'winter';
  const wave = makeWave(seed, salt);
  const top = (x: number): number => base - f.swell * (0.85 * wave(x, f.long) + 0.2 * wave(x + 90, f.long * 0.42));
  const air = (c: string, more = 0): string => mix(c, pal.sky[2], Math.min(0.9, f.air + more));
  const lowest = base + f.swell + 4;
  const mist = (c: string): Paint => vertical(base - f.swell - f.tree, lowest + 26, [0, air(c)], [0.45, air(c, 0.04)], [1, air(c, 0.24)]);
  const below = (y: (x: number) => number): Pt[] => [...sample(y, -6, w + 6, 5), [w + 6, h], [-6, h]];
  if (f.cover === 'open') {
    // an open slope: a lit crest, long shaded folds, clumps of trees and a hedge of wood along the top
    const tone = winter ? [mix(pal.snow[1]!, pal.snow[2]!, 0.6), pal.snow[2]!, pal.snow[3]!] : [pal.meadow[1]!, pal.meadow[2]!, pal.meadow[3]!];
    const far = treetops(r, (x) => top(x) + 1, -6, w + 6, f.tree * 0.9);
    g.fill(far.body, mist(pal.forest[1]!));
    g.fill(far.light, mist(pal.forest[2]!));
    g.poly(below(top), mist(tone[2]!));
    g.poly(below((x) => top(x) + 7 + 5 * wave(x + 40, 90)), mist(tone[1]!));
    g.poly(below((x) => top(x) + 19 + 7 * wave(x + 160, 130)), mist(tone[0]!));
    for (let i = 0, n = Math.round(w / 46); i < n; i++) {
      const x = ((i + r.range(0.1, 0.9)) * w) / n;
      const half = r.range(9, 24);
      const y = top(x) + r.range(7, 24);
      const line = (q: number): number => y + (top(q) - top(x)) * 0.8;
      const t = treetops(r, line, x - half, x + half, f.tree);
      g.fill(t.body, mist(pal.forest[1]!));
      g.fill(t.light, mist(pal.forest[2]!));
    }
    return;
  }
  const leafy = f.cover === 'leaf';
  const leaf = pal.leaf[k.season];
  const [dark, body, light] = leafy ? [mix(pal.forest[1]!, leaf[0]!, 0.6), mix(pal.forest[1]!, leaf[1]!, 0.55), mix(pal.forest[2]!, leaf[2]!, 0.62)] : [pal.forest[2]!, pal.forest[1]!, pal.forest[2]!];
  // two rows of tops: the one behind a step lighter, so the crest reads as a wood and not as a saw
  const back = treetops(r, (x) => top(x) - f.tree * 0.34, -6, w + 6, f.tree);
  g.poly(below((x) => top(x) - f.tree * 0.2), mist(leafy ? body : dark));
  g.fill(back.body, mist(leafy ? pal.forest[1]! : dark));
  const tops = leafy ? roundtops : treetops;
  const front = tops(r, top, -6, w + 6, f.tree);
  g.poly(below((x) => top(x) + f.tree * 0.1), mist(body));
  g.fill(front.body, mist(body));
  g.fill(front.light, mist(light));
  // further down a few more rows, one tone apart: a closed wood seen from above
  for (let row = 1; row <= 3; row++) {
    const t = (row % 2 ? tops : treetops)(r, (x) => top(x) + row * f.tree * 0.8, -6, w + 6, f.tree);
    g.fill(t.light, mist(mix(body, light, 0.62 - row * 0.14)));
  }
}

/** open water from its far shore down: the sky in it, long glints, islands with their reflections */
export function water(k: Kit, a: Water, w: number, h: number, shore: number): void {
  const { g, pal, r } = k;
  const [deep, body, light, glint] = pal.water;
  g.rect(-6, shore, w + 12, h - shore, vertical(shore, shore + 74, [0, mix(light, pal.sky[3], 0.25)], [0.2, light], [0.55, body], [1, deep]));
  // the far shore in the water
  const dark = new Path();
  for (let x = -6; x < w; x += r.range(9, 22)) dark.rect(x, shore, r.range(8, 20), r.range(1.6, 5));
  g.fill(dark, alpha(mix(pal.forest[1]!, deep, 0.4), 0.42));
  g.rect(-6, shore - 0.6, w + 12, 1.1, mix(pal.sky[3], light, 0.3));
  const glints = new Path();
  const shades = new Path();
  for (let i = 0, n = Math.round(w / 5); i < n; i++) {
    const d = Math.pow(r.next(), 1.3) * Math.min(90, h - shore - 4) + 3;
    const len = (4 + d * 0.42) * r.range(0.5, 1.3);
    const x = r.range(-6, w);
    (i % 3 ? glints : shades).poly([[x, shore + d], [x + len * 0.5, shore + d - 0.22 - d * 0.004], [x + len, shore + d], [x + len * 0.5, shore + d + 0.22 + d * 0.006]]);
  }
  g.fill(shades, alpha(deep, 0.4));
  g.fill(glints, alpha(glint, 0.55));
  const winter = k.season === 'winter';
  for (const [u, down, wide, tree] of a.islands) {
    const x = w * u;
    const y = shore + down;
    const half = wide / 2;
    // the reflection, torn into bands
    const ref = new Path();
    for (let i = 0; i < 6; i++) {
      const s = half * (0.92 - i * 0.12) * r.range(0.86, 1.08);
      ref.rect(x - s + r.range(-3, 3), y + 0.8 + i * tree * 0.2, s * 2, tree * 0.13);
    }
    g.fill(ref, alpha(mix(pal.forest[0]!, deep, 0.3), 0.62));
    const land = (lift: number): Path => new Path().move(x - half, y + 0.8).cubic(x - half * 0.6, y - 2.4 * lift, x + half * 0.5, y - 3.4 * lift, x + half, y + 0.8).close();
    g.fill(land(1), winter ? pal.snow[3]! : pal.meadow[3]!);
    const line = (q: number): number => y - 1 - 1.6 * Math.cos(((q - x) / half) * 1.4);
    const back = treetops(r, line, x - half * 0.72, x + half * 0.66, tree);
    g.fill(back.body, mix(pal.forest[1]!, pal.sky[2], 0.12));
    const front = treetops(r, (q) => line(q) + 1.1, x - half * 0.8, x + half * 0.58, tree * 0.9);
    g.fill(front.body, pal.forest[1]!);
    g.fill(front.light, pal.forest[3]!);
  }
  if (a.ferry) ferry(k, w * a.ferry[0], shore + a.ferry[1], a.ferry[2]);
}

/** the church on the island of the emerald lake */
export function islandChurch(k: Kit, a: Water, w: number, shore: number): void {
  const [u, down] = a.islands[0]!;
  church(k, w * u - 3, shore + down - 1.6, 21, 'spire', k.pal.wall, k.pal.roof);
}

/** `back` = air over them, `frost` = snow on the branches; the closed woods behind the hill go without, to stay calm and dark */
export const trees = (pal: SceneryPalette, season: SeasonId, back = 0, frost = 1): TreeTones => {
  const c = (x: string): string => (back ? mix(x, pal.sky[2], back) : x);
  return { tones: pal.spruce.map(c) as unknown as TreeTones['tones'], trunk: c(pal.trunk), ...(season === 'winter' && frost ? { snow: [c(pal.snow[2]!), c(pal.snow[4]!)] as const } : {}) };
};

/** a closed wood with broad-leaved heads in it, `share` of the row */
export function mixedWood(k: Kit, style: SceneryStyle, y: (x: number) => number, x0: number, x1: number, h: number, air: number, frost = 0): void {
  const { g, pal, r } = k;
  wood(g, r, trees(pal, k.season, air, frost), y, x0, x1, h, 0.42);
  // in winter their bare heads are lost in the wood
  const share = k.season === 'winter' ? 0 : (style.leaves?.back ?? 0);
  if (!share) return;
  const tones = pal.leaf[k.season].slice(0, 3).map((c) => mix(mix(c, pal.forest[1]!, 0.12), pal.sky[2], air));
  for (let x = x0 + h * r.next(); x < x1; x += (h * r.range(0.35, 0.95)) / share) {
    const s = h * r.range(0.32, 0.44);
    crown(g, r, tones, x, y(x) + s * 0.5, s, s * r.range(1.9, 2.3), style.leaves!.kind, false);
  }
}

/**
 * the rows of a village, front to back: how far down the slope, size of a house, share of the width, distance between the houses
 * in their own widths. Only the front row is closed; behind it a few houses stand apart among trees, higher up only one or two.
 */
const ROWS: readonly (readonly [up: number, size: number, share: number, gap: number])[] = [[12, 27, 0.86, 1.02], [-1, 20, 0.92, 2.3], [-11, 14, 0.8, 3.6]];

function home(k: Kit, kind: HouseKind, x: number, y: number, w: number): void {
  const paint = k.pal.paint[k.r.int(0, k.pal.paint.length - 1)]!;
  switch (kind) {
    case 'cabin':
      return cabin(k, x, y, w, paint, false);
    case 'framed':
      return cabin(k, x, y, w, k.pal.paint[k.r.next() < 0.75 ? 0 : 1]!, true);
    case 'farm':
      return farm(k, x, y, w * 1.12);
    case 'minka':
      return minka(k, x, y, w * 1.05);
    default:
      return house(k, x, y, w, kind);
  }
}

/** how much of the houses stays in sight over the stands, and the highest hillock a town may stand on */
const OVER_STANDS = 5;
const MAX_LIFT = 44;

/** the town on the lower slope: `cover` = the upper edge of what stands in front of a stretch of it when the camera is on the
 * run-out; where that would hide the houses, the town climbs onto a rise. One closed cluster in rows that climb to its landmark, the wood right behind and in front of it */
export function town(k: Kit, style: SceneryStyle, seed: number, w: number, h: number, base: number, over: LandmarkId | undefined, cover: (x0: number, x1: number) => number = () => Infinity): void {
  const { g, pal, r } = k;
  const winter = k.season === 'winter';
  const wave = makeWave(seed, 41);
  const t = style.town;
  const move = seed % 10 ? (((seed * 7) % 9) - 4) * 0.012 : 0;
  const places = t.at.map(([u, wide, mark]) => [w * (u + move), wide, mark] as const);
  /** between the towns the slope sinks and leaves the water open */
  const dip = (x: number): number => {
    if (!style.water) return 0;
    const near = Math.min(...places.map(([cx, wide]) => (Math.abs(x - cx) - wide * 0.56) / 46));
    const q = clamp(near, 0, 1);
    return 40 * q * q * (3 - 2 * q);
  };
  const flat = (x: number): number => base - 5 * wave(x, 150) - 1.5 * wave(x, 47);
  // (the feet of the front row are 12 px under the middle of the town)
  const lifts = places.map(([cx, wide]) => clamp(flat(cx) + 12 + OVER_STANDS - cover(cx - wide * 0.4, cx + wide * 0.4), 0, MAX_LIFT));
  const rise = (x: number): number => Math.max(0, ...places.map(([cx, wide], i) => {
    const q = clamp(1 - (Math.abs(x - cx) - wide * 0.5) / 70, 0, 1);
    return lifts[i]! * q * q * (3 - 2 * q);
  }));
  const y = (x: number): number => flat(x) + dip(x) - rise(x);
  const frost = style.frost ? 1 : 0;
  mixedWood(k, style, (x) => y(x) - 15, -8, w + 8, 21, 0.2, frost);
  mixedWood(k, style, (x) => y(x) - 6, -8, w + 8, 23, 0.12, frost);
  const tone = winter ? [mix(pal.snow[1]!, pal.snow[2]!, 0.5), mix(pal.snow[2]!, pal.snow[3]!, 0.3)] : [pal.meadow[1]!, pal.meadow[2]!];
  g.poly([...sample((x) => y(x) - 9, -8, w + 8, 6), [w + 8, h], [-8, h]], mix(pal.spruce[0]!, pal.sky[2], 0.14));
  // the wood has no gap between the towns: the open slope is drawn only where houses stand
  mixedWood(k, style, (x) => y(x) + 4, -8, w + 8, 23, 0.13, frost);
  mixedWood(k, style, (x) => y(x) + 14, -8, w + 8, 24, 0.12, frost);
  const mark = over ?? t.landmark;
  const weight = t.homes.reduce((a, [, q]) => a + q, 0);
  const pick = (): HouseKind => {
    let v = r.next() * weight;
    for (const [kind, q] of t.homes) if ((v -= q) <= 0) return kind;
    return t.homes[0]![0];
  };
  for (const [cx, wide, main] of places) {
    const cy = y(cx);
    // the open slope the houses stand on
    const half = wide * 0.62;
    const lawn = (pts: readonly Pt[], c: string): void => g.fill(new Path().smooth(pts).line(cx + half, cy + 40 + MAX_LIFT).line(cx - half, cy + 40 + MAX_LIFT).close(), c);
    lawn([[cx - half, cy + 14], [cx - half * 0.7, cy - 5], [cx - half * 0.2, cy - 15], [cx + half * 0.35, cy - 14], [cx + half * 0.8, cy - 3], [cx + half, cy + 14]], tone[1]!);
    lawn([[cx - half * 0.9, cy + 12], [cx - half * 0.2, cy + 1], [cx + half * 0.5, cy + 6], [cx + half, cy + 16]], tone[0]!);
    const scale = t.scale ?? 1;
    if (t.form === 'city') {
      cityBlocks(k, cx - wide * 0.46, cx + wide * 0.46, cy + 4, 62, 0.2);
      cityBlocks(k, cx - wide * 0.52, cx + wide * 0.52, cy + 13, 40, 0.06);
      if (main) landmark(k, mark, cx - wide * 0.16, cy + 16, t.tall);
      fronts(k, cx - wide * 0.5, cx - wide * 0.26, cy + 19, 19);
      fronts(k, cx - wide * 0.06, cx + wide * 0.5, cy + 19, 18);
      continue;
    }
    if (t.form === 'fronts') {
      // the old town is one closed row along the river; behind it only a few roofs climb the slope
      fronts(k, cx - wide * 0.34, cx - wide * 0.12, cy + 3, 20);
      fronts(k, cx + wide * 0.16, cx + wide * 0.36, cy + 2, 20);
      if (main) {
        landmark(k, mark, cx + wide * 0.06, cy + 9, t.tall);
        landmark(k, mark, cx - wide * 0.24, cy + 7, t.tall * 0.8);
      }
      fronts(k, cx - wide * 0.5, cx + wide * 0.5, cy + 15, 27);
      continue;
    }
    // only as many rows as the place has room for, and every style may ask for fewer
    const rows = ROWS.slice(0, t.rows ?? (wide > 110 ? 3 : 2));
    for (let row = rows.length - 1; row >= 0; row--) {
      const [up, size0, share, gap] = rows[row]!;
      if (row === 0 && main) landmark(k, mark, cx + wide * 0.05, cy + 4, t.tall);
      const size = size0 * scale;
      const step = size * gap;
      const n = Math.max(row ? 1 : 2, Math.round((wide * share) / step));
      const loose = row ? step * 0.2 : 1.4;
      for (let i = 0; i < n; i++) {
        const x = cx + (i - (n - 1) / 2) * step + (row === 1 ? step * 0.3 : 0) + r.range(-loose, loose);
        // the open ground bends down towards its ends
        const drop = Math.pow(Math.abs(x - cx) / (wide * 0.62), 2) * 9;
        home(k, pick(), x, cy + up + (row ? drop : 0) + r.range(-0.8, 0.8) * (row ? 2 : 1), size * r.range(0.9, 1.12));
      }
      // a clump of trees between the houses that stand apart
      if (!row) continue;
      for (let i = 0; i <= n; i++) {
        const x = cx + (i - n / 2) * step + (row === 1 ? step * 0.3 : 0) + r.range(-2, 2);
        const drop = Math.pow(Math.abs(x - cx) / (wide * 0.62), 2) * 9;
        const at = (q: number): number => cy + up + drop + 1.5 + Math.abs(q - x) * 0.06;
        if (style.leaves && r.next() < 0.5) leafTree(k, style, x, at(x), size * r.range(0.85, 1.1));
        else wood(g, r, trees(pal, k.season, 0.06, frost), at, x - size * 0.34, x + size * 0.34, size * 0.95, 0.4);
      }
    }
  }
  // the wood closes under the town, darker and larger towards the hill
  const line = (x: number): number => y(x) + 4 * wave(x + 200, 90);
  for (const [d, size, air] of [[25, 24, 0.12], [37, 27, 0.08], [51, 31, 0.04], [68, 35, 0]] as const) {
    g.poly([...sample((x) => line(x) + d - size * 0.4, -8, w + 8, 6), [w + 8, h], [-8, h]], mix(pal.spruce[0]!, pal.sky[2], air));
    mixedWood(k, style, (x) => line(x) + d, -8, w + 8, size, air, frost && d < 40 ? 1 : 0);
  }
  deepWood(k, (x) => line(x) + 84, w, h, 35);
}

/** the wood goes on below its last row of whole trees, to the bottom of the picture: only tops, calmer with every row. No row of
 * trees may end over an empty field, or it hangs in the air */
export function deepWood(k: Kit, line: (x: number) => number, w: number, h: number, size: number): void {
  const { g, pal, r } = k;
  const [shade, body, light] = pal.spruce as readonly [string, string, string, string];
  for (let row = 0; row < 40; row++) {
    const y = (x: number): number => line(x) + row * size * 0.46;
    let high = Infinity;
    for (let x = 0; x <= w; x += 20) high = Math.min(high, y(x));
    if (high - size > h) break;
    const t = treetops(r, y, -8, w + 8, size * 1.1);
    const calm = Math.min(0.8, 0.1 + row * 0.14);
    g.fill(t.body, row % 2 ? shade : mix(shade, body, 0.4 * (1 - calm)));
    g.fill(t.light, mix(mix(body, light, 0.35), shade, calm));
  }
}

/** a broad-leaved tree of the style: green or in blossom in summer, bare under snow in winter */
export function leafTree(k: Kit, style: SceneryStyle, x: number, y: number, h: number): void {
  const kind = style.leaves?.kind ?? 'round';
  if (k.season === 'winter') bareTree(k.g, k.r, k.pal.bark, k.pal.leaf.winter[1]!, k.pal.snow[3], x, y, h, kind);
  else broadleaf(k.g, k.r, k.pal.leaf.summer, k.pal.bark, x, y, h, kind);
}

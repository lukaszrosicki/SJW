// G10 in its stage-2 form — the terrain around the hill (W0) is not a bare field: groups of green snowy firs in three depth
// rows, low-poly rocks with snow caps and soft drifts. Sizes in metres of the world (a fir 9–17 m). No crown ever reaches above
// the profile + CLEAR at its column (the jumper's line stays clear); the layer is behind the hill, so the structure covers
// whatever stands behind it. Deterministic: its own random streams.
import { Painter, Path, vertical, type Pt } from '../path';
import { makeRng } from '../rng';
import { clamp, span } from '../curve';
import type { LandscapeTones } from '../landscape/palette';
import { paintSnowFirs, snowFir } from '../landscape/trees';
import { Chunks } from '../landscape/util';
import type { HillGeometry } from './adapter';
import { builderCurves } from './builder';
import type { HillTones } from './palette';

/** a crown stays at least this far below the profile, px */
export const DECOR_CLEAR = 12;

export interface DecorTree {
  x: number;
  y: number;
  h: number;
  row: number;
}

/** the highest row a crown may reach at x */
export const decorRoof = (geo: HillGeometry, x: number): number => (x >= geo.start && x <= geo.end ? geo.profile(x) + DECOR_CLEAR : -Infinity);

export function decorTrees(geo: HillGeometry, seed: number, density: number): DecorTree[] {
  const out: DecorTree[] = [];
  if (density <= 0) return out;
  const rng = makeRng(seed, 901);
  const top = builderCurves(geo).terrainTop;
  const rows = [
    { depth: [4, 26], size: [9, 13] },
    { depth: [36, 80], size: [11, 15] },
    { depth: [95, 170], size: [13, 17] },
  ];
  rows.forEach((r, row) => {
    for (let gx = rng.range(-40, 40); gx < geo.w + 40; gx += rng.range(70, 150) / density) {
      const n = rng.int(2, 7);
      const y0 = top(gx) + rng.range(r.depth[0]!, r.depth[1]!);
      for (let k = 0; k < n; k++) {
        const hh = clamp(geo.px(rng.range(r.size[0]!, r.size[1]!)), 10, 46);
        const x = gx + k * hh * rng.range(0.32, 0.5);
        const y = Math.max(y0 + rng.range(-3, 4), top(x) + 4);
        if (y > geo.h + 6) continue;
        const roof = Math.max(...span(x - hh * 0.3, x + hh * 0.3, 2).map((px) => decorRoof(geo, px)));
        if (y - hh < roof) continue;
        out.push({ x, y, h: hh, row });
      }
    }
  });
  return out;
}

function rock(g: Painter, t: HillTones, x: number, y: number, s: number, j: (v: number) => number): void {
  const a: Pt = [x - j(s), y];
  const b: Pt = [x - j(s * 0.5), y - j(s * 0.6)];
  const c: Pt = [x + j(s * 0.15), y - j(s * 0.8)];
  const d: Pt = [x + j(s * 0.75), y - j(s * 0.4)];
  const e: Pt = [x + j(s), y];
  const m: Pt = [x + s * 0.1, y - s * 0.25];
  g.poly([a, b, c, m], t.concrete.lit);
  g.poly([c, d, e, m], t.concrete.face);
  g.poly([a, m, e], t.concrete.dark);
  g.fill(new Path().move(b[0] - s * 0.1, b[1] + s * 0.12).cubic(b[0], b[1] - s * 0.3, c[0] - s * 0.2, c[1] - s * 0.3, c[0] + s * 0.1, c[1] - s * 0.1).cubic(c[0] + s * 0.4, c[1], d[0], d[1] - s * 0.15, d[0] + s * 0.1, d[1] + s * 0.1).line(c[0], c[1] + s * 0.3).close(), t.terrain.lit);
  g.fill(new Path().move(x - s * 1.4, y + s * 0.25).cubic(x - s * 0.7, y - s * 0.2, x + s * 0.7, y - s * 0.2, x + s * 1.5, y + s * 0.25).close(), t.terrain.mid);
}

export function terrainDecor(g: Painter, land: LandscapeTones, t: HillTones, geo: HillGeometry, seed: number, density: number): void {
  const rng = makeRng(seed, 902);
  const top = builderCurves(geo).terrainTop;
  // drifts: long soft humps with a lit crest
  g.as('drift', () => {
    for (let depth = 18; depth < 200; depth += 46) {
      for (let x = rng.range(-80, 40); x < geo.w + 40; x += rng.range(140, 260)) {
        const len = rng.range(90, 190);
        const y = top(x + len / 2) + depth + rng.range(-6, 10);
        if (y > geo.h + 10) continue;
        const rise = rng.range(6, 14);
        const hump = new Path().move(x, y + rise).cubic(x + len * 0.25, y, x + len * 0.55, y - rise * 0.2, x + len, y + rise).close();
        g.fill(hump, vertical(y - rise * 0.2, y + rise, [0, t.terrain.lit], [1, t.terrain.mid]));
        g.fill(new Path().move(x + len * 0.55, y + rise * 0.1).cubic(x + len * 0.8, y + rise * 0.3, x + len * 0.92, y + rise * 0.7, x + len, y + rise).line(x + len * 0.6, y + rise).close(), t.terrain.shade);
      }
    }
  });
  // rocks between the tree rows
  g.as('rock', () => {
    for (let i = Math.round(geo.w / 220); i > 0; i--) {
      const x = rng.range(0, geo.w);
      const s = clamp(geo.px(rng.range(2.5, 5)), 6, 16);
      const y = top(x) + rng.range(14, 120);
      if (y > geo.h || y - s < decorRoof(geo, x)) continue;
      const own = makeRng(seed, 950 + i);
      rock(g, t, x, y, s, (v) => v * own.range(0.85, 1.15));
    }
  });
  const c = new Chunks();
  const trees = decorTrees(geo, seed, density);
  trees.forEach((tr, i) => snowFir(c, makeRng(seed, 1000 + i), tr.x, tr.y, tr.h, tr.row));
  paintSnowFirs(g, land, c, 3);
}

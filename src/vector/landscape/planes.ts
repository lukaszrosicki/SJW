// G03/G04 — the middle and near planes:
//   P2 ridges: three rolling forested ridges, back to front darker, each with a fringe of fir silhouettes along its crest and
//      a haze at its foot;
//   P3 valley: the far-shore forest strip, a snowy valley floor with one or more lakes (light far edge, darker deep water,
//      reflections, a snow rim) and dark clumps of trees on the fields;
//   P4 near forests and hills: two rolling snowy hills with patches of green snowy firs in staggered rows and a soft shadow
//      under every patch.
// All rows are relative to the plane's horizon row `hy` (frame.ts horizonOf), so the planes line up on screen.
import { Painter, Path, vertical } from '../path';
import { makeRng, makeWave } from '../rng';
import { clamp, sample, smooth01 } from '../curve';
import type { LandscapeTones, RidgeTones } from './palette';
import { flatFir, paintSnowFirs, snowFir } from './trees';
import { Chunks } from './util';

interface PlaneOpts {
  seed: number;
  w: number;
  h: number;
  hy: number;
  /** density of the trees, 1 = normal */
  forest: number;
}

const under = (top: Path, w: number, bottom: number): Path => top.line(w + 8, bottom).line(-8, bottom).close();

// ---------------------------------------------------------------- P2

function ridge(g: Painter, t: RidgeTones, o: PlaneOpts, salt: number, top: number, amp: number, period: number, tree: [number, number]): void {
  const wave = makeWave(o.seed, salt);
  const rng = makeRng(o.seed, salt);
  const crest = (x: number): number => top + amp * (0.7 * wave(x, period) + 0.3 * wave(x + 999, period / 2.7));
  const bottom = o.h + 4;
  g.as('ridge', () => g.fill(under(new Path().smooth(sample(crest, -8, o.w + 8, 8)), o.w, bottom), vertical(top - amp, top + amp + 46, [0, t.body], [0.55, t.body], [1, t.haze])));
  const c = new Chunks();
  for (let x = -6; x < o.w + 6; x += ((tree[0] + tree[1]) * 0.22 * rng.range(0.7, 1.3)) / o.forest) {
    const hh = rng.range(tree[0], tree[1]);
    flatFir(c, 'a', x, crest(x) + rng.range(0.5, 2.5), hh, hh * rng.range(0.5, 0.62));
    if (rng.next() < 0.55) flatFir(c, 'a', x + rng.range(-2, 2), crest(x) + hh * rng.range(0.7, 1.3), hh * 0.9, hh * 0.55);
  }
  g.as('ridge-trees', () => c.of('a').forEach((p) => g.fill(p, t.trees)));
}

export function ridgePlane(g: Painter, t: LandscapeTones, o: PlaneOpts): void {
  ridge(g, t.ridges[0], o, 301, o.hy + 2, 9, 150, [3, 5.5]);
  ridge(g, t.ridges[1], o, 302, o.hy + 12, 8, 120, [3.5, 6.5]);
  ridge(g, t.ridges[2], o, 303, o.hy + 22, 7, 100, [4, 7.5]);
}

// ---------------------------------------------------------------- P3

export function valleyPlane(g: Painter, t: LandscapeTones, o: PlaneOpts): void {
  const v = t.valley;
  const rng = makeRng(o.seed, 401);
  const wave = makeWave(o.seed, 401);
  const bottom = o.h + 4;
  // the far-shore forest strip
  const forestTop = (x: number): number => o.hy + 16 + 3 * wave(x, 90);
  g.as('valley-forest', () => g.fill(under(new Path().smooth(sample(forestTop, -8, o.w + 8, 8)), o.w, bottom), vertical(o.hy + 12, o.hy + 30, [0, v.shoreForest], [1, v.shoreForestDark])));
  const trees = new Chunks();
  for (let x = -6; x < o.w + 6; x += rng.range(1.6, 3) / o.forest) {
    const hh = rng.range(4, 7.5);
    flatFir(trees, 'a', x, forestTop(x) + rng.range(1, 3), hh, hh * 0.55);
  }
  g.as('valley-forest', () => trees.of('a').forEach((p) => g.fill(p, v.shoreForest)));
  // the valley floor: a snowy plain whose upper edge is the shore line
  const shore = o.hy + 26;
  const floorTop = (x: number): number => shore + 1.5 * wave(x + 300, 70);
  g.as('valley-snow', () => g.fill(under(new Path().smooth(sample(floorTop, -8, o.w + 8, 8)), o.w, bottom), vertical(shore, shore + 60, [0, v.snowMid], [0.25, v.snowLit], [1, v.snowMid])));
  // rolling fields: long soft shadow bands
  for (let i = 0; i < 3; i++) {
    const y0 = shore + 16 + i * 22;
    const band = (x: number): number => y0 + 5 * wave(x + i * 777, 160);
    g.as('valley-snow', () => g.poly([...sample(band, -8, o.w + 8, 10), ...sample((x) => band(x) + 3 + 3 * Math.max(0, wave(x + i * 311, 90)), -8, o.w + 8, 10).reverse()], v.snowShade));
  }
  // lakes: the far edge is the shore line, the near edge a long curve; light at the far edge, deep blue towards us
  const lakes = Math.max(1, Math.round(o.w / 650));
  for (let i = 0; i < lakes; i++) {
    const cx = ((i + rng.range(0.3, 0.7)) / lakes) * o.w;
    const len = rng.range(150, 280);
    const depth = rng.range(11, 20);
    const x0 = cx - len / 2;
    const x1 = cx + len / 2;
    const far = (x: number): number => shore + 0.5 + 0.8 * wave(x + 50, 30);
    const near = (x: number): number => {
      const k = clamp((x - x0) / len, 0, 1);
      return shore + depth * Math.pow(Math.sin(Math.PI * k), 0.6) * (0.85 + 0.15 * wave(x, 40));
    };
    const xs = sample(far, x0, x1, 4);
    const outline = new Path().open(xs).open(sample(near, x0, x1, 4).reverse()).close();
    g.as('lake', () => {
      // the snow rim on the near shore
      g.poly([...sample((x) => near(x) - 0.5, x0, x1, 4), ...sample((x) => near(x) + 2.2 * smooth01(Math.sin(Math.PI * clamp((x - x0) / len, 0, 1)) * 3), x0, x1, 4).reverse()], v.snowLit);
      g.fill(outline, vertical(shore, shore + depth, [0, v.lakeLit], [0.35, v.lake], [1, v.lakeDeep]));
      // reflections: thin light dashes
      const dash = new Path();
      for (let k = 0; k < 7; k++) {
        const y = shore + depth * rng.range(0.2, 0.75);
        const x = rng.range(x0 + len * 0.1, x1 - len * 0.25);
        const l = rng.range(10, 34);
        dash.rect(x, y, l, rng.range(0.6, 1.2));
      }
      g.fill(dash, v.lakeLit, outline);
    });
  }
  // dark clumps of trees on the fields
  const clumps = new Chunks();
  for (let x = rng.range(0, 60); x < o.w; x += rng.range(60, 150) / o.forest) {
    const y = shore + rng.range(10, 60);
    const n = rng.int(4, 11);
    for (let k = 0; k < n; k++) {
      const hh = rng.range(5, 9) * (1 + (y - shore) / 120);
      flatFir(clumps, 'a', x + k * hh * 0.42 + rng.range(-1, 1), y + rng.range(-1.5, 1.5), hh, hh * 0.55);
    }
  }
  g.as('valley-trees', () => clumps.of('a').forEach((p) => g.fill(p, v.clump)));
}

// ---------------------------------------------------------------- P4

export function nearForestPlane(g: Painter, t: LandscapeTones, o: PlaneOpts): void {
  const n = t.near;
  const bottom = o.h + 4;
  // rolling hills one below the other down to the bottom of the layer: on big hills the camera looks far down this plane,
  // so it must never end in a bare field; the nearer (lower) the band, the bigger its trees
  const bands: { salt: number; top: number; amp: number; period: number; tree: [number, number] }[] = [];
  for (let i = 0, top = o.hy + 44; top < o.h + 10; i++) {
    const k = Math.min(i, 5);
    bands.push({ salt: 501 + i, top, amp: 10 + k * 1.5, period: 170 + k * 25, tree: [9 + k * 4, 15 + k * 6] });
    top += 34 + k * 8;
  }
  for (let b = 0; b < bands.length; b++) {
    const B = bands[b]!;
    const wave = makeWave(o.seed, B.salt);
    const patch = makeWave(o.seed, B.salt + 50);
    const rng = makeRng(o.seed, B.salt);
    const crest = (x: number): number => B.top + B.amp * (0.7 * wave(x, B.period) + 0.3 * wave(x + 999, B.period / 2.3));
    g.as('near-hill', () => g.fill(under(new Path().smooth(sample(crest, -8, o.w + 8, 8)), o.w, bottom), vertical(B.top - B.amp, B.top + B.amp + 70, [0, n.hillLit], [0.3, n.hillMid], [1, n.hillShade])));
    // patches of forest where the patch noise is high: three staggered rows, the back row smallest, the trees spaced by their
    // own size, so a patch reads as one dense forest; a soft shadow on the snow under the front row
    const c = new Chunks();
    const shade = new Path();
    const rows = 3;
    for (let r = 0; r < rows; r++) {
      for (let x = -10 - r * 4; x < o.w + 10; ) {
        const p = patch(x + r * 37, 110 + b * 20);
        if (p < -0.15) {
          x += 5;
          continue;
        }
        const strength = smooth01((p + 0.15) / 0.4);
        const hh = rng.range(B.tree[0], B.tree[1]) * (0.82 + 0.12 * r) * (0.75 + 0.25 * strength);
        if (rng.next() < 0.35 + 0.65 * strength) {
          const base = crest(x) + 2 + r * B.tree[0] * 0.5 + rng.range(-1, 1.5);
          snowFir(c, rng, x + rng.range(-1.5, 1.5), base, hh, r);
          if (r === rows - 1) shade.rect(x - hh * 0.3, base - 1, hh * 0.6, 2 + 2 * strength);
        }
        x += (hh * rng.range(0.3, 0.46)) / o.forest;
      }
    }
    g.as('near-hill', () => g.fill(shade, n.hillShade));
    paintSnowFirs(g, t, c, rows);
  }
}

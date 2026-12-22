// The mountains as a picture, not as terrain. One long ridge: a few summits joined by broad, shallow saddles. From every summit a
// spur runs down to the valley and from every saddle a gully, so the faces between them take the light in turn: those that look
// left are lit, those that look right lie in the shade. A few ribs and bands of rock, a belt of forest at the foot. The ridges
// are set by hand (build.ts), only small deviations are drawn. No noise. Pure and deterministic.
import { Painter, Path, vertical, type Pt } from '../path';
import type { Rng } from '../rng';
import type { Paint } from '../types';
import { treetops } from './flora';
import { mix } from './tint';

/** a point of the ridge: along the picture 0..1, height over the foot 0..1; summits and saddles take turns, a saddle first and last */
export type RidgePoint = readonly [x: number, h: number];

export interface MountainTones {
  /** five tones, shade to light */
  rock: readonly string[];
  snow: readonly string[];
  /** the belt at the foot: shade and light */
  belt: readonly [string, string];
  air: string;
}

const on = (a: Pt, b: Pt, t: number): Pt => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];

/** the point of a polyline at share t of its rows (its rows only go down) */
function along(line: readonly Pt[], t: number): Pt {
  const y = line[0]![1] + (line[line.length - 1]![1] - line[0]![1]) * t;
  for (let i = 1; i < line.length; i++) {
    const a = line[i - 1]!;
    const b = line[i]!;
    if (y <= b[1] || i === line.length - 1) return on(a, b, (y - a[1]) / Math.max(0.001, b[1] - a[1]));
  }
  return line[line.length - 1]!;
}

export interface RangeLook {
  /** air over the range, 0..1 */
  haze: number;
  winter: boolean;
  /** top of the belt of forest, share of the height; 0 = none */
  belt: number;
  /** ribs and rock; off for a range far behind */
  detail: boolean;
}

/** one range: `w` × `h` px with its foot on row `base` */
export function range(g: Painter, r: Rng, t: MountainTones, ridge: readonly RidgePoint[], w: number, h: number, base: number, look: RangeLook): void {
  const air = (c: string, more = 0): Paint =>
    vertical(base - h, base, [0, mix(c, t.air, look.haze)], [0.5, mix(c, t.air, look.haze + more)], [1, mix(c, t.air, Math.min(0.92, look.haze + 0.42 + more))]);
  const nodes: Pt[] = ridge.map(([x, k]) => [x * w, base - h * k]);
  const gap = w / Math.max(1, ridge.length - 1);
  // the line from every node down to the foot: all lean the same way, each with its own bends
  const falls: Pt[][] = nodes.map(([x, y], i) => {
    const top = i % 2 === 1;
    const lean = gap * (top ? r.range(0.42, 0.62) : r.range(0.3, 0.46));
    const bend = gap * (top ? 0.13 : 0.07);
    const line: Pt[] = [[x, y]];
    for (const [q, s] of [[0.2, 1], [0.42, -0.5], [0.66, 0.9], [1, 0]] as const) line.push([x + lean * q + bend * s * r.range(0.7, 1.2), y + (base - y) * q]);
    return line;
  });
  // the crest: straight flights with one or two low steps between a summit and a saddle
  const crest: Pt[][] = [];
  for (let i = 0; i + 1 < nodes.length; i++) {
    const a = nodes[i]!;
    const b = nodes[i + 1]!;
    const d = Math.abs(b[1] - a[1]);
    const lift = Math.max(1.2, d * 0.16);
    const p = r.range(0.28, 0.4);
    const q = r.range(0.62, 0.74);
    crest.push([a, [on(a, b, p)[0], on(a, b, p)[1] - lift * r.range(-0.5, 1)], [on(a, b, q)[0], on(a, b, q)[1] + lift * r.range(-0.2, 1)], b]);
  }
  const face = (i: number): Path => new Path().poly([...crest[i]!, ...falls[i + 1]!.slice(1), ...[...falls[i]!].reverse().slice(0, -1)]);
  /** face i lies left of node i + 1: before a summit it looks left, to the light */
  const isLit = (i: number): boolean => i % 2 === 0;
  const snow = look.winter;
  const tone = { lit: snow ? t.snow[4]! : t.rock[3]!, shade: snow ? t.snow[1]! : t.rock[1]!, mid: snow ? t.snow[3]! : t.rock[4]!, rib: snow ? t.rock[3]! : t.rock[2]!, rock: snow ? t.rock[2]! : t.rock[0]!, fold: snow ? t.snow[2]! : t.rock[2]! };
  crest.forEach((_, i) => g.fill(face(i), air(isLit(i) ? tone.lit : tone.shade)));
  if (look.detail) {
    crest.forEach((c, i) => {
      const clip = face(i);
      const lit = isLit(i);
      const lean = (falls[i]![4]![0] - falls[i]![0]![0] + falls[i + 1]![4]![0] - falls[i + 1]![0]![0]) / 2;
      const wide = c[3]![0] - c[0]![0];
      // side spurs: each starts at the crest and falls to the valley like the large ones; one of its sides is a plane of its own
      const n = Math.max(1, Math.round(wide / (h * 0.34)));
      for (let s = 0; s < n; s++) {
        const u = (s + r.range(0.32, 0.68)) / n;
        const top = on(c[0]!, c[3]!, u);
        const drop = base - top[1];
        const len = r.range(0.42, 0.78);
        const fat = (wide / n) * r.range(0.3, 0.46);
        const bend = fat * r.range(0.25, 0.5);
        const at = (q: number, d = 0): Pt => [top[0] + lean * q * 0.85 + bend * Math.sin(q * 7) + d, top[1] + drop * q + 1.5];
        const side = lit ? 1 : -1;
        const plane: Pt[] = [at(0), at(len * 0.3), at(len * 0.62), at(len), at(len * 0.74, side * fat * 0.5), at(len * 0.8, side * fat * 0.95), at(len * 0.42, side * fat), at(len * 0.2, side * fat * 0.5)];
        g.poly(plane, air(lit ? tone.fold : tone.mid), clip);
        // bare rock in the steep upper part, a torn lower edge
        const rock: Pt[] = [at(0.02), at(len * 0.26), at(len * 0.44, side * fat * 0.12), at(len * 0.38, side * fat * 0.34), at(len * 0.52, side * fat * 0.56), at(len * 0.3, side * fat * 0.62), at(len * 0.16, side * fat * 0.3)];
        g.poly(lit ? rock : rock.map(([x, y]) => [x + fat * 0.42, y] as const), air(lit ? tone.rib : tone.rock), clip);
      }
    });
    // the steep shaded wall under every summit
    falls.forEach((f, i) => {
      if (i % 2 === 0 || i >= crest.length) return;
      const s = (base - f[0]![1]) * 0.3;
      const p = (q: number, d: number): Pt => [along(f, q)[0] + d * s, along(f, q)[1]];
      g.poly([p(0.03, 0.04), p(0.16, 0), p(0.34, 0.02), p(0.5, 0.08), p(0.4, 0.26), p(0.52, 0.44), p(0.3, 0.42), p(0.24, 0.66), p(0.13, 0.42)], air(tone.rock), face(i));
    });
    // the edge of the light along every spur of a summit
    falls.forEach((f, i) => {
      if (i % 2 === 0) return;
      const a = along(f, 0.02);
      g.poly([a, along(f, 0.2), along(f, 0.42), [along(f, 0.3)[0] - gap * 0.05, along(f, 0.3)[1]], [along(f, 0.14)[0] - gap * 0.035, along(f, 0.14)[1]]], air(snow ? t.snow[4]! : t.rock[4]!));
    });
  }
  if (look.belt <= 0) return;
  // the belt of forest: its upper edge climbs the spurs and leaves the gullies to the snow
  const hem: Pt[] = [];
  falls.forEach((f, i) => {
    const k = look.belt * (i % 2 ? r.range(0.98, 1.14) : r.range(0.52, 0.7));
    const y = base - h * k;
    hem.push([along(f, Math.max(0, Math.min(1, (y - f[0]![1]) / Math.max(1, base - f[0]![1]))))[0], y]);
  });
  const edge: Pt[] = [[-10, hem[0]![1]]];
  for (let i = 0; i + 1 < hem.length; i++) {
    const a = hem[i]!;
    const b = hem[i + 1]!;
    for (let q = 0; q < 1; q += r.range(3, 9) / Math.max(20, Math.abs(b[0] - a[0]))) edge.push([on(a, b, q)[0], on(a, b, q)[1] + h * r.range(-0.008, 0.012)]);
  }
  edge.push([w + 10, hem[hem.length - 1]![1]]);
  const belt = new Path().poly([...edge, [w + 10, base + 1], [-10, base + 1]]);
  const line = (x: number): number => {
    let i = 1;
    while (i < edge.length - 1 && edge[i]![0] < x) i++;
    const [a, b] = [edge[i - 1]!, edge[i]!];
    return on(a, b, Math.max(0, Math.min(1, (x - a[0]) / Math.max(0.01, b[0] - a[0]))))[1];
  };
  g.fill(treetops(r, (x) => line(x) + 0.8, -8, w + 8, h * 0.046).body, air(t.belt[0], 0.04));
  g.fill(belt, air(t.belt[0], 0.04));
  crest.forEach((_, i) => {
    if (isLit(i)) g.fill(face(i), air(t.belt[1], 0.04), belt);
  });
}

/** the height of a ridge at x (0..1 of the picture), its points joined by soft curves */
function soft(ridge: readonly RidgePoint[], u: number): number {
  let i = 1;
  while (i < ridge.length - 1 && ridge[i]![0] < u) i++;
  const [xa, ha] = ridge[i - 1]!;
  const [xb, hb] = ridge[i]!;
  const t = Math.max(0, Math.min(1, (u - xa) / (xb - xa)));
  return ha + (hb - ha) * t * t * (3 - 2 * t);
}

export interface FellLook {
  haze: number;
  /** what covers the mountain: bare snow or grass, or wood up to the crest */
  wooded: boolean;
  /** how high the wood climbs a bare one, share of the height; 0 = none */
  belt: number;
}

/** old, round mountains: domes with a soft shaded side, long folds down the slopes, wood below or all over */
export function fells(g: Painter, r: Rng, ground: readonly [shade: string, mid: string, light: string], woodTones: readonly [string, string], air: string, ridge: readonly RidgePoint[], w: number, h: number, base: number, look: FellLook): void {
  const y = (x: number): number => base - h * soft(ridge, x / w);
  const tone = (c: string, more = 0): Paint => vertical(base - h, base, [0, mix(c, air, look.haze)], [0.5, mix(c, air, look.haze + more)], [1, mix(c, air, Math.min(0.9, look.haze + 0.34 + more))]);
  const line: Pt[] = [];
  for (let x = -8; x <= w + 8; x += 5) line.push([x, y(x)]);
  const body = new Path().poly([...line, [w + 8, base + 1], [-8, base + 1]]);
  const [shade, mid, light] = look.wooded ? [woodTones[0], mix(woodTones[0], woodTones[1], 0.5), woodTones[1]] : ground;
  g.fill(body, tone(light));
  // the shaded side of every dome: from its top to the next saddle, its edge an easy curve
  ridge.forEach(([u, k], i) => {
    if (i % 2 === 0 || i + 1 >= ridge.length) return;
    const x = u * w;
    const next = ridge[i + 1]![0] * w;
    const gap = next - x;
    const top = base - h * k;
    const drop = base - top;
    const crest: Pt[] = [];
    for (let q = next; q > x; q -= 6) crest.push([q, y(q) - 1]);
    const fall = (d: number): Pt[] => [[x + d * gap, top - 1], [x + (0.1 + d) * gap, top + drop * 0.2], [x + (0.04 + d) * gap, top + drop * 0.42], [x + (0.2 + d) * gap, top + drop * 0.68], [x + (0.14 + d) * gap, base + 1]];
    g.fill(new Path().smooth(fall(0)).line(next + gap * 0.4, base + 1).open([...crest]).close(), tone(mid), body);
    g.fill(new Path().smooth(fall(0.24).map(([a, b]) => [a, b + drop * 0.05] as const)).line(next + gap * 0.3, base + 1).line(next, y(next) + drop * 0.12).close(), tone(shade), body);
    // one fold in the light
    const f = x - gap * r.range(0.3, 0.42);
    g.fill(new Path().smooth([[f, y(f) + drop * 0.12], [f + gap * 0.09, y(f) + drop * 0.34], [f + gap * 0.03, y(f) + drop * 0.6], [f + gap * 0.16, y(f) + drop * 0.62], [f + gap * 0.17, y(f) + drop * 0.32], [f, y(f) + drop * 0.12]]).close(), tone(mid), body);
  });
  if (look.wooded) {
    const tops = treetops(r, (x) => y(x) + 1, -6, w + 6, 4.4);
    g.fill(tops.body, tone(mix(woodTones[0], woodTones[1], 0.4)));
    // clearings
    for (let i = 0, n = Math.round(w / 105); i < n; i++) {
      const x = ((i + r.range(0.2, 0.8)) * w) / n;
      const q = y(x) + (base - y(x)) * r.range(0.24, 0.5);
      const s = r.range(9, 19);
      g.poly([[x - s, q + 1.6], [x - s * 0.4, q - 1.5], [x + s * 0.5, q - 1], [x + s, q + 1.8], [x + s * 0.2, q + 3.6], [x - s * 0.5, q + 3.2]], tone(ground[2], 0.05), body);
    }
  } else if (look.belt > 0) {
    for (const [k, c] of [[1, woodTones[1]], [0.7, woodTones[0]]] as const) {
      const hem = (x: number): number => base - Math.min(h * soft(ridge, x / w) * 0.86, h * look.belt * k * (0.8 + 0.34 * Math.sin(x / 31 + k * 5) + 0.16 * Math.sin(x / 12)));
      const edge: Pt[] = [];
      for (let x = -8; x <= w + 8; x += 5) edge.push([x, hem(x)]);
      const tops = treetops(r, hem, -6, w + 6, 4.6);
      g.poly([...edge, [w + 8, base + 1], [-8, base + 1]], tone(c));
      g.fill(tops.body, tone(c));
    }
  }
}

/** one great cone with hollow flanks: `x` its middle, `half` the half width of its foot */
export function volcano(g: Painter, t: MountainTones, x: number, half: number, h: number, base: number, winter: boolean): void {
  const air = (c: string): Paint => vertical(base - h, base, [0, c], [0.55, mix(c, t.air, 0.12)], [1, mix(c, t.air, 0.6)]);
  const lip = 0.085;
  /** the flank at height v: distance from the middle, share of the half width */
  const flank = (v: number): number => lip + (1 - lip) * Math.pow(1 - v, 2.1) * 0.86 + (1 - v) * 0.14 * (1 - lip);
  const side = (s: number, from = 1, to = 0): Pt[] => Array.from({ length: 19 }, (_, i) => from + ((to - from) * i) / 18).map((v) => [x + s * half * flank(v), base - h * v] as const);
  const rim: Pt[] = [[x - half * lip, base - h], [x - half * 0.045, base - h * 0.985], [x, base - h * 1.004], [x + half * 0.04, base - h * 0.98], [x + half * lip, base - h]];
  const body = new Path().poly([...side(-1).reverse(), ...rim, ...side(1)]);
  g.fill(body, air(t.rock[2]!));
  g.poly([rim[2]!, ...side(1), [x + half * 0.16, base], [x + half * 0.1, base - h * 0.36], [x + half * 0.03, base - h * 0.68]], air(t.rock[1]!), body);
  // the cap: long tongues that follow the flanks; in summer they are only paler scree
  const [capLit, capShade, capMid] = winter ? [t.snow[4]!, t.snow[1]!, t.snow[2]!] : [t.rock[3]!, t.rock[2]!, mix(t.rock[2]!, t.rock[3]!, 0.5)];
  const deep = winter ? 0.5 : 0.17;
  const n = 13;
  const tongues = (scale: number): Pt[] => {
    const out: Pt[] = [];
    for (let i = 0; i <= n * 2; i++) {
      const u = -1 + i / n;
      const v = i % 2 ? 1 - deep * scale * (0.72 + 0.36 * Math.abs(Math.sin(i * 2.7))) : 1 - deep * scale * (0.34 + 0.2 * Math.abs(Math.sin(i * 1.9)));
      out.push([x + u * half * flank(v) * 1.02, base - h * v]);
    }
    return out;
  };
  const cap = new Path().poly([...rim, ...tongues(1).reverse()]);
  g.fill(cap, air(capLit), body);
  g.poly([rim[2]!, rim[3]!, rim[4]!, [x + half * flank(0.45), base - h * 0.45], [x + half * 0.17, base - h * 0.5], [x + half * 0.05, base - h * 0.78]], air(capShade), cap);
  g.poly([rim[2]!, rim[3]!, [x + half * 0.1, base - h * 0.84], [x + half * 0.13, base - h * 0.62], [x + half * 0.05, base - h * 0.78]], air(capMid), cap);
}

/** a fall of water down a rock wall, from (x, y) `h` px deep */
export function waterfall(g: Painter, x: number, y: number, h: number, tones: readonly [string, string]): void {
  const w = h * 0.1;
  g.poly([[x - w * 0.5, y], [x + w * 0.4, y], [x + w * 0.9, y + h * 0.4], [x + w * 0.7, y + h * 0.42], [x + w * 1.7, y + h], [x - w * 0.5, y + h], [x + w * 0.05, y + h * 0.44], [x - w * 0.1, y + h * 0.42]], tones[0]);
  g.poly([[x - w * 0.3, y], [x + w * 0.1, y], [x + w * 0.4, y + h * 0.42], [x + w * 0.9, y + h], [x + w * 0.1, y + h], [x + w * 0.2, y + h * 0.44]], tones[1]);
}

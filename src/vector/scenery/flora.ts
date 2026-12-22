// Trees, bushes and rocks, drawn like an illustration: one silhouette, then the tones of the light from the upper left, snow
// last. Every kind is one path per tone, so a whole forest stays a short list of shapes. Pure and deterministic.
import { Painter, Path, type Pt } from '../path';
import type { Rng } from '../rng';

export interface TreeTones {
  /** silhouette (shade), body, light, highlight */
  tones: readonly [string, string, string, string];
  trunk: string;
  /** snow on the branches: shade and light; missing = none */
  snow?: readonly [string, string];
}

/** the paths of one or more spruces, one per tone */
interface Parts { trunk: Path; body: Path; mid: Path; light: Path; high: Path; snowA: Path; snowB: Path }
const parts = (): Parts => ({ trunk: new Path(), body: new Path(), mid: new Path(), light: new Path(), high: new Path(), snowA: new Path(), snowB: new Path() });

function paintParts(g: Painter, t: TreeTones, p: Parts): void {
  g.fill(p.trunk, t.trunk);
  g.fill(p.body, t.tones[0]);
  g.fill(p.mid, t.tones[1]);
  g.fill(p.light, t.tones[2]);
  g.fill(p.high, t.tones[3]);
  if (t.snow) {
    g.fill(p.snowA, t.snow[0]);
    g.fill(p.snowB, t.snow[1]);
  }
}

/** a spruce standing on (x, y), h px tall; `detail` 0 = silhouette and light, 1 = everything */
export function spruce(g: Painter, r: Rng, t: TreeTones, x: number, y: number, h: number, detail = 1): void {
  const p = parts();
  grow(p, r, t, x, y, h, detail);
  paintParts(g, t, p);
}

/**
 * a closed wood: spruces in a row, so close that they cover each other. They are painted in groups of three passes (every third
 * tree), which keeps a few hundred trees at a few dozen shapes.
 */
export function wood(g: Painter, r: Rng, t: TreeTones, y: (x: number) => number, x0: number, x1: number, h: number, gap = 0.44, detail = 0): void {
  const group = 12;
  for (let x = x0; x < x1; ) {
    const list: [number, number][] = [];
    for (let i = 0; i < group && x < x1; i++) {
      list.push([x, h * r.range(0.66, 1.16) * (r.next() < 0.14 ? 1.14 : 1)]);
      x += h * gap * r.range(0.7, 1.35);
    }
    for (let pass = 0; pass < 3; pass++) {
      const p = parts();
      list.forEach(([q, hh], i) => {
        if ((i * 2) % 3 === pass) grow(p, r, t, q, y(q) + pass * h * 0.035, hh, detail);
      });
      paintParts(g, t, p);
    }
  }
}

/** the far edge of a wood: small dense tree tops along a line, dark silhouettes with a lit left side; returns the outline */
export function treetops(r: Rng, y: (x: number) => number, x0: number, x1: number, h: number): { body: Path; light: Path } {
  const body = new Path();
  const light = new Path();
  for (let x = x0; x < x1; x += h * r.range(0.26, 0.52)) {
    const hh = h * r.range(0.66, 1.2) * (r.next() < 0.1 ? 1.2 : 1);
    const w = hh * r.range(0.29, 0.36);
    const foot = y(x) + h * 0.3;
    const top = foot - hh;
    const at = (u: number, v: number): Pt => [x + u * w, top + v * hh];
    body.poly([at(0, 0), at(0.6, 0.5), at(0.34, 0.5), at(1, 1), at(-1, 1), at(-0.34, 0.5), at(-0.6, 0.5)]);
    if (r.next() < 0.6) light.poly([at(0, 0.03), at(-0.6, 0.5), at(-0.34, 0.5), at(-0.86, 0.92), at(-0.16, 0.66)]);
  }
  return { body, light };
}

/** the far edge of a wood of broad-leaved trees: round heads along a line */
export function roundtops(r: Rng, y: (x: number) => number, x0: number, x1: number, h: number): { body: Path; light: Path } {
  const body = new Path();
  const light = new Path();
  for (let x = x0; x < x1; x += h * r.range(0.4, 0.75)) {
    const rad = h * r.range(0.36, 0.56);
    const cy = y(x) - rad * 0.25;
    body.circle(x, cy, rad);
    if (r.next() < 0.75) light.circle(x - rad * 0.24, cy - rad * 0.26, rad * 0.62);
  }
  return { body, light };
}

/** one spruce: a broad cone of three or four large skirts, one plane in the light and one in the shade, a heap of snow on each */
function grow(p: Parts, r: Rng, t: TreeTones, x: number, y: number, h: number, detail: number): void {
  const n = detail > 0 && h > 30 ? 4 : 3;
  const half = h * r.range(0.33, 0.4);
  const foot = y - h * 0.09;
  const topY = y - h;
  if (detail > 0) p.trunk.rect(x - h * 0.036, y - h * 0.13, h * 0.072, h * 0.135);
  for (let i = n - 1; i >= 0; i--) {
    const y1 = topY + (foot - topY) * Math.pow((i + 1) / n, 0.92);
    const y0 = topY + (foot - topY) * Math.pow(i / n, 0.92) - (i ? h * 0.1 : 0);
    const th = y1 - y0;
    const wide = half * Math.pow((i + 1) / n, 0.72);
    const wl = wide * r.range(0.94, 1.08);
    const wr = wide * r.range(0.94, 1.08);
    const at = (u: number, v: number): Pt => [x + (u < 0 ? u * wl : u * wr), y0 + v * th];
    const m = r.range(-0.1, 0.1);
    // the skirt: slightly hollow sides, hanging tips, two broad waves under it
    p.body.poly([at(0, 0), at(0.44, 0.52), at(1, 1.02), at(0.5, 0.94), at(m, 1.08), at(-0.5, 0.95), at(-1, 1.03), at(-0.44, 0.52)]);
    p.mid.poly([at(0, 0.02), at(-0.44, 0.53), at(-0.97, 1.01), at(-0.5, 0.92), at(m, 1.03), at(0.2, 0.6)]);
    p.light.poly([at(-0.1, 0.18), at(-0.44, 0.54), at(-0.95, 1), at(-0.5, 0.88), at(-0.26, 0.62)]);
    if (t.snow) {
      const full = r.range(0.84, 1);
      p.snowA.poly([at(0, i ? 0.08 : -0.03), at(-0.44 * full, 0.5), at(-0.94 * full, 0.97), at(-0.46, 0.78), at(-0.12, 0.62), at(0.2, 0.72), at(0.5 * full, 0.58), at(0.22, 0.26)]);
      p.snowB.poly([at(0, i ? 0.08 : -0.03), at(-0.44 * full, 0.5), at(-0.86 * full, 0.9), at(-0.42, 0.66), at(-0.06, 0.46)]);
    }
  }
}

export type LeafKind = 'round' | 'birch' | 'blossom';

/** a tuft of leaves with a scalloped edge round (x, y), half `w` × `h` px */
function tuftOf(p: Path, r: Rng, x: number, y: number, w: number, h: number): void {
  const n = 7;
  const turn = r.next() * 0.9;
  p.poly(Array.from({ length: n }, (_, i): Pt => [x + Math.cos(((i + turn) / n) * Math.PI * 2) * w * 0.78, y + Math.sin(((i + turn) / n) * Math.PI * 2) * h * 0.78]));
  for (let i = 0; i < n; i++) {
    const a = ((i + turn) / n) * Math.PI * 2;
    p.circle(x + Math.cos(a) * w * 0.66, y + Math.sin(a) * h * 0.66, Math.min(w, h) * r.range(0.32, 0.44));
  }
}

/** where the tufts of a crown lie, back to front: across, up (0 = foot of the crown .. 1 = its top), size */
const ROUND: readonly (readonly [u: number, v: number, s: number])[] = [[0.06, 0.8, 0.44], [-0.4, 0.58, 0.46], [0.44, 0.54, 0.46], [0, 0.46, 0.52], [-0.58, 0.26, 0.42], [0.6, 0.24, 0.4], [-0.12, 0.2, 0.46], [0.26, 0.16, 0.36]];
const SLIM: readonly (readonly [u: number, v: number, s: number])[] = [[0.04, 0.86, 0.42], [-0.22, 0.66, 0.54], [0.28, 0.58, 0.56], [-0.3, 0.38, 0.62], [0.3, 0.26, 0.6], [-0.1, 0.12, 0.56]];
const WIDE: readonly (readonly [u: number, v: number, s: number])[] = [[0.1, 0.84, 0.36], [-0.36, 0.72, 0.38], [0.52, 0.6, 0.36], [0, 0.56, 0.42], [-0.72, 0.4, 0.32], [0.8, 0.3, 0.3], [-0.38, 0.32, 0.36], [0.34, 0.26, 0.36]];

/**
 * a crown of leaves standing on row `y`, half `w` px wide and `h` px high: tufts one before the other, each with its own shade
 * under it and its own light on the upper left, so that the crown reads as a tree and not as a ball. `fine` = off for far trees.
 */
export function crown(g: Painter, r: Rng, leaf: readonly string[], x: number, y: number, w: number, h: number, kind: LeafKind = 'round', fine = true): void {
  const plan = kind === 'birch' ? SLIM : kind === 'blossom' ? WIDE : ROUND;
  const list = plan.map(([u, v, s]) => {
    const q = s * r.range(0.9, 1.1);
    return [x + u * w + w * r.range(-0.05, 0.05), y - v * h + h * r.range(-0.03, 0.03), w * q, h * q * (kind === 'birch' ? 0.42 : kind === 'blossom' ? 0.66 : 0.56)] as const;
  });
  // the shade under everything
  const shade = new Path();
  for (const [cx, cy, a, b] of list) tuftOf(shade, r, cx + a * 0.08, cy + b * 0.16, a, b);
  g.fill(shade, leaf[0]!);
  if (!fine) {
    const body = new Path();
    const light = new Path();
    for (const [cx, cy, a, b] of list) {
      tuftOf(body, r, cx - a * 0.08, cy - b * 0.12, a * 0.8, b * 0.78);
      if (cx < x + w * 0.3) tuftOf(light, r, cx - a * 0.24, cy - b * 0.34, a * 0.46, b * 0.42);
    }
    g.fill(body, leaf[1]!);
    g.fill(light, leaf[2]!);
    return;
  }
  for (const [cx, cy, a, b] of list) {
    // the side away from the light stays a tone darker
    const far = cx > x + w * 0.34;
    const under = new Path();
    tuftOf(under, r, cx + a * 0.06, cy + b * 0.14, a * 0.98, b * 0.96);
    g.fill(under, leaf[0]!);
    const body = new Path();
    tuftOf(body, r, cx, cy, a * 0.92, b * 0.88);
    g.fill(body, leaf[1]!);
    const light = new Path();
    tuftOf(light, r, cx - a * 0.16, cy - b * 0.22, a * (far ? 0.5 : 0.68), b * (far ? 0.46 : 0.6));
    g.fill(light, leaf[2]!);
    if (far) continue;
    const high = new Path();
    tuftOf(high, r, cx - a * 0.28, cy - b * 0.4, a * 0.36, b * 0.28);
    g.fill(high, leaf[3]!);
  }
}

/** a bare tree of the winter: limbs that fork twice, fine twigs at their ends, snow along the upper side of every limb */
export function bareTree(g: Painter, r: Rng, bark: readonly [string, string], twig: string, snow: string | undefined, x: number, y: number, h: number, kind: LeafKind): void {
  const slim = kind === 'birch';
  const thick = h * (slim ? 0.024 : 0.034);
  const limbs: { a: Pt; b: Pt; w: number }[] = [];
  const twigs = new Path();
  const grow = (from: Pt, angle: number, len: number, w: number, depth: number): void => {
    const to: Pt = [from[0] + Math.sin(angle) * len, from[1] - Math.cos(angle) * len];
    limbs.push({ a: from, b: to, w });
    if (depth === 0) {
      for (const d of [-0.5, -0.1, 0.34]) {
        const a = angle + d + r.range(-0.12, 0.12);
        const l = len * r.range(0.5, 0.8);
        twigs.move(to[0], to[1]).line(to[0] + Math.sin(a) * l, to[1] - Math.cos(a) * l);
      }
      return;
    }
    const wide = slim ? 0.42 : 0.62;
    for (const d of depth > 1 ? [-wide, r.range(-0.08, 0.08), wide] : [-wide * 0.8, wide * 0.8]) {
      // limbs turn up again towards the light
      grow(to, (angle + d) * 0.86 + r.range(-0.08, 0.08), len * r.range(0.6, 0.76), w * 0.58, depth - 1);
    }
  };
  grow([x, y], r.range(-0.05, 0.05), h * (slim ? 0.4 : 0.3), thick * 2, 2);
  g.stroke(twigs, twig, Math.max(0.3, h * 0.009), { cap: 'round' });
  for (const w of new Set(limbs.map((l) => l.w))) {
    const p = new Path();
    const lit = new Path();
    const cap = new Path();
    for (const l of limbs) {
      if (l.w !== w) continue;
      p.move(l.a[0], l.a[1]).line(l.b[0], l.b[1]);
      lit.move(l.a[0] - w * 0.24, l.a[1]).line(l.b[0] - w * 0.24, l.b[1]);
      if (l.a[1] - l.b[1] < Math.abs(l.b[0] - l.a[0]) * 1.9) cap.move(l.a[0] + (l.b[0] - l.a[0]) * 0.2, l.a[1] + (l.b[1] - l.a[1]) * 0.2 - w * 0.42).line(l.b[0], l.b[1] - w * 0.42);
    }
    g.stroke(p, bark[0], w, { cap: 'round' });
    g.stroke(lit, bark[1], w * 0.42, { cap: 'round' });
    if (snow) g.stroke(cap, snow, Math.max(0.4, w * 0.62), { cap: 'round' });
  }
}

/** a broad-leaved tree standing on (x, y); `leaf` = four tones, `bark` = shade and light */
export function broadleaf(g: Painter, r: Rng, leaf: readonly string[], bark: readonly [string, string], x: number, y: number, h: number, kind: LeafKind): void {
  const slim = kind === 'birch';
  const thick = h * (slim ? 0.034 : 0.056);
  const fork = y - h * (slim ? 0.4 : 0.26);
  const wide = h * (slim ? 0.2 : kind === 'blossom' ? 0.5 : 0.36);
  const limbs = (w: number, c: string, d: number): void => {
    g.poly([[x - w * 1.5 + d, y], [x - w * 0.6 + d, fork], [x + w * 0.6 + d, fork], [x + w * 1.5 + d, y]], c);
    const arms = new Path().move(x + d, fork + h * 0.03).line(x - wide * 0.5 + d, y - h * 0.5).move(x + d, fork + h * 0.03).line(x + wide * 0.46 + d, y - h * 0.48).move(x + d, fork).line(x + d, y - h * 0.6);
    g.stroke(arms, c, w * 0.9, { cap: 'round', join: 'round' });
  };
  limbs(thick, bark[0], 0);
  limbs(thick * 0.5, bark[1], -thick * 0.24);
  if (slim) {
    const marks = new Path();
    for (let q = 0.06; q < 0.4; q += 0.08) marks.rect(x - thick * 0.5, y - h * (q + r.range(-0.02, 0.02)), thick * r.range(0.6, 1.1), h * 0.012);
    g.fill(marks, '#2a2e38');
  }
  crown(g, r, leaf, x, y - h * (slim ? 0.24 : 0.28), wide, h * (slim ? 0.76 : kind === 'blossom' ? 0.62 : 0.72), kind);
}

/** a bush or a round tree top: lumps in three tones */
export function lumps(g: Painter, r: Rng, tones: readonly string[], x: number, y: number, w: number, h: number): void {
  const n = Math.max(4, Math.round(w / 3.2));
  const balls: [number, number, number][] = [];
  for (let i = 0; i < n; i++) {
    const u = r.range(-1, 1);
    const top = Math.sqrt(1 - u * u * 0.85);
    balls.push([x + (u * w) / 2, y - h * top * r.range(0.25, 0.8), h * r.range(0.2, 0.34)]);
  }
  balls.sort((a, b) => a[1] - b[1]);
  tones.forEach((c, k) => {
    const p = new Path();
    const shift = k / tones.length;
    for (const [bx, by, br] of balls) p.circle(bx - br * shift * 0.7, by - br * shift * 0.75, br * (1 - shift * 0.72));
    if (!k) p.poly([[x - w * 0.5, y], [x - w * 0.42, y - h * 0.4], [x + w * 0.42, y - h * 0.4], [x + w * 0.5, y]]);
    g.fill(p, c);
  });
}

/** a boulder: facets between a crest and the foot; tones from shade to light (4), an optional cap of snow */
export function rock(g: Painter, r: Rng, tones: readonly string[], x: number, y: number, w: number, h: number, snow?: readonly [string, string]): void {
  const n = 7;
  const rim: Pt[] = [];
  for (let i = 0; i <= n; i++) {
    const a = Math.PI * (1 - i / n);
    const k = r.range(0.86, 1.1);
    rim.push([x + Math.cos(a) * (w / 2) * k, y - Math.pow(Math.sin(a), 0.72) * h * k]);
  }
  rim[0] = [x - w / 2, y + h * 0.05];
  rim[n] = [x + w / 2, y + h * 0.08];
  g.fill(new Path().poly(rim), tones[1]!);
  // the crest falls from the top to the front foot; what lies right of it is in the shade
  const top = rim[3]!;
  const crest: Pt[] = [top, [x + w * r.range(-0.02, 0.08), y - h * 0.62], [x + w * r.range(0.02, 0.16), y - h * 0.3], [x + w * r.range(0.1, 0.22), y + h * 0.06]];
  g.poly([...crest, rim[n]!, rim[6]!, rim[5]!, rim[4]!], tones[0]!);
  g.poly([top, rim[2]!, rim[1]!, [x - w * 0.24, y - h * 0.32], [x - w * 0.08, y - h * 0.56]], tones[3]!);
  g.poly([[x - w * 0.08, y - h * 0.56], [x - w * 0.24, y - h * 0.32], [x - w * 0.3, y + h * 0.04], [x - w * 0.06, y + h * 0.05], [x - w * 0.02, y - h * 0.3]], tones[2]!);
  g.poly([rim[5]!, [x + w * 0.22, y - h * 0.36], [x + w * 0.33, y - h * 0.08], rim[6]!], tones[1]!);
  if (snow) {
    const cap = new Path().smooth([[rim[1]![0], rim[1]![1] + h * 0.02], [rim[2]![0], rim[2]![1] - h * 0.09], [top[0], top[1] - h * 0.12], [rim[4]![0], rim[4]![1] - h * 0.1], [rim[5]![0] + w * 0.02, rim[5]![1] + h * 0.08], [x + w * 0.2, y - h * 0.62], [x + w * 0.06, y - h * 0.74], [x - w * 0.1, y - h * 0.56], [x - w * 0.24, y - h * 0.6], [rim[1]![0], rim[1]![1] + h * 0.02]]).close();
    g.fill(cap, snow[0]);
    g.fill(new Path().smooth([[rim[1]![0] + w * 0.04, rim[1]![1] - h * 0.02], [rim[2]![0], rim[2]![1] - h * 0.09], [top[0], top[1] - h * 0.12], [rim[4]![0] - w * 0.03, rim[4]![1] - h * 0.05], [x - w * 0.04, y - h * 0.8], [x - w * 0.2, y - h * 0.68], [rim[1]![0] + w * 0.04, rim[1]![1] - h * 0.02]]).close(), snow[1]);
  }
}

/** tufts of grass or flowers: thin blades from one foot */
export function tuft(g: Painter, r: Rng, color: string, x: number, y: number, h: number, blades = 5): void {
  const p = new Path();
  for (let i = 0; i < blades; i++) {
    const a = (i / Math.max(1, blades - 1) - 0.5) * 1.3 + r.range(-0.12, 0.12);
    const l = h * r.range(0.65, 1);
    p.poly([[x + a * h * 0.18 - h * 0.05, y], [x + Math.sin(a) * l, y - Math.cos(a) * l], [x + a * h * 0.18 + h * 0.05, y]]);
  }
  g.fill(p, color);
}

// Jumper HD: the drawing parts of the character (see art.ts); the poses are in figures.ts. Coordinates are cells of the
// 3x grid (x right, y down), i.e. original pixel × 3.
//
// Character (keep it!): a slim athlete in a one-piece suit (outfit colour: 1 light … 4 dark) with a darker side panel; a light
// bib from the waist to the shoulders (yellow for the leader, CSS class), no number; a smooth helmet with a stripe, wide goggles;
// gloves; the boots are drawn by the ski sprite (skiArt.ts), the legs end at the ankle inside their shaft; only in falls the
// body keeps its own boots. Limbs are tapered: strong thighs, narrow knees and ankles. The light comes from the upper left.
import type { LayerId } from './art';
import { INNER, type Op, type P } from './ops';

type L = { id: LayerId; ops: Op[] };

const sub = (a: P, b: P): P => [a[0] - b[0], a[1] - b[1]];
const lerp = (a: P, b: P, t: number): P => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
const unit = (d: P): P => {
  const l = Math.hypot(d[0], d[1]) || 1;
  return [d[0] / l, d[1] / l];
};
/** unit normal of a→b that points to the upper left (the lit side) */
function litNormal(a: P, b: P): P {
  const u = unit(sub(b, a));
  return -u[1] + u[0] <= 0 ? [-u[1], u[0]] : [u[1], -u[0]];
}

/** the radius along a limb: [share of its length, radius] */
type Girth = readonly (readonly [at: number, r: number])[];
const girthAt = (g: Girth, t: number): number => {
  for (let i = 1; i < g.length; i++) {
    const [a, ra] = g[i - 1]!;
    const [b, rb] = g[i]!;
    if (t <= b) {
      const k = (t - a) / (b - a || 1);
      return ra + (rb - ra) * k * k * (3 - 2 * k);
    }
  }
  return g[g.length - 1]![1];
};

/** the middle line of a limb: its joints rounded a little, with the share of the length at every point */
function spine(pts: readonly P[], shares: readonly number[]): { p: P; t: number }[] {
  const out: { p: P; t: number }[] = [];
  const STEPS = 2;
  for (let i = 0; i + 1 < pts.length; i++) {
    const a = pts[i]!;
    const b = pts[i + 1]!;
    const from = i ? 0.16 : 0;
    const to = i + 2 < pts.length ? 0.84 : 1;
    for (let s = 0; s <= STEPS; s++) {
      const u = from + ((to - from) * s) / STEPS;
      out.push({ p: lerp(a, b, u), t: shares[i]! + (shares[i + 1]! - shares[i]!) * u });
    }
    if (i + 2 < pts.length) {
      const c = pts[i + 2]!;
      out.push({ p: lerp(b, lerp(lerp(a, b, 0.84), lerp(b, c, 0.16), 0.5), 0.45), t: shares[i + 1]! });
    }
  }
  return out;
}

/** closed outline of a limb of changing girth with round ends */
function tube(pts: readonly P[], shares: readonly number[], g: Girth): P[] {
  const s = spine(pts, shares);
  const left: P[] = [];
  const right: P[] = [];
  s.forEach(({ p, t }, i) => {
    const d = unit(sub(s[Math.min(s.length - 1, i + 1)]!.p, s[Math.max(0, i - 1)]!.p));
    const r = girthAt(g, t);
    left.push([p[0] + d[1] * r, p[1] - d[0] * r]);
    right.push([p[0] - d[1] * r, p[1] + d[0] * r]);
  });
  const cap = (at: P, towards: P, r: number): P[] => {
    const d = unit(sub(at, towards));
    return [[at[0] + d[0] * r + d[1] * r * 0.62, at[1] + d[1] * r - d[0] * r * 0.62], [at[0] + d[0] * r - d[1] * r * 0.62, at[1] + d[1] * r + d[0] * r * 0.62]];
  };
  const end = s[s.length - 1]!;
  const start = s[0]!;
  return [...left, ...cap(end.p, s[s.length - 2]!.p, girthAt(g, end.t)), ...right.reverse(), ...cap(start.p, s[1]!.p, girthAt(g, start.t))];
}

/** a strip along one bone between two offsets (× girth, + = lit side), pointed at both ends */
function strip(a: P, b: P, g: Girth, ta: number, tb: number, inner: number, outer: number, from = 0.04, to = 0.96): P[] {
  const n = litNormal(a, b);
  const one: P[] = [];
  const two: P[] = [];
  const N = 3;
  for (let i = 0; i <= N; i++) {
    const u = from + ((to - from) * i) / N;
    const p = lerp(a, b, u);
    const r = girthAt(g, ta + (tb - ta) * u);
    const fat = Math.sin(Math.PI * (0.08 + (0.84 * i) / N));
    const mid = (inner + outer) / 2;
    const half = ((outer - inner) / 2) * Math.min(1, fat * 1.25);
    one.push([p[0] + n[0] * r * (mid + half), p[1] + n[1] * r * (mid + half)]);
    two.push([p[0] + n[0] * r * (mid - half), p[1] + n[1] * r * (mid - half)]);
  }
  return [...one, ...two.reverse()];
}

const scaled = (g: Girth, k: number): Girth => g.map(([t, r]) => [t, r * k] as const);
/** the shares of the joints: a limb of two points is straight, three points = with a knee or an elbow in the middle */
const sharesOf = (n: number): number[] => Array.from({ length: n }, (_, i) => i / (n - 1));

const LEG: Girth = [[0, 2.15], [0.18, 2.12], [0.48, 1.6], [0.56, 1.58], [0.7, 1.68], [1, 1.25]];
const ARM: Girth = [[0, 1.36], [0.2, 1.32], [0.5, 1.06], [0.62, 1.08], [1, 0.84]];
const TORSO: Girth = [[0, 1.98], [0.26, 1.72], [0.68, 2.32], [0.9, 2.12], [1, 1.7]];

/** a limb: body tone, the side panel in the shade, a light along the lit edge */
function limb(pts: readonly P[], g: Girth): Op[] {
  const t = sharesOf(pts.length);
  const ops: Op[] = [['shape', tube(pts, t, g), '2']];
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1]!;
    const b = pts[i]!;
    ops.push(['shape', strip(a, b, g, t[i - 1]!, t[i]!, -0.96, -0.3), '3', INNER]);
    ops.push(['shape', strip(a, b, g, t[i - 1]!, t[i]!, 0.34, 0.84, 0.06, 0.9), '1', INNER]);
  }
  return ops;
}

/** hip → (knee) → ankle, with the seam over the knee and the cuff at the ankle */
export function leg(pts: readonly P[], k = 1): Op[] {
  const g = scaled(LEG, k);
  const ops = limb(pts, g);
  const end = pts[pts.length - 1]!;
  const before = pts[pts.length - 2]!;
  const cross = (a: P, b: P, u: number, r: number, c: string): Op => {
    const p = lerp(a, b, u);
    const n = litNormal(a, b);
    return ['line', p[0] + n[0] * r, p[1] + n[1] * r, p[0] - n[0] * r, p[1] - n[1] * r, 0.17, c];
  };
  if (pts.length > 2) ops.push(cross(before, end, 0.14, 1.1 * k, '4'), cross(pts[0]!, before, 0.86, 1.1 * k, '3'));
  else ops.push(cross(before, end, 0.53, 1.12 * k, '3'));
  return ops;
}

/** hip → shoulder: a back that arches a little, a deep chest; the bib covers it from the waist up */
export function torso(hip: P, shoulder: P): Op[] {
  const n = litNormal(hip, shoulder);
  // the back arches to the lit side
  const arch = 0.42;
  const pts: P[] = [0, 0.33, 0.66, 1].map((u) => {
    const p = lerp(hip, shoulder, u);
    const o = Math.sin(Math.PI * u) * arch;
    return [p[0] + n[0] * o, p[1] + n[1] * o];
  });
  const shares = [0, 0.33, 0.66, 1];
  const waist = 0.3;
  const from = lerp(pts[0]!, pts[1]!, waist / 0.33);
  const bib: P[] = [from, pts[1]!, pts[2]!, pts[3]!];
  const bibShares = [waist, 0.33, 0.66, 1];
  const hem = girthAt(TORSO, waist);
  return [
    ...limb([hip, lerp(hip, shoulder, 0.5)], scaled([[0, 1.98], [0.5, 1.76], [1, 2.0]], 1)),
    ['shape', tube(pts, shares, TORSO), '2'],
    ['shape', strip(hip, lerp(hip, shoulder, 0.42), TORSO, 0, 0.42, -0.94, -0.3), '3', INNER],
    ['shape', strip(hip, lerp(hip, shoulder, 0.42), TORSO, 0, 0.42, 0.36, 0.86), '1', INNER],
    ['shape', tube(bib, bibShares, TORSO), 'W'],
    ['shape', strip(from, pts[3]!, TORSO, waist, 1, -1.0, -0.36, 0.0, 0.98), 'w', INNER],
    // the elastic hem of the bib and the side strap
    ['line', from[0] + n[0] * hem * 0.8, from[1] + n[1] * hem * 0.8, from[0] - n[0] * hem * 0.8, from[1] - n[1] * hem * 0.8, 0.24, '3'],
    ['line', ...lerp(from, pts[3]!, 0.34), ...lerp(from, pts[3]!, 0.6), 0.34, '2'],
  ];
}

/** the collar of the suit between the shoulders and the helmet */
export function neck(shoulder: P, end: P): Op[] {
  return [['line', ...shoulder, ...end, 1.2, '3'], ['line', ...lerp(shoulder, end, 0.1), ...lerp(shoulder, end, 0.9), 0.4, '2']];
}

/** shoulder → (elbow) → hand with a dark rim (reads over the torso) and a glove with a cuff and a thumb */
export function arm(pts: readonly P[], k = 1): Op[] {
  const g = scaled(ARM, k);
  const outline = tube(pts, sharesOf(pts.length), g);
  const h = pts[pts.length - 1]!;
  const d = unit(sub(h, pts[pts.length - 2]!));
  const n: P = [-d[1], d[0]];
  const at = (u: number, v: number): P => [h[0] + d[0] * u + n[0] * v, h[1] + d[1] * u + n[1] * v];
  const glove: P[] = [at(-0.7, 0.82), at(0.4, 1.02), at(1.5, 0.92), at(2.25, 0.5), at(2.35, -0.25), at(1.6, -0.8), at(0.4, -0.95), at(-0.7, -0.82)];
  return [
    ['shape', outline, 'K', 0.4],
    ['shape', glove, 'K', 0.4],
    ...limb(pts, g),
    ['shape', glove, 'Q'],
    ['shape', [at(-0.4, 0.85), at(0.6, 1.0), at(1.6, 0.85), at(2.2, 0.35), at(1.4, 0.2), at(0.2, 0.3)], 'q', INNER],
    ['line', ...at(-0.55, 0.72), ...at(-0.55, -0.72), 0.24, 'q'],
  ];
}

/** boot standing flat: heel → toe (toe forward), sole, shaft, strap */
export function boot(heel: P, toe: P): Op[] {
  const n = litNormal(heel, toe);
  const at = (u: number, up: number): P => {
    const p = lerp(heel, toe, u);
    return [p[0] + n[0] * up, p[1] + n[1] * up];
  };
  return [
    ['shape', [at(-0.1, -0.9), at(-0.16, 0.6), at(-0.08, 2.2), at(0.2, 2.8), at(0.48, 2.5), at(0.6, 1.3), at(0.9, 0.8), at(1.1, 0), at(1.06, -0.9)], 'B'],
    ['shape', [at(-0.06, 0.9), at(0.0, 2.2), at(0.18, 2.4), at(0.26, 1.2), at(0.6, 0.8), at(0.9, 0.35), at(0.4, 0.3)], 'b', INNER],
    ['line', ...at(0, -0.85), ...at(1.02, -0.85), 0.3, 'S'],
    ['line', ...at(0.32, 0.6), ...at(0.58, 1.3), 0.3, 'Y'],
  ];
}

/**
 * Head looking right; (cx, cy) = centre of the helmet. A smooth shell drawn down over the ears and the nape, wide goggles under
 * its rim, a slim face. `tilt` (degrees, + = looking down) rotates the whole head; `back` = the jumper looks back over the
 * shoulder (SJ3 171/172): back of the helmet, no face.
 */
export function head(cx: number, cy: number, tilt = 0, back = false): L[] {
  const a = (tilt * Math.PI) / 180;
  const c = Math.cos(a);
  const s = Math.sin(a);
  const R = (dx: number, dy: number): P => [cx + dx * c - dy * s, cy + dx * s + dy * c];
  const Sh = (pts: readonly P[], col: string): Op => ['shape', pts.map(([x, y]) => R(x, y)), col, 'mnTzLg'.includes(col) ? INNER : 0];
  const D = (dx: number, dy: number, r: number, col: string): Op => ['disc', ...R(dx, dy), r, col];
  const Ln = (x0: number, y0: number, x1: number, y1: number, r: number, col: string): Op => ['line', ...R(x0, y0), ...R(x1, y1), r, col];
  if (back) {
    return [
      { id: 'helmet', ops: [D(0, -0.2, 3.3, 'M'), Sh([[-3.4, 0.6], [-3.3, -1.9], [-1.5, -3.8], [1.5, -3.8], [3.3, -1.9], [3.4, 0.6], [2.7, 2.8], [0, 3.4], [-2.7, 2.8]], 'M'), Sh([[-2.8, -0.6], [-2.4, -2.2], [-1, -3.3], [0.4, -3.2], [-0.8, -2.2], [-1.6, -0.6]], 'm'), Sh([[1.4, 3], [2.6, 2.6], [3.2, 0.6], [2.6, -0.4], [2, 1.6]], 'n'), Ln(0, -3.3, 0, 0.1, 0.5, 'T')] },
      { id: 'goggles', ops: [Ln(-3.1, 0.9, 3.1, 0.9, 0.5, 'S')] },
    ];
  }
  return [
    { id: 'face', ops: [Sh([[0.2, 0.2], [2.9, 0.2], [3.35, 1.0], [3.85, 1.75], [3.3, 2.05], [3.35, 2.75], [2.7, 3.55], [1.5, 3.7], [0.2, 3.1]], 's'), Sh([[0.4, 1.8], [1.6, 2.7], [2.9, 3.2], [2.4, 3.7], [1.4, 3.7], [0.2, 3.1]], 'z'), Ln(2.7, 2.55, 3.2, 2.5, 0.12, 'z')] },
    { id: 'helmet', ops: [
      D(-0.3, -0.5, 3.0, 'M'),
      Sh([[3.5, -0.7], [2.9, -2.6], [1.0, -3.9], [-1.4, -3.8], [-3.3, -2.4], [-3.95, 0], [-3.5, 2.1], [-2.5, 3.2], [-0.9, 3.0], [0.1, 1.9], [0.7, 0.4], [2.2, -0.3]], 'M'),
      Sh([[-3.4, -0.5], [-2.8, -2.2], [-1.1, -3.4], [0.8, -3.4], [1.9, -2.7], [0.2, -2.6], [-1.4, -1.9], [-2.4, -0.4]], 'm'),
      Sh([[-3.6, 0.9], [-3.2, 2.2], [-2.4, 3.0], [-1.0, 2.8], [-0.1, 1.8], [0.4, 0.6], [-1.0, 1.2], [-2.4, 1.4]], 'n'),
      Sh([[3.2, -1.7], [2.2, -3.0], [0.4, -3.6], [-1.6, -3.4], [-1.7, -2.9], [0.3, -2.9], [1.9, -2.3], [2.8, -1.2]], 'T'),
      D(-1.3, 1.5, 0.5, 'S'),
    ] },
    { id: 'goggles', ops: [
      Ln(-3.6, 0.35, 1.2, -0.15, 0.42, 'S'),
      Sh([[0.9, -1.2], [2.6, -1.35], [3.9, -0.9], [4.15, 0.3], [3.7, 1.15], [2.6, 1.05], [1.0, 1.1], [0.6, 0]], 'S'),
      Sh([[1.5, -0.8], [2.7, -0.95], [3.6, -0.6], [3.8, 0.25], [3.4, 0.75], [1.6, 0.7], [1.2, 0]], 'L'),
      Sh([[1.8, -0.5], [3.0, -0.65], [3.3, -0.35], [2.2, 0.05], [1.7, 0.1]], 'g'),
    ] },
  ];
}

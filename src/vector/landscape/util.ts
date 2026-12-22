// Small helpers of the landscape generators (pure).
import { Path, type Pt } from '../path';
import type { Rng } from '../rng';
import { lerp } from '../curve';

/** adds a polygon to a path, always with the same winding: many of them in one path fill as their union (nonzero rule) */
export function addPoly(path: Path, pts: readonly Pt[]): void {
  let a = 0;
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i] as Pt;
    const q = pts[(i + 1) % pts.length] as Pt;
    a += p[0] * q[1] - q[0] * p[1];
  }
  path.poly(a < 0 ? [...pts].reverse() : pts);
}

/** points from a to b, `n` segments, every inner point pushed off the line by up to `amp` (alternating sides) */
export function jag(rng: Rng, a: Pt, b: Pt, n: number, amp: number): Pt[] {
  const out: Pt[] = [a];
  for (let i = 1; i < n; i++) {
    const t = (i + rng.range(-0.18, 0.18)) / n;
    out.push([lerp(a[0], b[0], t), lerp(a[1], b[1], t) + (i % 2 ? 1 : -1) * amp * rng.range(0.2, 1)]);
  }
  out.push(b);
  return out;
}

/** the part of a falling polyline (y grows along it) above row `y`, ending exactly on it */
export function above(pts: readonly Pt[], y: number): Pt[] {
  const out: Pt[] = [];
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i] as Pt;
    if (p[1] <= y) {
      out.push(p);
      continue;
    }
    const q = pts[i - 1];
    if (q && p[1] !== q[1]) out.push([q[0] + ((y - q[1]) / (p[1] - q[1])) * (p[0] - q[0]), y]);
    break;
  }
  return out;
}

/** the point of a polyline at fraction t of its point list (by segment), for anchoring details */
export function along(pts: readonly Pt[], t: number): Pt {
  const f = Math.max(0, Math.min(pts.length - 1.001, t * (pts.length - 1)));
  const i = Math.floor(f);
  const a = pts[i] as Pt;
  const b = pts[i + 1] as Pt;
  return [lerp(a[0], b[0], f - i), lerp(a[1], b[1], f - i)];
}

/** paths collected per chunk of the layer width, so that thousands of small things stay a few shapes with small boxes */
export class Chunks {
  private readonly map = new Map<string, Path>();
  constructor(private readonly size = 160) {}
  at(key: string, x: number): Path {
    const k = `${key}|${Math.floor(x / this.size)}`;
    let p = this.map.get(k);
    if (!p) {
      p = new Path();
      this.map.set(k, p);
    }
    return p;
  }
  /** the collected paths of one key, left to right */
  of(key: string): Path[] {
    return [...this.map.entries()]
      .filter(([k]) => k.startsWith(`${key}|`))
      .sort((a, b) => Number(a[0].split('|')[1]) - Number(b[0].split('|')[1]))
      .map(([, p]) => p);
  }
}

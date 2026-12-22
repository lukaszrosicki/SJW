// Building paths and shapes (pure). Coordinates are rounded to 1/100 layer px, which keeps the description small and its
// hash stable.
import type { Box, Paint, PathData, Shape, Stroke } from './types';

export type Pt = readonly [number, number];

export const round2 = (v: number): number => Math.round(v * 100) / 100;
/** cubic control distance of a quarter circle */
const KAPPA = 0.5522847498;

export class Path {
  readonly d: PathData = [];

  move(x: number, y: number): this {
    this.d.push(0, round2(x), round2(y));
    return this;
  }
  line(x: number, y: number): this {
    this.d.push(1, round2(x), round2(y));
    return this;
  }
  cubic(x1: number, y1: number, x2: number, y2: number, x: number, y: number): this {
    this.d.push(2, round2(x1), round2(y1), round2(x2), round2(y2), round2(x), round2(y));
    return this;
  }
  close(): this {
    this.d.push(3);
    return this;
  }
  /** a closed polygon (one sub-path) */
  poly(pts: readonly Pt[]): this {
    return this.open(pts).close();
  }
  /** an open polyline */
  open(pts: readonly Pt[]): this {
    pts.forEach(([x, y], i) => (i ? this.line(x, y) : this.move(x, y)));
    return this;
  }
  rect(x: number, y: number, w: number, h: number): this {
    return this.poly([[x, y], [x + w, y], [x + w, y + h], [x, y + h]]);
  }
  /** all circles wind the same way, so several of them in one path fill as their union */
  circle(cx: number, cy: number, rad: number): this {
    const k = rad * KAPPA;
    return this.move(cx + rad, cy)
      .cubic(cx + rad, cy + k, cx + k, cy + rad, cx, cy + rad)
      .cubic(cx - k, cy + rad, cx - rad, cy + k, cx - rad, cy)
      .cubic(cx - rad, cy - k, cx - k, cy - rad, cx, cy - rad)
      .cubic(cx + k, cy - rad, cx + rad, cy - k, cx + rad, cy)
      .close();
  }
  /** a smooth open curve through the points (Catmull-Rom) */
  smooth(pts: readonly Pt[]): this {
    const first = pts[0];
    if (!first) return this;
    this.move(first[0], first[1]);
    for (let i = 0; i + 1 < pts.length; i++) {
      const p1 = pts[i] as Pt;
      const p2 = pts[i + 1] as Pt;
      const p0 = pts[i - 1] ?? p1;
      const p3 = pts[i + 2] ?? p2;
      this.cubic(p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6, p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6, p2[0], p2[1]);
    }
    return this;
  }
}

/** bounds of a path (control points included, so it never underestimates) */
export function boundsOf(d: PathData): Box {
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (let i = 0; i < d.length; ) {
    const op = d[i++] as number;
    const pairs = op === 2 ? 3 : op === 3 ? 0 : 1;
    for (let p = 0; p < pairs; p++) {
      const x = d[i++] as number;
      const y = d[i++] as number;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
    }
  }
  return x0 > x1 ? [0, 0, 0, 0] : [x0, y0, x1, y1];
}

function shapeOf(path: Path, grow: number, extra: Omit<Shape, 'd' | 'box'>): Shape {
  const b = boundsOf(path.d);
  const box: Box = [b[0] - grow, b[1] - grow, b[2] + grow, b[3] + grow];
  if (extra.clip) {
    const c = boundsOf(extra.clip);
    box[0] = Math.max(box[0], c[0]);
    box[1] = Math.max(box[1], c[1]);
    box[2] = Math.min(box[2], c[2]);
    box[3] = Math.min(box[3], c[3]);
  }
  return { d: path.d, ...extra, box };
}

/** the shape with the painter's current role (only when one is set, so V1 descriptions and their hashes stay the same) */
function tagged(s: Shape, role: string | undefined): Shape {
  return role === undefined ? s : { ...s, role };
}

/** collects the shapes of one layer, back to front */
export class Painter {
  readonly shapes: Shape[] = [];
  /** scenery 2.0: the role given to the shapes painted from now on */
  role: string | undefined;

  /** paints with `role` inside `fn` */
  as<T>(role: string, fn: () => T): T {
    const was = this.role;
    this.role = role;
    try {
      return fn();
    } finally {
      this.role = was;
    }
  }

  /** a repeated picture inside the path */
  texture(path: Path, file: string, w: number, h: number): void {
    if (path.d.length) this.shapes.push(tagged(shapeOf(path, 0, { image: file, tile: [w, h], clip: path.d }), this.role));
  }
  fill(path: Path, fill: Paint, clip?: Path): void {
    if (path.d.length) this.shapes.push(tagged(shapeOf(path, 0.5, { fill, ...(clip ? { clip: clip.d } : {}) }), this.role));
  }
  poly(pts: readonly Pt[], fill: Paint, clip?: Path): void {
    if (pts.length >= 3) this.fill(new Path().poly(pts), fill, clip);
  }
  rect(x: number, y: number, w: number, h: number, fill: Paint, clip?: Path): void {
    if (w > 0 && h > 0) this.fill(new Path().rect(x, y, w, h), fill, clip);
  }
  stroke(path: Path, paint: Paint, width: number, more: Partial<Stroke> = {}, clip?: Path): void {
    // a mitred corner may reach a few widths out
    if (path.d.length) this.shapes.push(tagged(shapeOf(path, width * 2 + 0.5, { stroke: { paint, width, ...more }, ...(clip ? { clip: clip.d } : {}) }), this.role));
  }
  line(pts: readonly Pt[], paint: Paint, width: number, more: Partial<Stroke> = {}): void {
    if (pts.length >= 2) this.stroke(new Path().open(pts), paint, width, more);
  }
  /** `angle`: turned about its middle, radians clockwise */
  text(value: string, x: number, y: number, size: number, color: string, angle = 0): void {
    const half = (value.length * size) / 2;
    const rise = Math.abs(Math.sin(angle)) * half;
    this.shapes.push(tagged(shapeOf(new Path().rect(x - half, y - size - rise, 2 * half, 2 * (size + rise)), 1, { text: { value, x: round2(x), y: round2(y), size, color, ...(angle ? { angle: Math.round(angle * 1e4) / 1e4 } : {}) } }), this.role));
  }
}

export const vertical = (y0: number, y1: number, ...stops: [number, string][]): Paint => ({ kind: 'linear', x0: 0, y0: round2(y0), x1: 0, y1: round2(y1), stops });

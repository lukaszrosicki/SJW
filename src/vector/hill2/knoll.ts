// Patterns of small dots on the white side of the landing hill, as the spruce twigs stuck into the knoll of a real hill. A
// pattern is a grid of cells, each with a dot or without; the grid is bent along the slope: its rows follow the profile and
// its columns stand square to it. Pure and deterministic, no DOM.
import { toHex, parseColour, hexOf } from '../light/colour';
import { Painter, Path } from '../path';
import type { HillGeometry } from './adapter';

export const KNOLL_COLOUR = '#1D5C40';

export const KNOLL_LIMITS = { cols: [4, 96], rows: [2, 40], patterns: 6 } as const;

export interface KnollPattern {
  /** the middle of the pattern: metres of straight line from the take-off edge */
  at: number;
  /** how long it is along the slope, metres; it is drawn smaller when the white side is not deep enough */
  width: number;
  /** where it lies in the white side: 0 = under the riding line, 1 = at the lower edge */
  depth: number;
  /** '#RRGGBB' */
  color: string;
  /** size of a dot, 1 = a little smaller than a cell */
  dot: number;
  /** the grid, top row first: "#" = a dot; all rows are equally long */
  dots: string[];
  /** turned about its middle, degrees clockwise; missing = it lies along the slope */
  angle?: number;
  /** the words the grid was written from (textDots); only kept for the editor's field */
  text?: string;
}

const num = (v: unknown, d: number, lo: number, hi: number): number => (typeof v === 'number' && Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : d);

/** rows cut or filled up to cols x rows; everything that is not "#" is empty */
export function fitGrid(dots: readonly string[], cols: number, rows: number): string[] {
  return Array.from({ length: rows }, (_, y) => Array.from({ length: cols }, (_c, x) => (dots[y]?.[x] === '#' ? '#' : '.')).join(''));
}

export function normalizeKnoll(raw: unknown): KnollPattern[] | undefined {
  const out: KnollPattern[] = [];
  for (const p of Array.isArray(raw) ? (raw as Partial<KnollPattern>[]) : []) {
    if (!p || !Array.isArray(p.dots) || out.length >= KNOLL_LIMITS.patterns) continue;
    const lines = p.dots.filter((l): l is string => typeof l === 'string');
    if (!lines.length) continue;
    const cols = Math.round(num(Math.max(...lines.map((l) => l.length)), 4, ...KNOLL_LIMITS.cols));
    const rows = Math.round(num(lines.length, 2, ...KNOLL_LIMITS.rows));
    out.push({
      at: num(p.at, 40, 0, 2000),
      width: num(p.width, 12, 1, 200),
      depth: num(p.depth, 0.5, 0, 1),
      color: (typeof p.color === 'string' && toHex(p.color)) || KNOLL_COLOUR,
      dot: num(p.dot, 1, 0.4, 1.6),
      dots: fitGrid(lines, cols, rows),
      ...(num(p.angle, 0, -180, 180) ? { angle: num(p.angle, 0, -180, 180) } : {}),
      ...(typeof p.text === 'string' && p.text.trim() ? { text: p.text.trim().slice(0, TEXT_MAX) } : {}),
    });
  }
  return out.length ? out : undefined;
}

// ---------------------------------------------------------------- ready patterns

type Stroke = [x0: number, y0: number, x1: number, y1: number, half: number];

/** the cells whose middle is within `half` of one of the strokes */
function rasterise(cols: number, rows: number, strokes: readonly Stroke[]): string[] {
  return Array.from({ length: rows }, (_, y) =>
    Array.from({ length: cols }, (_c, x) => {
      const px = x + 0.5;
      const py = y + 0.5;
      const hit = strokes.some(([x0, y0, x1, y1, half]) => {
        const dx = x1 - x0;
        const dy = y1 - y0;
        const t = Math.max(0, Math.min(1, ((px - x0) * dx + (py - y0) * dy) / (dx * dx + dy * dy || 1)));
        return Math.hypot(px - x0 - dx * t, py - y0 - dy * t) <= half;
      });
      return hit ? '#' : '.';
    }).join(''),
  );
}

/** as many signs as fit in the widest grid */
export const TEXT_MAX = 16;

// 5×7 letters, a row per number, the left column is the highest bit
const FONT: Record<string, readonly number[]> = {
  A: [14, 17, 17, 31, 17, 17, 17], B: [30, 17, 17, 30, 17, 17, 30], C: [14, 17, 16, 16, 16, 17, 14], D: [30, 17, 17, 17, 17, 17, 30],
  E: [31, 16, 16, 30, 16, 16, 31], F: [31, 16, 16, 30, 16, 16, 16], G: [14, 17, 16, 23, 17, 17, 15], H: [17, 17, 17, 31, 17, 17, 17],
  I: [14, 4, 4, 4, 4, 4, 14], J: [7, 2, 2, 2, 2, 18, 12], K: [17, 18, 20, 24, 20, 18, 17], L: [16, 16, 16, 16, 16, 16, 31],
  M: [17, 27, 21, 21, 17, 17, 17], N: [17, 25, 21, 19, 17, 17, 17], O: [14, 17, 17, 17, 17, 17, 14], P: [30, 17, 17, 30, 16, 16, 16],
  Q: [14, 17, 17, 17, 21, 18, 13], R: [30, 17, 17, 30, 20, 18, 17], S: [15, 16, 16, 14, 1, 1, 30], T: [31, 4, 4, 4, 4, 4, 4],
  U: [17, 17, 17, 17, 17, 17, 14], V: [17, 17, 17, 17, 17, 10, 4], W: [17, 17, 17, 21, 21, 27, 17], X: [17, 17, 10, 4, 10, 17, 17],
  Y: [17, 17, 10, 4, 4, 4, 4], Z: [31, 1, 2, 4, 8, 16, 31],
  '0': [14, 17, 19, 21, 25, 17, 14], '1': [4, 12, 4, 4, 4, 4, 14], '2': [14, 17, 1, 2, 4, 8, 31], '3': [30, 1, 1, 14, 1, 1, 30],
  '4': [2, 6, 10, 18, 31, 2, 2], '5': [31, 16, 30, 1, 1, 17, 14], '6': [6, 8, 16, 30, 17, 17, 14], '7': [31, 1, 2, 4, 8, 8, 8],
  '8': [14, 17, 17, 14, 17, 17, 14], '9': [14, 17, 17, 15, 1, 2, 12], '-': [0, 0, 0, 31, 0, 0, 0], '.': [0, 0, 0, 0, 0, 12, 12],
  '!': [4, 4, 4, 4, 4, 0, 4], ' ': [0, 0, 0, 0, 0, 0, 0],
};

/** words as a grid of dots, 7 rows high; Polish letters lose their marks, signs with no letter are left out */
export function textDots(text: string): string[] {
  const plain = text.toUpperCase().replace(/Ł/g, 'L').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const signs = [...plain].map((ch) => FONT[ch]).filter((g): g is readonly number[] => !!g).slice(0, TEXT_MAX);
  if (!signs.length) return fitGrid([], KNOLL_LIMITS.cols[0], 7);
  return Array.from({ length: 7 }, (_, y) => signs.map((g) => Array.from({ length: 5 }, (_c, x) => (g[y]! & (16 >> x) ? '#' : '.')).join('')).join('.'));
}

export const KNOLL_PRESETS: readonly { id: string; label: string; dots: () => string[] }[] = [
  // a jumper in flight, flying to the right as the jumps do: skis, legs, body leaning over the skis, head and arm
  // few rows, so that it stays large on a shallow white side
  { id: 'jumper', label: 'skoczek w locie', dots: () => rasterise(36, 11, [
    [1, 10.2, 34, 8.4, 0.75],
    [11, 9, 17, 5.8, 1.1],
    [17, 5.8, 26, 3.4, 1.55],
    [29.6, 2.4, 29.6, 2.4, 2],
    [24.5, 4.6, 17, 7.4, 0.65],
  ]) },
  { id: 'chevrons', label: 'strzałki', dots: () => rasterise(40, 12, [0, 12, 24].flatMap((x): Stroke[] => [[x + 3, 1, x + 11, 6, 1], [x + 11, 6, x + 3, 11, 1]])) },
  { id: 'empty', label: 'pusta siatka', dots: () => fitGrid([], 40, 14) },
];

export const newKnoll = (at: number, preset = 'jumper'): KnollPattern => ({
  at, width: 16, depth: 0.5, color: KNOLL_COLOUR, dot: 1, dots: (KNOLL_PRESETS.find((p) => p.id === preset) ?? KNOLL_PRESETS[0]!).dots(),
});

// ---------------------------------------------------------------- drawing on the slope

export interface KnollPlan {
  /** px per cell as drawn: smaller than asked when the white side is not deep enough */
  cell: number;
  shrunk: boolean;
  /** the middles of the dots, layer px; `shade` picks one of two tones so that the dots do not look printed */
  dots: { x: number; y: number; shade: 0 | 1 }[];
}

/** the free margin of the white side above and below a pattern, px */
const MARGIN = 0.8;

/** where the dots of a pattern lie on this hill; null when it falls outside the landing hill */
export function planKnoll(p: KnollPattern, geo: Pick<HillGeometry, 'edge' | 'end' | 'landing' | 'inrun' | 'lip' | 'mPerPx'>): KnollPlan | null {
  const edgeY = geo.inrun(geo.edge);
  // the landing line as a polyline with its length along the slope
  const track: { x: number; y: number; s: number }[] = [];
  for (let x = geo.edge + 1, s = 0; x <= geo.end; x += 0.5) {
    const y = geo.landing(x);
    const last = track[track.length - 1];
    if (last) s += Math.hypot(x - last.x, y - last.y);
    track.push({ x, y, s });
  }
  const middle = track.find((q) => Math.hypot(q.x - geo.edge, q.y - edgeY) * geo.mPerPx >= p.at);
  if (!middle) return null;
  const at = (s: number): { x: number; y: number; tx: number; ty: number } => {
    let lo = 0;
    let hi = track.length - 1;
    while (hi - lo > 1) {
      const mid = (lo + hi) >> 1;
      if (track[mid]!.s < s) lo = mid;
      else hi = mid;
    }
    const a = track[lo]!;
    const b = track[hi]!;
    const t = (s - a.s) / (b.s - a.s || 1);
    // the direction over a few px, so that the vertices of the profile do not turn single dots
    const u = track[Math.max(0, lo - 6)]!;
    const v = track[Math.min(track.length - 1, hi + 6)]!;
    const len = Math.hypot(v.x - u.x, v.y - u.y) || 1;
    return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, tx: (v.x - u.x) / len, ty: (v.y - u.y) / len };
  };
  const cols = p.dots[0]!.length;
  const rows = p.dots.length;
  const wanted = p.width / geo.mPerPx / cols;
  const turn = ((p.angle ?? 0) * Math.PI) / 180;
  const cos = Math.cos(turn);
  const sin = Math.sin(turn);
  /** how many cells the turned grid takes along the slope and across it */
  const along = Math.abs(cols * cos) + Math.abs(rows * sin);
  const across = Math.abs(cols * sin) + Math.abs(rows * cos);
  /** the depth of the white side square to the slope, the least of it under the pattern */
  const room = (cell: number): number => {
    let least = Infinity;
    for (let i = 0; i <= 8; i++) {
      const q = at(middle.s + (i / 8 - 0.5) * cell * along);
      least = Math.min(least, (geo.lip(q.x) - geo.landing(q.x)) * q.tx - 2 * MARGIN);
    }
    return least;
  };
  const cell = Math.min(wanted, Math.max(0.1, room(wanted)) / across);
  const spare = Math.max(0, room(cell) - cell * across);
  const top = MARGIN + spare * p.depth;
  const dots: KnollPlan['dots'] = [];
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      if (p.dots[row]![col] !== '#') continue;
      // a fixed small scatter: the twigs of a real hill are not on a ruler
      const k = (col * 7 + row * 13) % 5;
      // the cell about the middle of the grid, turned
      const u = col + 0.5 - cols / 2;
      const v = row + 0.5 - rows / 2;
      const q = at(middle.s + (u * cos - v * sin) * cell + (k - 2) * cell * 0.05);
      const d = top + (u * sin + v * cos + across / 2) * cell + (((col * 11 + row * 3) % 5) - 2) * cell * 0.05;
      dots.push({ x: q.x - q.ty * d, y: q.y + q.tx * d, shade: ((col * 5 + row * 3) % 4 === 0 ? 1 : 0) as 0 | 1 });
    }
  }
  return { cell, shrunk: cell < wanted * 0.98, dots };
}

/** the second tone of a pattern: a little lighter than its colour */
export function lighter(colour: string): string {
  const c = parseColour(colour)!;
  const up = (v: number): number => v + (255 - v) * 0.16;
  return hexOf({ r: up(c.r), g: up(c.g), b: up(c.b) });
}

export function knollPatterns(g: Painter, list: readonly KnollPattern[] | undefined, geo: HillGeometry): void {
  for (const p of list ?? []) {
    const plan = planKnoll(p, geo);
    if (!plan) continue;
    const radius = Math.max(0.25, plan.cell * 0.46 * p.dot);
    for (const shade of [0, 1] as const) {
      const path = new Path();
      for (const d of plan.dots) if (d.shade === shade) path.circle(d.x, d.y, radius);
      g.fill(path, shade ? lighter(p.color) : p.color);
    }
  }
}


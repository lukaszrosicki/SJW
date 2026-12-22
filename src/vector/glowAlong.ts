// "Along the inrun": the points of a row of lamps over the inrun, from one distance before the take-off edge to another.
// The editor puts them into a light once; afterwards they are ordinary points. Pure.
import { parallel, type Fn } from './curve';
import type { XY } from './glow';

export interface InrunLine {
  /** the first column of the inrun and the take-off edge, layer px */
  start: number;
  edge: number;
  /** y of the inrun at x */
  inrun: Fn;
  /** metres per layer px */
  mPerPx: number;
}

/** straight line from the take-off edge to the inrun at column x, metres (as the ends of the barriers are measured) */
const chord = (l: InrunLine, x: number): number => Math.hypot(x - l.edge, l.inrun(x) - l.inrun(l.edge)) * l.mPerPx;

/** the longest distance a row can reach, metres */
export const inrunReach = (l: InrunLine): number => chord(l, l.start);

function columnAt(l: InrunLine, metres: number): number {
  if (metres <= 0) return l.edge;
  if (metres >= chord(l, l.start)) return l.start;
  let a = l.edge;
  let b = l.start;
  for (let i = 0; i < 40; i++) {
    const mid = (a + b) / 2;
    if (chord(l, mid) < metres) a = mid;
    else b = mid;
  }
  return (a + b) / 2;
}

/** about how far apart the points are, layer px: close enough for the curve to follow the inrun, few enough to drag */
const POINT_EVERY = 35;
const MAX_ALONG = 24;

/** evenly spaced points `height` metres over the inrun (along its normal), left to right; null when there is no stretch */
export function inrunPoints(l: InrunLine, from: number, to: number, height: number): XY[] | null {
  const a = columnAt(l, Math.max(from, to));
  const b = columnAt(l, Math.min(from, to));
  if (b - a < 2) return null;
  const line = parallel(l.inrun, a, b, -height / l.mPerPx, 1);
  const along = [0];
  for (let i = 1; i < line.length; i++) along.push(along[i - 1]! + Math.hypot(line[i]![0] - line[i - 1]![0], line[i]![1] - line[i - 1]![1]));
  const total = along[along.length - 1]!;
  const count = Math.max(2, Math.min(MAX_ALONG, Math.ceil(total / POINT_EVERY) + 1));
  const round = (v: number): number => Math.round(v * 10) / 10;
  let j = 0;
  return Array.from({ length: count }, (_, i): XY => {
    const s = i === count - 1 ? total : (total * i) / (count - 1);
    while (j < line.length - 2 && along[j + 1]! < s) j++;
    const len = along[j + 1]! - along[j]!;
    const t = len > 0 ? (s - along[j]!) / len : 0;
    return [round(line[j]![0] + (line[j + 1]![0] - line[j]![0]) * t), round(line[j]![1] + (line[j + 1]![1] - line[j]![1]) * t)];
  });
}

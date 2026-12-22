// Lines painted ON the landing slope over the picture layers: the P–K / K–HS zone now, later the TV lines (to lead, to
// advance, to beat in a KO pair). They follow the smooth profile (the one the art is baked along), not the physics grid, and are
// drawn in graphics pixels: the k of the art when it divides N, else screen (buffer) pixels. planSlopeOverlay is pure.
import type { HillDefinition } from '../../../sim';
import { trackOf } from '../../smoothTrack';

/** a stretch of the landing line between two chord distances from the take-off edge, m */
export interface SlopeBand {
  kind: 'band';
  from: number;
  to: number;
  /** CSS colour */
  color: string;
  /** grid px (default LINE_PX) */
  thickness?: number;
}

/**
 * one distance marked across the snow (a short piece of the landing line centred on it). For the TV lines: the caller gives the
 * distance in metres and hands the marks over in FrameExtras.slopeMarks every frame; `role` says what the line means.
 */
export interface SlopeMark {
  kind: 'mark';
  /** chord distance, m */
  at: number;
  color: string;
  role: 'lead' | 'advance' | 'ko' | 'record';
  /** length along the slope, grid px (default MARK_PX) */
  length?: number;
  thickness?: number;
}

export type SlopeItem = SlopeBand | SlopeMark;

export const LINE_PX = 2;
export const MARK_PX = 3;

export interface SlopeCurve {
  /** the landing line, grid rows at a fractional grid column */
  y(x: number): number;
  /** grid column behind the edge whose chord from the edge is `metres`; null when the profile does not reach it */
  columnAt(metres: number): number | null;
}

export function slopeCurve(def: HillDefinition): SlopeCurve {
  const t = trackOf(def);
  const s = def.pk / 4;
  const edge = def.takeoffEdgeX;
  // the drop under the edge belongs to neither side: the landing line starts one column behind it
  const start = edge + 1;
  const end = edge + (def.profile[def.profile.length - 1] as [number, number])[0] / s;
  const chord = (x: number): number => Math.hypot((x - edge) * s, (t.y(x) - def.takeoffEdgeY) * s);
  const memo = new Map<number, number | null>();
  return {
    y: t.y,
    columnAt(metres) {
      let hit = memo.get(metres);
      if (hit === undefined) {
        hit = null;
        if (metres > 0 && chord(end) >= metres) {
          let lo = start;
          let hi = end;
          for (let i = 0; i < 40; i++) {
            const mid = (lo + hi) / 2;
            if (chord(mid) < metres) lo = mid;
            else hi = mid;
          }
          hit = hi;
        }
        memo.set(metres, hit);
      }
      return hit;
    },
  };
}

export interface SlopeView {
  /** buffer px per grid px */
  n: number;
  /** k of the hill graphics (file px per grid px) */
  artK: number;
  /** camera, buffer px */
  cx: number;
  cy: number;
  /** buffer size */
  W: number;
  H: number;
}

export interface SlopeRect {
  x: number;
  y: number;
  w: number;
  h: number;
  color: string;
}

/** graphics pixels per grid px: the art's own pixel when it is a whole number of buffer px, else one buffer px */
export const texelsPerGrid = (n: number, artK: number): number => (artK > 1 && n % artK === 0 ? artK : n);

/** the items as one rectangle per visible column of graphics pixels, buffer px relative to the camera */
export function planSlopeOverlay(items: readonly SlopeItem[], curve: SlopeCurve, v: SlopeView): SlopeRect[] {
  const tpg = texelsPerGrid(v.n, v.artK);
  const q = v.n / tpg; // buffer px per graphics px
  const out: SlopeRect[] = [];
  for (const it of items) {
    let a: number | null;
    let b: number | null;
    if (it.kind === 'band') {
      a = curve.columnAt(it.from);
      b = curve.columnAt(it.to);
    } else {
      const c = curve.columnAt(it.at);
      const half = (it.length ?? MARK_PX) / 2;
      a = c === null ? null : c - half;
      b = c === null ? null : c + half;
    }
    if (a === null || b === null || b <= a) continue;
    const thick = Math.max(1, Math.round((it.thickness ?? LINE_PX) * tpg));
    const from = Math.max(Math.round(a * tpg), Math.floor(v.cx / q));
    const to = Math.min(Math.round(b * tpg), Math.ceil((v.cx + v.W) / q));
    for (let i = from; i < to; i++) {
      // the same pixel rule as the bake: the first row whose centre is at / below the line
      const row = Math.ceil(curve.y((i + 0.5) / tpg) * tpg - 0.5);
      const y = row * q - v.cy;
      if (y + thick * q <= 0 || y >= v.H) continue;
      out.push({ x: i * q - v.cx, y, w: q, h: thick * q, color: it.color });
    }
  }
  return out;
}

export function drawSlopeOverlay(ctx: CanvasRenderingContext2D, rects: readonly SlopeRect[]): void {
  for (const r of rects) {
    ctx.fillStyle = r.color;
    ctx.fillRect(r.x, r.y, r.w, r.h);
  }
}

/** a short stroke on the white side, from just under the landing line, grid px */
export interface ZoneStroke {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  color: string;
}

export const ZONE_STROKE = { depth: 5, width: 1.4 } as const;

/**
 * The landing zone as short strokes instead of one line: one every 5 m (2.5 m on hills under K60) from P to HS, with P, K and
 * HS always among them; before K in the first colour, from K on in the second.
 */
export function zoneStrokes(p: number, k: number, hs: number, curve: SlopeCurve, colors: { toK: string; toHs: string }): ZoneStroke[] {
  const step = k >= 60 ? 5 : 2.5;
  const ends = [p, k, hs];
  const between: number[] = [];
  for (let m = Math.ceil(p / step) * step; m < hs; m += step) if (ends.every((e) => Math.abs(e - m) >= step * 0.5)) between.push(m);
  return [...ends, ...between]
    .sort((a, b) => a - b)
    .flatMap((m): ZoneStroke[] => {
      const x = curve.columnAt(m);
      if (x === null) return [];
      // square to the slope, as painted on the snow; the lower end is measured in its own column
      const x1 = x - ((curve.y(x + 3) - curve.y(x - 3)) / 6) * ZONE_STROKE.depth * 0.5;
      return [{ x0: x, y0: curve.y(x) + 0.7, x1, y1: curve.y(x1) + 0.7 + ZONE_STROKE.depth, color: m < k ? colors.toK : colors.toHs }];
    });
}

export function drawZoneStrokes(ctx: CanvasRenderingContext2D, strokes: readonly ZoneStroke[], v: { n: number; cx: number; cy: number }): void {
  ctx.save();
  ctx.lineWidth = ZONE_STROKE.width * v.n;
  for (const s of strokes) {
    ctx.strokeStyle = s.color;
    ctx.beginPath();
    ctx.moveTo(s.x0 * v.n - v.cx, s.y0 * v.n - v.cy);
    ctx.lineTo(s.x1 * v.n - v.cx, s.y1 * v.n - v.cy);
    ctx.stroke();
  }
  ctx.restore();
}

/** the landing zone: P … K in one colour, K … HS in the other */
export function zoneBands(p: number, k: number, hs: number, colors: { toK: string; toHs: string }): SlopeBand[] {
  return [
    { kind: 'band', from: p, to: k, color: colors.toK },
    { kind: 'band', from: k, to: hs, color: colors.toHs },
  ];
}

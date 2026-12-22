// The hill-record marker (step 4b): a slim pole with a pennant, drawn as vector shapes at the resolution of the screen
// (like the HD jumper and the HUD), standing on the landing line where the record lies. It replaces the pixel copy of the
// SJ3 sprite 68 (wrx/wry). Pure data in grid px, so tests can check it; the renderer scales it by N.

/** a point: dx right, dy up from the foot of the pole, grid px */
export type PennantPt = readonly [dx: number, dy: number];

export interface RecordPennant {
  /** pole height and width, grid px */
  poleH: number;
  poleW: number;
  /** the pennant hangs at the pole from `top` to `bottom` and runs out to a point `length` away */
  top: number;
  bottom: number;
  length: number;
  pole: string;
  color: string;
  /** the lower half, in the shade */
  shade: string;
  /** a thin light edge around the pennant, so it reads on snow and on the dark crowd */
  edge: string;
  knob: string;
}

export const RECORD_PENNANT: RecordPennant = {
  poleH: 17,
  poleW: 0.75,
  top: 16.4,
  bottom: 10.6,
  length: 11,
  pole: '#14233f',
  color: '#e2382e',
  shade: '#a81f22',
  edge: '#ffffff',
  knob: '#ffd23f',
};

const STEPS = 8;
/** the outline of the pennant waving in the wind at `t` ms: along the top, the point, back along the middle and along the bottom */
export function pennantShape(p: RecordPennant, t: number): { outline: PennantPt[]; lower: PennantPt[] } {
  const mid = (p.top + p.bottom) / 2 - 0.3;
  const wave = (u: number): number => 0.75 * u * Math.sin(u * 5 - t / 190);
  const edge = (from: number): PennantPt[] => Array.from({ length: STEPS + 1 }, (_, i) => {
    const u = i / STEPS;
    return [p.poleW / 2 + p.length * u, from + (mid - from) * u + wave(u)] as const;
  });
  const top = edge(p.top);
  const middle = edge(mid);
  const bottom = edge(p.bottom);
  return { outline: [...top, ...bottom.reverse()], lower: [...middle, ...bottom] };
}

/** draws the pennant with its foot at (x, y) buffer px, `n` buffer px per grid px */
export function drawPennant(ctx: CanvasRenderingContext2D, x: number, y: number, n: number, t = 0, p: RecordPennant = RECORD_PENNANT): void {
  const { outline, lower } = pennantShape(p, t);
  const trace = (pts: readonly PennantPt[]): void => {
    ctx.beginPath();
    pts.forEach(([dx, dy], i) => (i ? ctx.lineTo(x + dx * n, y - dy * n) : ctx.moveTo(x + dx * n, y - dy * n)));
    ctx.closePath();
  };
  ctx.save();
  ctx.fillStyle = p.pole;
  ctx.fillRect(Math.round(x - (p.poleW * n) / 2), Math.round(y - p.poleH * n), Math.max(1, Math.round(p.poleW * n)), Math.round(p.poleH * n));
  trace(outline);
  ctx.lineJoin = 'round';
  ctx.lineWidth = Math.max(1, n * 0.7);
  ctx.strokeStyle = p.edge;
  ctx.stroke();
  ctx.fillStyle = p.color;
  ctx.fill();
  trace(lower);
  ctx.fillStyle = p.shade;
  ctx.fill();
  ctx.beginPath();
  ctx.arc(x, y - p.poleH * n, 0.75 * n, 0, Math.PI * 2);
  ctx.fillStyle = p.knob;
  ctx.fill();
  ctx.restore();
}

// Jumper HD: the optional dark outline around the WHOLE jumper (body + skis), 1 or 2 buffer px (render only). The
// silhouettes of all parts are stamped shifted in 8 directions first and the parts are drawn on top, so no line appears
// between the body and the skis.

export const OUTLINE_COLOR = '#0d0a12';

/** a sprite placed on the buffer, top-left corner in buffer px */
export interface Placed {
  c: HTMLCanvasElement;
  x: number;
  y: number;
  /** turned by this angle (radians, clockwise) about a point of the canvas */
  turn?: { by: number; x: number; y: number };
}

const DIRS: readonly (readonly [number, number])[] = [[-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1]];
const silhouettes = new WeakMap<HTMLCanvasElement, HTMLCanvasElement>();

/** the sprite's shape in the outline colour; half-transparent edge pixels (the vector set) are made solid */
function silhouette(src: HTMLCanvasElement): HTMLCanvasElement {
  let s = silhouettes.get(src);
  if (!s) {
    s = document.createElement('canvas');
    s.width = src.width;
    s.height = src.height;
    const g = s.getContext('2d')!;
    // twice: partly covered pixels get closer to solid
    g.drawImage(src, 0, 0);
    g.drawImage(src, 0, 0);
    g.globalCompositeOperation = 'source-in';
    g.fillStyle = OUTLINE_COLOR;
    g.fillRect(0, 0, s.width, s.height);
    silhouettes.set(src, s);
  }
  return s;
}

/** draws the parts back to front, with an outline of `width` buffer px around their union */
export function drawJumper(ctx: CanvasRenderingContext2D, parts: readonly Placed[], width: number): void {
  // a turned part: its own small transform round the point it stands on
  const place = (p: Placed, draw: () => void): void => {
    if (!p.turn?.by) return draw();
    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.translate(p.turn.x, p.turn.y);
    ctx.rotate(p.turn.by);
    ctx.translate(-p.turn.x, -p.turn.y);
    draw();
    ctx.restore();
  };
  if (width > 0) {
    for (const p of parts) {
      const s = silhouette(p.c);
      place(p, () => DIRS.forEach(([dx, dy]) => ctx.drawImage(s, p.x + dx * width, p.y + dy * width)));
    }
  }
  for (const p of parts) place(p, () => ctx.drawImage(p.c, p.x, p.y));
}

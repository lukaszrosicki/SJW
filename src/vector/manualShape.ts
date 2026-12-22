import { DEFAULT_PLACE, type LayerPlace, type Sprite } from './recipe';
import type { Shape } from './types';

/** the one shape of a manual layer: its SVG picture in the rectangle of the place (default: the whole layer); the layer cuts it */
export function manualShape(file: string, w: number, h: number, p: Readonly<LayerPlace> = DEFAULT_PLACE): Shape {
  const x1 = p.x + w * p.sx;
  const y1 = p.y + h * p.sy;
  return { d: [0, p.x, p.y, 1, x1, p.y, 1, x1, y1, 1, p.x, y1, 3], image: file, box: [p.x, p.y, x1, y1], role: 'manual' };
}

/** the shape of one sprite: its SVG picture in its own rectangle of the layer */
export function spriteShape(s: Pick<Sprite, 'file' | 'x' | 'y' | 'w' | 'h'>): Shape {
  const x1 = s.x + s.w;
  const y1 = s.y + s.h;
  return { d: [0, s.x, s.y, 1, x1, s.y, 1, x1, y1, 1, s.x, y1, 3], image: s.file, box: [s.x, s.y, x1, y1], role: 'sprite', ...(s.file.startsWith('sprite.') ? { contain: true } : {}) };
}

/** a picture and mirrored copies of it to its left and right, until the row covers 0 … width */
export function mirroredRow(art: Shape, width: number): Shape[] {
  const [x0, y0, x1, y1] = art.box;
  const step = x1 - x0;
  if (step <= 0) return [art];
  const out: Shape[] = [art];
  const copy = (k: number): Shape => {
    const a = x0 + k * step;
    const b = a + step;
    return { ...art, d: [0, a, y0, 1, b, y0, 1, b, y1, 1, a, y1, 3], box: [a, y0, b, y1], ...(k % 2 ? { mirror: true } : {}) };
  };
  for (let k = -1; x0 + (k + 1) * step > 0; k--) out.unshift(copy(k));
  for (let k = 1; x0 + k * step < width; k++) out.push(copy(k));
  return out;
}

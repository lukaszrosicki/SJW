// How a scene is cut into bitmaps (pure). Neighbouring layers that move together become one bitmap, and every tile is cut
// down to what is drawn in it (empty tiles are left out), so even K240 stays within the memory budget.
import type { Motion } from './anim/motion';
import type { CrowdAnim } from './crowd/anim';
import type { LayerFit } from './frame';
import type { Box, Shape, VecLayer, VecScene } from './types';

export const overlaps = (a: Box, b: Box): boolean => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];

export interface BakeGroup {
  /** ids of the merged layers, joined with + */
  id: string;
  parallax: number;
  parallaxY: number;
  z: number;
  /** drawn after the jumper */
  ahead?: boolean;
  /** size in layer px */
  w: number;
  h: number;
  shapes: Shape[];
  motion?: Motion;
  /** a crowd that moves: baked in groups of spectators */
  crowd?: CrowdAnim;
  /** how the bitmap is laid over what lies under it */
  blend?: 'screen';
  /** nothing is merged into it: it moves or its pictures change */
  alone?: boolean;
  /** a far layer scaled to a wider view (frame.ts): baked at scale × e */
  fit?: LayerFit;
}

const sameFit = (a?: LayerFit, b?: LayerFit): boolean => (!a && !b) || (!!a && !!b && a.e === b.e && a.ox === b.ox && a.oy === b.oy);

/**
 * Layers that follow each other (in z order) with the same parallax X and Y, the same blend and on the same side of the
 * jumper are merged; the group takes the z of its top layer. Light layers next to each other may share a bitmap: with "screen" the picture is the same either way.
 */
export function groupLayers(scene: VecScene, animated: (layer: VecLayer) => boolean = () => false): BakeGroup[] {
  const out: BakeGroup[] = [];
  for (const l of [...scene.layers].sort((a, b) => a.z - b.z)) {
    const last = out[out.length - 1];
    const alone = !!l.motion || !!l.crowd || animated(l);
    if (!alone && last && !last.alone && last.parallax === l.parallax && last.parallaxY === l.parallaxY && last.blend === l.blend && !!last.ahead === !!l.ahead && sameFit(last.fit, l.fit)) {
      last.id += `+${l.id}`;
      last.z = l.z;
      last.w = Math.max(last.w, l.w);
      last.h = Math.max(last.h, l.h);
      last.shapes = last.shapes.concat(l.shapes);
    } else out.push({ id: l.id, parallax: l.parallax, parallaxY: l.parallaxY, z: l.z, w: l.w, h: l.h, shapes: l.shapes, ...(l.motion ? { motion: l.motion } : {}), ...(l.blend ? { blend: l.blend } : {}), ...(l.ahead ? { ahead: true } : {}), ...(l.crowd ? { crowd: l.crowd } : {}), ...(alone ? { alone } : {}), ...(l.fit ? { fit: l.fit } : {}) });
  }
  return out;
}

export interface TilePlan {
  /** top-left corner and size, canvas px */
  px: number;
  py: number;
  w: number;
  h: number;
  /** indices of the shapes that reach into the tile, in draw order */
  shapes: number[];
}

/**
 * The tiles of a group at `scale` canvas px per layer px, none larger than `size` on a side. `floor` (layer px, per layer x)
 * cuts off what the camera never shows.
 */
export function planTiles(g: BakeGroup, scale: number, size: number, floor?: (x: number) => number): TilePlan[] {
  const W = Math.ceil(g.w * scale);
  const H = Math.ceil(g.h * scale);
  const cols = Math.ceil(W / size);
  const rows = Math.ceil(H / size);
  const cells = new Map<number, { box: Box; shapes: number[] }>();
  g.shapes.forEach((s, i) => {
    const x0 = Math.max(0, Math.floor(s.box[0] * scale));
    const y0 = Math.max(0, Math.floor(s.box[1] * scale));
    const x1 = Math.min(W, Math.ceil(s.box[2] * scale));
    const y1 = Math.min(H, Math.ceil(s.box[3] * scale));
    if (x1 <= x0 || y1 <= y0) return;
    for (let r = Math.floor(y0 / size); r <= Math.min(rows - 1, Math.floor((y1 - 1) / size)); r++) {
      for (let c = Math.floor(x0 / size); c <= Math.min(cols - 1, Math.floor((x1 - 1) / size)); c++) {
        const key = r * cols + c;
        const part: Box = [Math.max(x0, c * size), Math.max(y0, r * size), Math.min(x1, (c + 1) * size), Math.min(y1, (r + 1) * size)];
        const cell = cells.get(key);
        if (!cell) cells.set(key, { box: part, shapes: [i] });
        else {
          cell.box = [Math.min(cell.box[0], part[0]), Math.min(cell.box[1], part[1]), Math.max(cell.box[2], part[2]), Math.max(cell.box[3], part[3])];
          cell.shapes.push(i);
        }
      }
    }
  });
  const out: TilePlan[] = [];
  for (const [, c] of [...cells.entries()].sort((a, b) => a[0] - b[0])) {
    const [x0, y0, x1] = c.box;
    let y1 = c.box[3];
    if (floor) {
      let deepest = 0;
      for (let x = x0; x < x1 + FLOOR_STEP * scale; x += FLOOR_STEP * scale) deepest = Math.max(deepest, floor(Math.min(x, x1) / scale));
      y1 = Math.min(y1, Math.ceil(deepest * scale));
    }
    if (y1 > y0) out.push({ px: x0, py: y0, w: x1 - x0, h: y1 - y0, shapes: c.shapes });
  }
  return out;
}
/** how densely the floor is looked up across a tile, layer px */
const FLOOR_STEP = 8;

export const tileBytes = (tiles: readonly { w: number; h: number }[]): number => tiles.reduce((a, t) => a + t.w * t.h * 4, 0);

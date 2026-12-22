// The bake at load time: every layer group is rendered once into tiles at the screen's scale; the game then only moves the
// bitmaps with parallax, like the PNG layers. A layer with an animated picture gets its still part once and one small bitmap
// per frame for every part that changes.
import { dirtyRects } from './anim/dirty';
import type { Motion } from './anim/motion';
import { picturesAt, type Moving } from './anim/clips';
import { layerTiming } from './anim/timeline';
import { crowdGroups, posed, type CrowdAnim, type CrowdGroup } from './crowd/anim';
import { drawShape, type Pictures } from './render';
import { groupLayers, overlaps, planTiles, tileBytes, type BakeGroup, type TilePlan } from './tiles';
import type { Box, VecScene } from './types';
import type { LayerFit } from './frame';

export const VEC_TILE_PX = 1024;
/** light layers are cut finer: the lights are spread out, and what lies between them then costs nothing */
export const LIGHT_TILE_PX = 256;
/** the changing parts of one layer, all frames together: above this, frames are left out */
export const ANIM_MAX_BYTES = 192 * 1048576;
/** the largest small bitmap of a whole layer (VecBitmap.under), px */
const UNDER_PX = 2_600_000;
/** the grid on which changes are looked for, layer px */
const CELL = 16;
/** from this many shapes on a tile is drawn by the processor */
const DESK_SHAPES = 24;
/** the largest bitmap the changes are looked for in, px */
const PROBE_PX = 4_000_000;

export interface VecTile {
  canvas: HTMLCanvasElement;
  px: number;
  py: number;
}

export interface VecBitmap {
  id: string;
  parallax: number;
  parallaxY: number;
  z: number;
  /** drawn after the jumper */
  ahead?: boolean;
  /** size of the whole layer, canvas px */
  w: number;
  h: number;
  tiles: VecTile[];
  /** the whole layer in one small bitmap, `scale` of the size of the tiles: the camera drive shows ground no tile has */
  under?: { canvas: HTMLCanvasElement; scale: number };
  motion?: Motion;
  /** a light: laid over the picture with this blend */
  blend?: 'screen';
  /** a crowd that moves: its `tiles` are the whole crowd standing still (empty when it never does), the groups are for the
   *  moments it moves: groups of spectators in draw order, arms down and arms up */
  crowd?: { anim: CrowdAnim; groups: { group: CrowdGroup; tiles: VecTile[]; up: VecTile[] | null }[] };
  /** the parts that change, drawn over `tiles` (which have holes there): frames[i] is shown at frame i */
  anim?: { fps: number; frames: VecTile[][] };
  /** a far layer scaled to a wider view (frame.ts): its bitmap is e times larger; the game moves it by (ox, oy) grid px */
  fit?: LayerFit;
}

export interface VecBakeStats {
  ms: number;
  bytes: number;
  tiles: number;
  shapes: number;
  /** longest side of a tile, px */
  maxSide: number;
  /** of the bytes: the frames of animations */
  animBytes: number;
  /** of the bytes: the groups of moving crowds; and how many groups there are */
  crowdBytes: number;
  crowdGroups: number;
  frames: number;
  /** what was cut short */
  notes: string[];
}

export interface VecBake {
  layers: VecBitmap[];
  backdrop: string;
  scale: number;
  stats: VecBakeStats;
}

const canvasOf = (w: number, h: number): HTMLCanvasElement => {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
};

/** the cells of a layer that differ between the frames, as rectangles in layer px */
function changingParts(group: BakeGroup, count: number, picsOf: (frame: number) => Pictures): Box[] {
  const s = Math.min(1, Math.sqrt(PROBE_PX / (group.w * group.h)));
  const canvas = canvasOf(Math.max(1, Math.ceil(group.w * s)), Math.max(1, Math.ceil(group.h * s)));
  const g = canvas.getContext('2d', { willReadFrequently: true })!;
  const cols = Math.ceil(group.w / CELL);
  const rows = Math.ceil(group.h / CELL);
  const mask = new Uint8Array(cols * rows);
  let first: Uint8ClampedArray | null = null;
  for (let i = 0; i < count; i++) {
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, canvas.width, canvas.height);
    g.setTransform(s, 0, 0, s, 0, 0);
    const pics = picsOf(i);
    for (const shape of group.shapes) drawShape(g, shape, pics);
    const data = g.getImageData(0, 0, canvas.width, canvas.height).data;
    if (!first) {
      first = data;
      continue;
    }
    for (let p = 0; p < data.length; p += 4) {
      if (Math.abs(data[p]! - first[p]!) <= 2 && Math.abs(data[p + 1]! - first[p + 1]!) <= 2 && Math.abs(data[p + 2]! - first[p + 2]!) <= 2 && Math.abs(data[p + 3]! - first[p + 3]!) <= 2) continue;
      const x = Math.floor((p / 4) % canvas.width / s / CELL);
      const y = Math.floor(Math.floor(p / 4 / canvas.width) / s / CELL);
      // with a margin: the edges of a moving shape reach a little further at the full scale
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        const cx = x + dx;
        const cy = y + dy;
        if (cx >= 0 && cy >= 0 && cx < cols && cy < rows) mask[cy * cols + cx] = 1;
      }
    }
  }
  return dirtyRects(mask, cols, rows).map((r) => [r.x * CELL, r.y * CELL, Math.min(group.w, (r.x + r.w) * CELL), Math.min(group.h, (r.y + r.h) * CELL)] as Box);
}

export function bakeVector(scene: VecScene, scale: number, tileSize = VEC_TILE_PX, pics: Pictures = () => undefined, clips: ReadonlyMap<string, Moving> = new Map()): VecBake {
  const t0 = performance.now();
  const layers: VecBitmap[] = [];
  const stats: VecBakeStats = { ms: 0, bytes: 0, tiles: 0, shapes: 0, maxSide: 0, animBytes: 0, crowdBytes: 0, crowdGroups: 0, frames: 0, notes: [] };
  // one pixel of every tile ends up here: reading it back makes the browser finish the drawing, so the time is honest
  const probe = canvasOf(1, 1);
  const pg = probe.getContext('2d', { willReadFrequently: true })!;
  /** a tile of the group: the shapes of the plan, its corner at (px, py) canvas px */
  /** canvas px per layer px of a group: a far layer scaled to a wider view is baked larger (frame.ts) */
  const scaleOf = (group: BakeGroup): number => scale * (group.fit?.e ?? 1);
  // many small paths are drawn about three times faster by the processor than by the graphics card: they go to one shared
  // buffer first, and the finished tile is copied to the card
  let desk: CanvasRenderingContext2D | null = null;
  const paint = (group: BakeGroup, t: TilePlan, lookup: Pictures): VecTile => {
    const sc = scaleOf(group);
    const canvas = canvasOf(t.w, t.h);
    const own = canvas.getContext('2d')!;
    const many = t.shapes.length >= DESK_SHAPES && t.w <= tileSize && t.h <= tileSize;
    if (many) desk ??= canvasOf(tileSize, tileSize).getContext('2d', { willReadFrequently: true })!;
    const g = many ? desk! : own;
    if (many) {
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.clearRect(0, 0, t.w, t.h);
    }
    g.setTransform(sc, 0, 0, sc, -t.px, -t.py);
    for (const i of t.shapes) drawShape(g, group.shapes[i]!, lookup);
    if (many) own.drawImage(g.canvas, 0, 0, t.w, t.h, 0, 0, t.w, t.h);
    pg.drawImage(canvas, 0, 0, 1, 1, 0, 0, 1, 1);
    stats.maxSide = Math.max(stats.maxSide, t.w, t.h);
    return { canvas, px: t.px, py: t.py };
  };
  // a spectator's picture is always still: an animated one would bake the whole stand once per frame
  const moving = (s: { image?: string; fan?: unknown }): Moving | undefined => (s.image === undefined || s.fan ? undefined : clips.get(s.image));
  /** one picture of a group of spectators: tiles cut to what is drawn */
  const crowdPicture = (group: BakeGroup, shapes: BakeGroup['shapes']): VecTile[] => {
    const part = { ...group, shapes };
    const plan = planTiles(part, scaleOf(group), tileSize);
    const bytes = tileBytes(plan);
    stats.bytes += bytes;
    stats.crowdBytes += bytes;
    stats.tiles += plan.length;
    return plan.map((t) => paint(part, t, pics));
  };
  for (const group of groupLayers(scene, (l) => l.shapes.some((s) => !!moving(s)))) {
    const sc = scaleOf(group);
    const fit = group.fit ? { fit: group.fit } : {};
    if (group.crowd) {
      const groups = crowdGroups(group.shapes).map((g) => {
        const arms = g.shapes.some((s) => !!s.fan?.up);
        return { group: g, tiles: crowdPicture(group, g.shapes), up: arms ? crowdPicture(group, g.shapes.map((s) => posed(s, { dy: 0, up: true }))) : null };
      });
      stats.shapes += group.shapes.length;
      stats.crowdGroups += groups.length;
      layers.push({ id: group.id, parallax: group.parallax, parallaxY: group.parallaxY, z: group.z, w: Math.ceil(group.w * sc), h: Math.ceil(group.h * sc), tiles: group.crowd.during === 'none' ? crowdPicture(group, groups.flatMap((g) => g.group.shapes)) : [], crowd: { anim: group.crowd, groups }, ...fit, ...(group.motion ? { motion: group.motion } : {}), ...(group.ahead ? { ahead: true } : {}) });
      continue;
    }
    // only the ground has to follow the camera's reach; the parallax layers are as large as the camera needs. A layer that
    // moves may show rows the camera could not reach standing still
    const plan = planTiles(group, sc, group.blend ? Math.min(tileSize, LIGHT_TILE_PX) : tileSize, group.parallax === 1 && group.parallaxY === 1 && !group.motion ? scene.floor : undefined);
    const timing = layerTiming(group.shapes.map(moving).filter((m): m is Moving => !!m));
    const lookup = (i: number): Pictures => picturesAt(i / timing.fps, pics, clips);
    const tiles = plan.map((t) => paint(group, t, lookup(0)));
    stats.bytes += tileBytes(plan);
    stats.tiles += plan.length;
    stats.shapes += group.shapes.length;
    const bitmap: VecBitmap = { id: group.id, parallax: group.parallax, parallaxY: group.parallaxY, z: group.z, w: Math.ceil(group.w * sc), h: Math.ceil(group.h * sc), tiles, ...fit, ...(group.motion ? { motion: group.motion } : {}), ...(group.blend ? { blend: group.blend } : {}), ...(group.ahead ? { ahead: true } : {}) };
    if (scene.floor && group.parallax === 1 && group.parallaxY === 1 && !group.motion && !group.blend && tileBytes(planTiles(group, sc, tileSize)) > tileBytes(plan) * 1.02) {
      const s = Math.min(0.5, Math.sqrt(UNDER_PX / (bitmap.w * bitmap.h)));
      const canvas = canvasOf(Math.ceil(bitmap.w * s), Math.ceil(bitmap.h * s));
      const g = canvas.getContext('2d')!;
      g.setTransform(sc * s, 0, 0, sc * s, 0, 0);
      for (const shape of group.shapes) drawShape(g, shape, pics);
      bitmap.under = { canvas, scale: s };
      stats.bytes += canvas.width * canvas.height * 4;
    }
    const parts = timing.count > 1 ? changingParts(group, timing.count, lookup) : [];
    if (parts.length) {
      const px: Box[] = parts.map(([x0, y0, x1, y1]) => [Math.floor(x0 * sc), Math.floor(y0 * sc), Math.ceil(x1 * sc), Math.ceil(y1 * sc)]);
      for (const t of tiles) {
        const g = t.canvas.getContext('2d')!;
        g.setTransform(1, 0, 0, 1, 0, 0);
        for (const [x0, y0, x1, y1] of px) g.clearRect(x0 - t.px, y0 - t.py, x1 - x0, y1 - y0);
      }
      const pieces: TilePlan[] = [];
      for (const [x0, y0, x1, y1] of px) {
        for (let y = y0; y < y1; y += tileSize) {
          for (let x = x0; x < x1; x += tileSize) {
            const w = Math.min(tileSize, x1 - x);
            const h = Math.min(tileSize, y1 - y);
            const box: Box = [x / sc, y / sc, (x + w) / sc, (y + h) / sc];
            pieces.push({ px: x, py: y, w, h, shapes: group.shapes.flatMap((s, i) => (overlaps(s.box, box) ? [i] : [])) });
          }
        }
      }
      const one = tileBytes(pieces);
      const step = Math.max(1, Math.ceil((one * timing.count) / ANIM_MAX_BYTES));
      const count = Math.max(1, Math.floor(timing.count / step));
      if (step > 1) stats.notes.push(`animacja warstwy ${group.id}: co ${step}. klatka (limit ${ANIM_MAX_BYTES / 1048576} MB)`);
      const frames = Array.from({ length: count }, (_, i) => pieces.map((p) => paint(group, p, lookup(i * step))));
      bitmap.anim = { fps: (timing.fps * count) / timing.count, frames };
      stats.bytes += one * count;
      stats.animBytes += one * count;
      stats.tiles += pieces.length * count;
      stats.frames += count;
    }
    layers.push(bitmap);
  }
  pg.getImageData(0, 0, 1, 1);
  stats.ms = performance.now() - t0;
  return { layers, backdrop: scene.backdrop, scale, stats };
}

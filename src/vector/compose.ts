// One frame of the hill as the game composes it, for the editor previews and hill-render.html (DOM): the backdrop, the vector
// layers moved with their parallax X / Y, the hill's own PNG layers by z, and optionally the physics lines (the same overlay as
// the game's ?lines=1). Camera (gx, gy) in grid px, n device px per grid px.
import { pngFit, type PackLayer } from './packLayers';
import type { HillProfile, HillReport } from '../sim';
import { motionParts } from './anim/motion';
import { posedShapes, type CrowdReaction } from './crowd/anim';
import { CAMERA_AT } from './frame';
import { drawShapes, type Pictures } from './render';
import type { VecScene } from './types';

export interface ComposeOpts {
  n: number;
  gx: number;
  gy: number;
  /** the hill's own PNG layers and their loaded pictures */
  pngLayers?: readonly PackLayer[];
  png?: (file: string) => HTMLImageElement | undefined;
  /** pictures of the manual SVG layers */
  pics?: Pictures;
  /** the moment the motion of the layers is shown at, seconds (missing = at rest) */
  time?: number;
  /** a reaction of the crowds to a landing, on the clock of `time` */
  reaction?: CrowdReaction | null;
  /** a vector layer (`vec-<id>`) or a PNG layer id switched off in the preview */
  hidden?: (id: string) => boolean;
  /** the physics profile moved on the grid (PackConfig.profileOffset): the world layers follow it */
  offset?: { dx: number; dy: number };
  /** the painted canvas of the hill, grid px: far PNG layers are then fitted to the view as in the game (packLayers.ts pngFit) */
  grid?: { w: number; h: number };
}

/** draws the frame into the whole canvas */
export function composeFrame(ctx: CanvasRenderingContext2D, scene: VecScene | null, o: ComposeOpts): void {
  const c = ctx.canvas;
  const { n, gx, gy } = o;
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = scene?.backdrop ?? '#101820';
  ctx.fillRect(0, 0, c.width, c.height);
  // `ahead`: the layers in front of the jumper lie over everything else, as in the game
  const items: { z: number; ahead?: boolean; draw: () => void }[] = [];
  for (const l of scene?.layers ?? []) {
    if (o.hidden?.(`vec-${l.id}`)) continue;
    const world = l.parallax === 1 && l.parallaxY === 1;
    // a far layer in a view wider than its design view: drawn e times larger and moved by its fit (frame.ts), as in the game
    const e = l.fit?.e ?? 1;
    const dx = world ? (o.offset?.dx ?? 0) * n : Math.round((l.fit?.ox ?? 0) * n);
    const dy = world ? (o.offset?.dy ?? 0) * n : Math.round((l.fit?.oy ?? 0) * n);
    const ox = dx - Math.round(l.parallax * gx * n);
    const oy = dy - Math.round(l.parallaxY * gy * n);
    items.push({
      z: l.z,
      ahead: l.ahead,
      draw: () => {
        const shapes = l.crowd && o.time !== undefined ? posedShapes(l.shapes, l.crowd, o.time, o.reaction) : l.shapes;
        for (const part of motionParts(o.time === undefined ? undefined : l.motion, o.time ?? 0, l.w * e)) {
          const x = ox + Math.round(part.dx * n);
          const y = oy + Math.round(part.dy * n);
          ctx.save();
          ctx.globalAlpha = part.alpha;
          if (part.strip) {
            ctx.setTransform(1, 0, 0, 1, 0, 0);
            ctx.beginPath();
            ctx.rect(x + Math.round(part.strip[0] * n), 0, Math.round(part.strip[1] * n) - Math.round(part.strip[0] * n), c.height);
            ctx.clip();
          }
          drawShapes(ctx, shapes, n * e, x, y, { w: c.width, h: c.height }, o.pics);
          ctx.restore();
        }
      },
    });
  }
  for (const l0 of o.pngLayers ?? []) {
    if (o.hidden?.(l0.id)) continue;
    const img = o.png?.(l0.file);
    if (!img) continue;
    const view = { w: c.width / n, h: c.height / n };
    const k = o.grid ? pngFit(l0, { w: img.naturalWidth, h: img.naturalHeight }, n, view, o.grid, l0.scale ?? 1) : l0;
    items.push({
      z: k.z,
      draw: () => ctx.drawImage(img, Math.round(k.offsetX * n) - Math.round(k.parallaxX * gx * n), Math.round(k.offsetY * n) - Math.round(k.parallaxY * gy * n), (img.naturalWidth / k.k) * n, (img.naturalHeight / k.k) * n),
    });
  }
  items.sort((a, b) => Number(!!a.ahead) - Number(!!b.ahead) || a.z - b.z).forEach((it) => it.draw());
  ctx.restore();
}

/** the game's ?lines=1 overlay: the column table the physics runs on, the edge, P / K / HS; (cx, cy) = camera in canvas px */
export function drawPhysicsLines(ctx: CanvasRenderingContext2D, profile: HillProfile, rep: Pick<HillReport, 'P' | 'K' | 'HS'> | null, cx: number, cy: number, n: number): void {
  const W = ctx.canvas.width;
  const H = ctx.canvas.height;
  const edgeX = profile.takeoffEdgeX;
  const from = Math.max(1, Math.floor(cx / n) - 1);
  const to = Math.min(profile.groundY.length - 2, Math.ceil((cx + W) / n) + 1);
  const line = Math.max(1, Math.round(n / 2));
  const path = (a: number, b: number): void => {
    ctx.beginPath();
    for (let x = a; x <= b; x++) {
      const y = (profile.groundY[x] as number) * n - cy + n / 2;
      if (x === a) ctx.moveTo(x * n - cx, y);
      else ctx.lineTo(x * n - cx, y);
      ctx.lineTo((x + 1) * n - cx, y);
    }
  };
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.lineJoin = 'miter';
  for (const [a, b, col] of [[from, Math.min(to, edgeX), '#2a5bff'], [Math.max(from, edgeX), to, '#000000']] as const) {
    if (b <= a) continue;
    path(a, b);
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = line + 2 * Math.max(1, Math.round(n / 4));
    ctx.stroke();
    path(a, b);
    ctx.strokeStyle = col;
    ctx.lineWidth = line;
    ctx.stroke();
  }
  ctx.fillStyle = '#ff0000';
  ctx.fillRect(edgeX * n - cx + n / 2 - line / 2, profile.takeoffEdgeY * n - cy, line, 12 * n);
  const s = profile.pk / 4;
  ctx.font = `${Math.max(8, 4 * n)}px system-ui, sans-serif`;
  ctx.textBaseline = 'bottom';
  for (const [name, pt] of [['P', rep?.P], ['K', rep?.K], ['HS', rep?.HS]] as const) {
    if (!pt) continue;
    const px = edgeX + pt.x / s;
    const x = px * n - cx;
    const y = (profile.groundY[Math.round(px)] as number) * n - cy;
    if (x < -50 || x > W + 50 || y < -50 || y > H + 50) continue;
    ctx.fillStyle = name === 'K' ? '#ff2a2a' : '#ffd23f';
    ctx.fillRect(x - line / 2, y - 12 * n, line, 12 * n);
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#000000';
    ctx.lineWidth = 3;
    ctx.strokeText(name, x + 2 * n, y - 10 * n);
    ctx.fillText(name, x + 2 * n, y - 10 * n);
  }
  ctx.restore();
}

/** the game camera (PackRenderer.camera) for a jumper at (x, y), grid px: it stands at CAMERA_AT, clamped to the canvas */
export function cameraAt(x: number, y: number, canvas: { w: number; h: number }, fov: { w: number; h: number }): { gx: number; gy: number } {
  return {
    gx: Math.max(0, Math.min(canvas.w - fov.w, x - fov.w * CAMERA_AT.x)),
    gy: Math.max(0, Math.min(canvas.h - fov.h, y - fov.h * CAMERA_AT.y)),
  };
}

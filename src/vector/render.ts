// Drawing shapes with Canvas 2D (anti-aliased, any scale). With bake.ts the only part of the vector engine that touches the DOM.
import { overlaps } from './tiles';
import type { Box, Paint, PathData, Shape } from './types';

type Ctx = CanvasRenderingContext2D;

function trace(g: Ctx, d: PathData): void {
  g.beginPath();
  for (let i = 0; i < d.length; ) {
    const op = d[i++];
    if (op === 0) g.moveTo(d[i++]!, d[i++]!);
    else if (op === 1) g.lineTo(d[i++]!, d[i++]!);
    else if (op === 2) g.bezierCurveTo(d[i++]!, d[i++]!, d[i++]!, d[i++]!, d[i++]!, d[i++]!);
    else g.closePath();
  }
}

function paintOf(g: Ctx, p: Paint): string | CanvasGradient {
  if (typeof p === 'string') return p;
  const grad = p.kind === 'linear' ? g.createLinearGradient(p.x0, p.y0, p.x1, p.y1) : g.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.r);
  for (const [at, color] of p.stops) grad.addColorStop(at, color);
  return grad;
}

/** the loaded pictures of manual SVG layers, by file name */
export type Pictures = (file: string) => CanvasImageSource | undefined;

/** the spectators are the same few small pictures many times over: each is rasterised once per size */
const sprites = new WeakMap<object, Map<string, HTMLCanvasElement>>();
const MAX_SPRITES = 200;

function sprite(img: CanvasImageSource, w: number, h: number): HTMLCanvasElement {
  let sizes = sprites.get(img as object);
  if (!sizes) sprites.set(img as object, (sizes = new Map()));
  const key = `${w}x${h}`;
  let c = sizes.get(key);
  if (!c) {
    if (sizes.size >= MAX_SPRITES) sizes.clear();
    c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    c.getContext('2d')!.drawImage(img, 0, 0, w, h);
    sizes.set(key, c);
  }
  return c;
}

export function drawShape(g: Ctx, s: Shape, pics?: Pictures): void {
  if (!s.blend) return paintShape(g, s, pics);
  const was = g.globalCompositeOperation;
  g.globalCompositeOperation = s.blend;
  paintShape(g, s, pics);
  g.globalCompositeOperation = was;
}

function paintShape(g: Ctx, s: Shape, pics?: Pictures): void {
  if (s.image !== undefined) {
    // a manual layer: the browser draws the SVG at the target scale (crisp vectors); missing picture = nothing
    const img = pics?.(s.image);
    if (!img) return;
    if (s.fan) {
      const m = g.getTransform();
      const [x0, y0, x1, y1] = s.box;
      g.drawImage(sprite(img, Math.max(1, Math.round((x1 - x0) * m.a)), Math.max(1, Math.round((y1 - y0) * m.d))), x0, y0, x1 - x0, y1 - y0);
      return;
    }
    if (s.turn) {
      const [x0, y0, x1, y1] = s.turn.rect;
      g.save();
      g.translate((x0 + x1) / 2, (y0 + y1) / 2);
      g.rotate((s.turn.angle * Math.PI) / 180);
      g.drawImage(img, (x0 - x1) / 2, (y0 - y1) / 2, x1 - x0, y1 - y0);
      g.restore();
      return;
    }
    if (s.mirror && !s.tile) {
      g.save();
      g.translate(s.box[0] + s.box[2], 0);
      g.scale(-1, 1);
      g.drawImage(img, s.box[0], s.box[1], s.box[2] - s.box[0], s.box[3] - s.box[1]);
      g.restore();
      return;
    }
    if (s.contain) {
      const [x0, y0, x1, y1] = s.box;
      const { width, height } = img as HTMLImageElement;
      const k = width && height ? Math.min((x1 - x0) / width, (y1 - y0) / height) : 0;
      const w = k ? width * k : x1 - x0;
      const h = k ? height * k : y1 - y0;
      g.drawImage(img, (x0 + x1 - w) / 2, y1 - h, w, h);
      return;
    }
    if (!s.tile) {
      g.drawImage(img, s.box[0], s.box[1], s.box[2] - s.box[0], s.box[3] - s.box[1]);
      return;
    }
    // a texture: whole tiles from the layer's origin, cut to the shape
    const [w, h] = s.tile;
    g.save();
    if (s.clip) {
      trace(g, s.clip);
      g.clip();
    }
    for (let y = Math.floor(s.box[1] / h) * h; y < s.box[3]; y += h) {
      for (let x = Math.floor(s.box[0] / w) * w; x < s.box[2]; x += w) g.drawImage(img, x, y, w, h);
    }
    g.restore();
    return;
  }
  if (s.clip) {
    g.save();
    trace(g, s.clip);
    g.clip();
  }
  if (s.text) {
    g.fillStyle = s.text.color;
    g.font = `bold ${s.text.size}px system-ui, sans-serif`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    if (s.text.angle) {
      g.save();
      g.translate(s.text.x, s.text.y);
      g.rotate(s.text.angle);
      g.fillText(s.text.value, 0, 0);
      g.restore();
    } else g.fillText(s.text.value, s.text.x, s.text.y);
  } else {
    trace(g, s.d);
    if (s.fill !== undefined) {
      g.fillStyle = paintOf(g, s.fill);
      g.fill();
    }
    if (s.stroke) {
      g.strokeStyle = paintOf(g, s.stroke.paint);
      g.lineWidth = s.stroke.width;
      g.lineCap = s.stroke.cap ?? 'butt';
      g.lineJoin = s.stroke.join ?? 'miter';
      g.stroke();
    }
  }
  if (s.clip) g.restore();
}

/**
 * Draws the shapes with `scale` canvas px per layer px; (ox, oy) is where the layer's origin lands on the canvas. Shapes that
 * cannot be seen in the canvas rectangle `view` are skipped.
 */
export function drawShapes(g: Ctx, shapes: readonly Shape[], scale: number, ox: number, oy: number, view: { w: number; h: number }, pics?: Pictures): void {
  const seen: Box = [-ox / scale, -oy / scale, (view.w - ox) / scale, (view.h - oy) / scale];
  g.save();
  g.setTransform(scale, 0, 0, scale, ox, oy);
  for (const s of shapes) if (overlaps(s.box, seen)) drawShape(g, s, pics);
  g.restore();
}

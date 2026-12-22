// The whole hill as one PNG: every visible layer put together in draw order, in the grid of the profile canvas, with the
// camera at its origin (so a parallax layer lies at its own offset). planExport is pure; composeLayers is the DOM part.
import { drawOrder, type PackLayer } from '../vector/packLayers';

export interface ExportPlan {
  /** picture size, px */
  width: number;
  height: number;
  /** picture px per grid px */
  scale: number;
  /** layers back to front: where each one lands in the picture, px */
  items: { layer: PackLayer; x: number; y: number; w: number; h: number }[];
  /** layers left out because their picture is not loaded */
  missing: string[];
}

export interface ExportSize {
  w: number;
  h: number;
}

/** browsers refuse larger canvases (and the picture would be useless anyway) */
export const MAX_EXPORT_SIDE = 16384;

/**
 * the picture covers the profile canvas plus every terrain layer (parallax 1) that sticks out of it; backgrounds with their own
 * parallax are cut to that frame. The scale is the largest k of the layers, so no layer loses pixels.
 */
export function planExport(layers: readonly PackLayer[], size: (file: string) => ExportSize | null, canvas: ExportSize, profileOffset = { dx: 0, dy: 0 }): ExportPlan {
  const shown = drawOrder(layers as PackLayer[]);
  const missing: string[] = [];
  let x0 = profileOffset.dx;
  let y0 = profileOffset.dy;
  let x1 = x0 + canvas.w;
  let y1 = y0 + canvas.h;
  let k = 1;
  const found: { layer: PackLayer; s: ExportSize }[] = [];
  for (const layer of shown) {
    const s = size(layer.file);
    if (!s) {
      missing.push(layer.id);
      continue;
    }
    found.push({ layer, s });
    k = Math.max(k, layer.k);
    if (layer.parallaxX !== 1 || layer.parallaxY !== 1) continue;
    x0 = Math.min(x0, layer.offsetX);
    y0 = Math.min(y0, layer.offsetY);
    x1 = Math.max(x1, layer.offsetX + s.w / layer.k);
    y1 = Math.max(y1, layer.offsetY + s.h / layer.k);
  }
  const scale = Math.max(1, Math.min(k, Math.floor(MAX_EXPORT_SIDE / Math.max(x1 - x0, y1 - y0))));
  return {
    width: Math.ceil((x1 - x0) * scale),
    height: Math.ceil((y1 - y0) * scale),
    scale,
    missing,
    items: found.map(({ layer, s }) => ({
      layer,
      x: Math.round((layer.offsetX - x0) * scale),
      y: Math.round((layer.offsetY - y0) * scale),
      w: Math.round((s.w / layer.k) * scale),
      h: Math.round((s.h / layer.k) * scale),
    })),
  };
}

/** draws the plan on a new canvas (transparent where no layer is); brightness and the SJ3 mirror as the game applies them */
export function composeLayers(plan: ExportPlan, image: (file: string) => CanvasImageSource | null): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = plan.width;
  c.height = plan.height;
  const ctx = c.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  for (const it of plan.items) {
    const img = image(it.layer.file);
    if (!img) continue;
    ctx.save();
    if (it.layer.brightness !== 100) ctx.filter = `brightness(${it.layer.brightness}%)`;
    if (it.layer.mirror) {
      // SJ3 bkmirror: a 1024 px picture mirrors its columns 0..671 and 672..1023 each in place, any other the whole width
      const grid = it.w / plan.scale;
      const parts: [number, number][] = grid === 1024 ? [[0, 672], [672, 352]] : [[0, grid]];
      for (const [from, len] of parts) {
        ctx.save();
        ctx.beginPath();
        ctx.rect(it.x + from * plan.scale, it.y, len * plan.scale, it.h);
        ctx.clip();
        ctx.translate(2 * it.x + (2 * from + len) * plan.scale, 0);
        ctx.scale(-1, 1);
        ctx.drawImage(img, it.x, it.y, it.w, it.h);
        ctx.restore();
      }
    } else ctx.drawImage(img, it.x, it.y, it.w, it.h);
    ctx.restore();
  }
  return c;
}

export function downloadCanvas(c: HTMLCanvasElement, name: string): Promise<void> {
  return new Promise((ok, fail) =>
    c.toBlob((blob) => {
      if (!blob) {
        fail(new Error('przeglądarka nie zrobiła PNG (za duży obraz?)'));
        return;
      }
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = name;
      a.click();
      window.setTimeout(() => URL.revokeObjectURL(a.href), 10000);
      ok();
    }, 'image/png'),
  );
}

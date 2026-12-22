// Scenery 2.0: a vector scene (or some of its layers) as an SVG document — the design format (SPECIFICATION §8): viewBox in grid
// px like the profile SVG, one group per layer, stable ids and a data-role on every shape, so it can be opened in Inkscape, laid
// over the profile and compared by diff. The game never draws this: it bakes the same shapes with Canvas 2D (bake.ts).
// Pure, no DOM. The import (round-trip) is stage 6.
import type { ArtInput } from './input';
import type { Paint, PathData, Shape, VecLayer } from './types';

const n = (v: number): string => String(Math.round(v * 100) / 100);
const esc = (s: string): string => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export function pathText(d: PathData): string {
  const out: string[] = [];
  for (let i = 0; i < d.length; ) {
    const op = d[i++];
    if (op === 0) out.push(`M${n(d[i++]!)} ${n(d[i++]!)}`);
    else if (op === 1) out.push(`L${n(d[i++]!)} ${n(d[i++]!)}`);
    else if (op === 2) out.push(`C${[0, 1, 2, 3, 4, 5].map(() => n(d[i++]!)).join(' ')}`);
    else out.push('Z');
  }
  return out.join('');
}

export interface SvgExportOptions {
  /** the viewBox, grid px */
  w: number;
  h: number;
  /** fills the background */
  backdrop?: string;
  /** a comment at the top (where it came from) */
  note?: string;
  /** extra markup on top of everything (e.g. the physics profile as an overlay) */
  overlay?: string;
  /** names the groups so that Inkscape and Affinity show them as layers */
  label?: (id: string) => string;
  /** where a layer's origin lies in the document (the parallax layers as the camera of a frame shows them) */
  offset?: (layer: VecLayer) => [number, number];
  /** the text of a manual layer's SVG file: it is put into the layer's group, in the rectangle of its place */
  file?: (name: string) => string | undefined;
}

/** the layers as one SVG; a layer group carries its parallax, every shape its role (`data-role`, missing role = "v1") */
export function scenesToSvg(layers: readonly VecLayer[], o: SvgExportOptions): string {
  const defs: string[] = [];
  let ids = 0;
  const paint = (p: Paint): string => {
    if (typeof p === 'string') return p;
    const id = `g${ids++}`;
    const stops = p.stops.map(([at, c]) => `<stop offset="${n(at)}" stop-color="${c}"/>`).join('');
    defs.push(
      p.kind === 'linear'
        ? `<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="${n(p.x0)}" y1="${n(p.y0)}" x2="${n(p.x1)}" y2="${n(p.y1)}">${stops}</linearGradient>`
        : `<radialGradient id="${id}" gradientUnits="userSpaceOnUse" cx="${n(p.x)}" cy="${n(p.y)}" r="${n(p.r)}">${stops}</radialGradient>`,
    );
    return `url(#${id})`;
  };
  const body: string[] = [];
  for (const layer of layers) {
    const count: Record<string, number> = {};
    const name = o.label ? esc(o.label(layer.id)) : '';
    const [dx, dy] = o.offset?.(layer) ?? [0, 0];
    const asLayer = name ? ` inkscape:groupmode="layer" inkscape:label="${name}" serif:id="${name}"` : '';
    const moved = dx || dy ? ` transform="translate(${n(dx)} ${n(dy)})"` : '';
    body.push(`<g id="vec-${layer.id}${layer.housing ? '-housing' : ''}" data-parallax="${layer.parallax}" data-parallax-y="${layer.parallaxY}" data-z="${layer.z}"${asLayer}${moved}>`);
    for (const s of layer.shapes) {
      if (s.image !== undefined) {
        const text = o.file?.(s.image);
        if (s.tile) {
          if (text !== undefined) body.push(tiledSvg(s, text, `vec-${layer.id}`, ids++, defs));
          continue;
        }
        const nested = text === undefined ? '' : nestedSvg(text, s.turn?.rect ?? s.box, `vec-${layer.id}`);
        if (!nested) continue;
        const turned = s.turn ? `<g transform="rotate(${n(s.turn.angle)} ${n((s.turn.rect[0] + s.turn.rect[2]) / 2)} ${n((s.turn.rect[1] + s.turn.rect[3]) / 2)})">${nested}</g>` : nested;
        body.push(s.blend ? `<g style="mix-blend-mode:${s.blend}">${turned}</g>` : turned);
      } else body.push(shapeText(s, layer.id, count, paint, defs, () => `c${ids++}`));
    }
    body.push('</g>');
  }
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    o.note ? `<!-- ${esc(o.note).replace(/--/g, '—')} -->` : '',
    `<svg xmlns="http://www.w3.org/2000/svg"${o.label ? ' xmlns:inkscape="http://www.inkscape.org/namespaces/inkscape" xmlns:serif="http://www.serif.com/"' : ''} viewBox="0 0 ${n(o.w)} ${n(o.h)}" width="${n(o.w)}" height="${n(o.h)}">`,
    defs.length ? `<defs>${defs.join('')}</defs>` : '',
    o.backdrop ? `<rect id="backdrop" width="100%" height="100%" fill="${o.backdrop}"/>` : '',
    ...body,
    o.overlay ?? '',
    '</svg>',
    '',
  ]
    .filter((l) => l !== '')
    .join('\n');
}

/** a texture shape as a path filled with a pattern of the file */
function tiledSvg(s: Shape, text: string, prefix: string, id: number, defs: string[]): string {
  const [w, h] = s.tile!;
  defs.push(`<pattern id="t${id}" patternUnits="userSpaceOnUse" width="${n(w)}" height="${n(h)}">${nestedSvg(text, [0, 0, w, h], `${prefix}-t${id}`)}</pattern>`);
  return `<path data-role="${s.role ?? 'texture'}" d="${pathText(s.clip ?? s.d)}" fill="url(#t${id})"/>`;
}

/**
 * An SVG file as a nested <svg> filling `box` (stretched, as the game draws it). Its ids get `prefix`, so that gradients and clips
 * of two files do not take each other's place; its own namespaces and root style stay with it.
 */
export function nestedSvg(text: string, box: readonly number[], prefix: string): string {
  const clean = text.replace(/<\?xml[\s\S]*?\?>/g, '').replace(/<!DOCTYPE[^>]*>/gi, '').replace(/<!--[\s\S]*?-->/g, '');
  const root = /<svg\b([^>]*)>/i.exec(clean);
  const end = clean.lastIndexOf('</svg>');
  if (!root || end < 0) return '';
  const attrs = root[1] ?? '';
  const get = (name: string): string | undefined => new RegExp(`(?:^|\\s)${name}\\s*=\\s*"([^"]*)"`).exec(attrs)?.[1];
  const vb = get('viewBox') ?? `0 0 ${parseFloat(get('width') ?? '0') || 0} ${parseFloat(get('height') ?? '0') || 0}`;
  const spaces = [...attrs.matchAll(/xmlns:(?!inkscape\b|serif\b)[\w-]+\s*=\s*"[^"]*"/g)].map((m) => m[0]);
  const style = get('style');
  const inner = clean
    .slice(root.index + root[0].length, end)
    .replace(/(\s)id="([^"]+)"/g, `$1id="${prefix}-$2"`)
    .replace(/url\(#([^)"']+)\)/g, `url(#${prefix}-$1)`)
    .replace(/((?:xlink:)?href)="#([^"]+)"/g, `$1="#${prefix}-$2"`);
  const [x0, y0, x1, y1] = box as [number, number, number, number];
  return `<svg ${spaces.join(' ')} x="${n(x0)}" y="${n(y0)}" width="${n(x1 - x0)}" height="${n(y1 - y0)}" viewBox="${vb}" preserveAspectRatio="none" overflow="visible"${style ? ` style="${style}"` : ''}>${inner}</svg>`;
}

/** the lines of the hill as a layer to draw over (not part of the picture): the physics profile, the edge and the guide lines */
export function referenceLayer(input: ArtInput, colour: (guide: string) => string): string {
  const poly = (pts: readonly (readonly [number, number])[], stroke: string, id: string, closed = false): string =>
    `<path id="ref-${id}" d="${pts.map(([x, y], i) => `${i ? 'L' : 'M'}${n(x)} ${n(y)}`).join('')}${closed ? 'Z' : ''}" fill="none" stroke="${stroke}" stroke-width="0.6"/>`;
  const lines = [
    poly(input.inrun, '#0000FF', 'najazd'),
    poly(input.landing, '#000000', 'zeskok'),
    poly([[input.edge.x, input.edge.y], [input.edge.x, input.edge.y + 10]], '#FF0000', 'prog'),
    ...Object.entries(input.guides).map(([id, g]) => poly(g.pts, colour(id), id, g.closed)),
  ];
  return `<g id="pomocnicze" inkscape:groupmode="layer" inkscape:label="POMOCNICZE (nie eksportuj)" serif:id="POMOCNICZE (nie eksportuj)">\n${lines.join('\n')}\n</g>`;
}

function shapeText(s: Shape, layer: string, count: Record<string, number>, paint: (p: Paint) => string, defs: string[], clipId: () => string): string {
  const role = s.role ?? 'v1';
  const i = (count[role] = (count[role] ?? 0) + 1);
  const attrs = [`id="${layer}-${role}-${i}"`, `data-role="${role}"`];
  if (s.clip) {
    const id = clipId();
    defs.push(`<clipPath id="${id}"><path d="${pathText(s.clip)}"/></clipPath>`);
    attrs.push(`clip-path="url(#${id})"`);
  }
  if (s.blend) attrs.push(`style="mix-blend-mode:${s.blend}"`);
  if (s.text) {
    const t = s.text;
    if (t.angle) attrs.push(`transform="rotate(${n((t.angle * 180) / Math.PI)} ${n(t.x)} ${n(t.y)})"`);
    return `<text ${attrs.join(' ')} x="${n(t.x)}" y="${n(t.y)}" font-size="${t.size}" font-weight="bold" font-family="system-ui, sans-serif" text-anchor="middle" dominant-baseline="middle" fill="${t.color}">${esc(t.value)}</text>`;
  }
  attrs.push(`d="${pathText(s.d)}"`, `fill="${s.fill !== undefined ? paint(s.fill) : 'none'}"`);
  if (s.stroke) {
    attrs.push(`stroke="${paint(s.stroke.paint)}"`, `stroke-width="${n(s.stroke.width)}"`);
    if (s.stroke.cap) attrs.push(`stroke-linecap="${s.stroke.cap}"`);
    if (s.stroke.join) attrs.push(`stroke-linejoin="${s.stroke.join}"`);
  }
  return `<path ${attrs.join(' ')}/>`;
}

// Jumper HD: a chosen look (wardrobe.ts) -> the <style> block (plus SVG gradients) of a sprite file, and the look's
// text form for the URL and localStorage. Pure (no DOM). Gradients are SVG linearGradients along the pose's own axis
// (axes.ts), so the browser shades them per pixel and they turn with the body. The default look gives the same colours
// as the SJ3 outfit (common.ts outfitCssHd()).
import { hexRgb, mix } from './common';
import { BIB_NONE, DEFAULT_LOOK, KITS, PIECES, SLOTS_ORDER, type JumperLook, type Piece, type Slot, type Stop } from './wardrobe';

export function pieceOf(slot: Slot, id: string): Piece {
  return PIECES[slot].find((p) => p.id === id) ?? (PIECES[slot].find((p) => p.id === DEFAULT_LOOK[slot]) as Piece);
}

const WHITE = '#ffffff';
const BLACK = '#000000';
/** brightness 0..1 of a #rrggbb colour (only to pick a ramp for very dark bases) */
const brightness = (hex: string): number => {
  const [r, g, b] = hexRgb(hex);
  return (0.299 * r + 0.587 * g + 0.114 * b) / 255;
};

/** the shading ramp of one base colour, in the order of the element's CSS classes */
export function shades(slot: Slot, base: string): string[] {
  const up = (t: number): string => mix(base, WHITE, t);
  const down = (t: number): string => mix(base, BLACK, t);
  switch (slot) {
    case 'suit': // suit-1 … suit-4 (light → dark); a nearly black suit fades up (SJ3 black)
      return brightness(base) < 0.17 ? [up(0.34), up(0.17), base, down(0.35)] : [up(0.2), base, down(0.22), down(0.4)];
    case 'skis': // ski, ski-hi, ski-lo
      return [base, up(0.45), down(0.32)];
    case 'helmet': // helmet-1 … helmet-3
      return [up(0.55), base, down(0.35)];
    default: // gloves: glove, glove-lo; bib: bib, bib-lo
      return [base, down(0.22)];
  }
}

const CLASSES: Readonly<Record<Slot, readonly string[]>> = {
  suit: ['suit-1', 'suit-2', 'suit-3', 'suit-4'],
  skis: ['ski', 'ski-hi', 'ski-lo'],
  helmet: ['helmet-1', 'helmet-2', 'helmet-3'],
  gloves: ['glove', 'glove-lo'],
  bib: ['bib', 'bib-lo'],
};
/** shade rows of a piece that take the side-panel colour (the shadow strip and the darkest shade) */
const SIDE_FROM = 2;

/** one CSS class of a look: a colour, or stops of a gradient along an axis */
export interface ClassPaint {
  name: string;
  /** which axis a gradient runs along */
  slot: Slot;
  stops: readonly Stop[];
}

export function classPaints(look: JumperLook): ClassPaint[] {
  const out: ClassPaint[] = [];
  for (const slot of SLOTS_ORDER) {
    // no bib: the torso takes the suit's base and shadow shade
    const bare = slot === 'bib' && pieceOf('bib', look.bib).id === BIB_NONE;
    const from: Slot = bare ? 'suit' : slot;
    const piece = pieceOf(from, look[from]);
    CLASSES[slot].forEach((name, i) => {
      const row = bare ? i + 1 : i;
      let stops: Stop[];
      if (piece.ramp && piece.stops.length === 1) stops = [[0, piece.ramp[row] as string]];
      else if (from === 'suit' && piece.accent && row >= SIDE_FROM) stops = [[0, shades('suit', piece.accent)[row - 1] as string]];
      else stops = piece.stops.map(([t, c]): Stop => [t, shades(from, c)[row] as string]);
      out.push({ name, slot: from, stops });
    });
    if (slot === 'helmet') out.push({ name: 'helmet-stripe', slot, stops: [[0, piece.accent ?? (piece.stops[0] as Stop)[1]]] });
  }
  return out;
}

/** a single colour per class (a gradient: its middle stop) — the classic set and the colour chips of the UI */
export const midColor = (p: ClassPaint): string => (p.stops[Math.floor(p.stops.length / 2)] as Stop)[1];

/** where along the pose axis a piece's stops 0 and 1 land: the suit axis starts in the middle of the helmet */
export const AXIS_SPAN: Readonly<Record<'suit' | 'skis', readonly [number, number]>> = { suit: [0.14, 0.9], skis: [0.04, 0.96] };

export type Axis = readonly [number, number, number, number];
export interface SpriteAxes {
  suit: Axis;
  skis: Axis;
}

/** the axes written into a sprite file; a file without them: suit top → bottom, skis left → right of the box */
export function spriteAxes(svg: string): SpriteAxes {
  const head = svg.slice(0, svg.indexOf('>') + 1);
  const box = /viewBox="0 0 ([\d.]+) ([\d.]+)"/.exec(head);
  const w = Number(box?.[1] ?? 1);
  const h = Number(box?.[2] ?? 1);
  const read = (name: string): Axis | null => {
    const v = new RegExp(` ${name}="([^"]+)"`).exec(head)?.[1]?.split(' ').map(Number);
    return v && v.length === 4 && v.every(Number.isFinite) ? (v as unknown as Axis) : null;
  };
  return { suit: read('data-axis') ?? [w / 2, 0, w / 2, h], skis: read('data-ski-axis') ?? [0, h / 2, w, h / 2] };
}

const round = (v: number): number => Math.round(v * 1000) / 1000;

/** `<defs>` (only when the look has gradients or patterns) + `<style>` for one sprite with these axes */
export function lookStyle(look: JumperLook, axes: SpriteAxes): string {
  const defs: string[] = [];
  const fills: string[] = [];
  const strokes: string[] = [];
  for (const p of classPaints(look)) {
    let paint = (p.stops[0] as Stop)[1];
    if (p.stops.length > 1) {
      const slot = p.slot === 'skis' ? 'skis' : 'suit';
      const [x1, y1, x2, y2] = axes[slot];
      const [a, b] = AXIS_SPAN[slot];
      const at = (t: number): [number, number] => [round(x1 + (x2 - x1) * t), round(y1 + (y2 - y1) * t)];
      const [sx, sy] = at(a);
      const [ex, ey] = at(b);
      const id = `g-${p.name}`;
      defs.push(
        `<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="${sx}" y1="${sy}" x2="${ex}" y2="${ey}">` +
          p.stops.map(([t, c]) => `<stop offset="${round(t)}" stop-color="${c}"/>`).join('') +
          '</linearGradient>',
      );
      paint = `url(#${id})`;
    }
    fills.push(`.${p.name}{fill:${paint}}`);
    strokes.push(`.st-${p.name}{stroke:${paint}}`);
  }
  return (defs.length ? `<defs>${defs.join('')}</defs>` : '') + `<style>${fills.join('')}${strokes.join('')}</style>`;
}

const STYLE_RE = /<style\b[^>]*>[\s\S]*?<\/style>/;
/** an HD sprite file dressed in a look */
export function withLook(svg: string, look: JumperLook): string {
  const style = lookStyle(look, spriteAxes(svg));
  return svg.replace(STYLE_RE, () => style);
}

/** a classic (ANIM.SKI) sprite file: only suit shades and skis exist there; gradients show their middle colour */
export function withLookClassic(svg: string, look: JumperLook): string {
  const rules = classPaints(look)
    .filter((p) => /^suit-|^ski$/.test(p.name))
    .map((p) => `.${p.name}{fill:${midColor(p)}}`)
    .join('');
  return svg.replace(STYLE_RE, () => `<style>${rules}</style>`);
}

// ---------- preferences: look + outline, as text ----------

/** width of the optional dark outline around the whole jumper, buffer px */
export type OutlineWidth = 0 | 1 | 2;

export interface LookPrefs {
  look: JumperLook;
  outline: OutlineWidth;
}
export const DEFAULT_PREFS: LookPrefs = { look: DEFAULT_LOOK, outline: 0 };

export const sameLook = (a: JumperLook, b: JumperLook): boolean => SLOTS_ORDER.every((s) => a[s] === b[s]);
export const kitOfLook = (look: JumperLook): string | null => KITS.find((k) => sameLook(k.look, look))?.id ?? null;

/** unknown slots and ids fall back to the default piece */
export function sanitizeLook(v: Partial<Record<string, unknown>> | null | undefined): JumperLook {
  const out: Record<Slot, string> = { ...DEFAULT_LOOK };
  for (const slot of SLOTS_ORDER) {
    const id = v?.[slot];
    if (typeof id === 'string') out[slot] = pieceOf(slot, id).id;
  }
  return out;
}

/** `kit:<id>` or `suit:fire,skis:white,…` (a slot that is missing keeps the base look's) */
export function parseLook(text: string, base: JumperLook = DEFAULT_LOOK): JumperLook {
  let look: Record<string, string> = { ...base };
  for (const part of text.split(',')) {
    const [k, v] = part.split(':');
    if (!k || !v) continue;
    if (k === 'kit') look = { ...look, ...(KITS.find((x) => x.id === v)?.look ?? {}) };
    else look[k] = v;
  }
  return sanitizeLook(look);
}

export const serializeLook = (look: JumperLook): string => SLOTS_ORDER.map((s) => `${s}:${look[s]}`).join(',');

const outlineOf = (v: unknown): OutlineWidth => (v === 1 || v === 2 ? v : 0);

export const LOOK_KEY = 'sj2027.look';

export function parsePrefs(json: string | null): LookPrefs {
  if (!json) return DEFAULT_PREFS;
  try {
    const o = JSON.parse(json) as { look?: Record<string, unknown>; outline?: unknown };
    return { look: sanitizeLook(o.look), outline: outlineOf(o.outline) };
  } catch {
    return DEFAULT_PREFS;
  }
}
export const serializePrefs = (p: LookPrefs): string => JSON.stringify({ look: p.look, outline: p.outline });

/** the stored choice, with `?look=` / `?outline=` of the address on top (screenshots, links) */
export function prefsFrom(search: string, stored: string | null): LookPrefs {
  const base = parsePrefs(stored);
  const q = new URLSearchParams(search);
  const text = q.get('look');
  const outline = q.get('outline');
  return {
    look: text ? parseLook(text, base.look) : base.look,
    outline: outline === null ? base.outline : outlineOf(Number(outline)),
  };
}

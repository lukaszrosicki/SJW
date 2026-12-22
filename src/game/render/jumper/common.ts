// Jumper HD: shared helpers (pure, no DOM) for the vector sprites of the jumper (sets.ts).
import { paletteHex } from './animSvg';
import { applyOutfit } from '../../outfit';

/** SVG units per original pixel (same as the classic files: 1920x1200 scale) */
export const UNIT = 6;
/** drawing grid of the poses: cells per original pixel */
export const HIPX = 3;
/** SVG units per grid cell */
export const CELL = UNIT / HIPX;

export interface HdFrame {
  n: number;
  /** size in original pixels (the renderer rasterises w*N x h*N) */
  w: number;
  h: number;
  pivotX: number;
  pivotY: number;
  svg: string;
  /** lowest drawn point of every original-pixel column (px from the frame top, -1 = empty) — falls: the renderer lays the body on the snow */
  bottoms?: number[];
}

export const pad3 = (n: number): string => String(n).padStart(3, '0');
export const num = (v: number): string => (Math.round(v * 1000) / 1000).toString();

const hex2 = (v: number): string => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0');
export const rgbHex = (r: number, g: number, b: number): string => `#${hex2(r)}${hex2(g)}${hex2(b)}`;
export function hexRgb(h: string): [number, number, number] {
  return [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
}
/** linear mix of two #rrggbb colours (t = 0 → a) */
export function mix(a: string, b: string, t: number): string {
  const [ar, ag, ab] = hexRgb(a);
  const [br, bg, bb] = hexRgb(b);
  return rgbHex(ar + (br - ar) * t, ag + (bg - ag) * t, ab + (bb - ab) * t);
}

/**
 * Outfit CSS of the HD frames: the classic `.suit-1…4` / `.ski` (SJ3 LoadSuit / LoadSkis) plus ski shades derived from the ski
 * colour and the bib (light; yellow for the leader), so a different outfit only swaps this block (like withOutfit for the
 * classic files).
 */
export function outfitCssHd(suit = 0, skis = 0, leader = false): string {
  const pal = applyOutfit(new Uint8Array(768), suit, skis);
  const rules: string[] = [];
  for (let t = 0; t < 4; t++) rules.push(`.suit-${t + 1}{fill:${paletteHex(pal, 215 + t)}}`);
  const ski = paletteHex(pal, 231);
  rules.push(`.ski{fill:${ski}}`, `.ski-hi{fill:${mix(ski, '#ffffff', 0.45)}}`, `.ski-lo{fill:${mix(ski, '#000000', 0.32)}}`);
  rules.push(leader ? '.bib{fill:#ffd83a}.bib-lo{fill:#c9a21e}' : '.bib{fill:#f2f1ec}.bib-lo{fill:#c3c4ce}');
  // helmet and gloves have no SJ3 index: the drawn defaults (other colours: look.ts)
  rules.push('.helmet-1{fill:#eef1f5}', '.helmet-2{fill:#b9bec8}', '.helmet-3{fill:#767c88}', '.helmet-stripe{fill:#ffe14d}', '.glove{fill:#ffe14d}', '.glove-lo{fill:#c79f22}');
  // the same colours as strokes (vector limbs are round-capped strokes)
  const fills = rules.join('');
  return fills + [...fills.matchAll(/\.([\w-]+)\{fill:(#[0-9a-f]{6})\}/g)].map((m) => `.st-${m[1]}{stroke:${m[2]}}`).join('');
}

const STYLE_RE = /<style\b[^>]*>[\s\S]*?<\/style>/;
/** withOutfit for the HD files */
export function withOutfitHd(svg: string, suit: number, skis: number, leader = false): string {
  return svg.replace(STYLE_RE, () => `<style>${outfitCssHd(suit, skis, leader)}</style>`);
}

/** Root element of an HD file (pivot in original pixels, like the classic files). */
export function svgOpen(f: { n: number; w: number; h: number; pivotX: number; pivotY: number }, extra = ''): string {
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" xmlns:inkscape="http://www.inkscape.org/namespaces/inkscape" width="${f.w * UNIT}" height="${f.h * UNIT}" viewBox="0 0 ${f.w * UNIT} ${f.h * UNIT}" ` +
    `shape-rendering="geometricPrecision" data-frame="${f.n}" data-pivot-x="${f.pivotX}" data-pivot-y="${f.pivotY}"${extra}>\n` +
    `<style>${outfitCssHd()}</style>\n`
  );
}

/** pivots of the original frames by number: all the poses need to know of ANIM.SKI (public/assets/svg/anim/index.json holds them) */
export type Pivots = readonly ({ readonly pivotX: number; readonly pivotY: number } | undefined)[];

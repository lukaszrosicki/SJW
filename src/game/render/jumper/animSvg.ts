// S3 v2: ANIM.SKI sprites as SVG, 1:1 (one rect of the path = one original pixel). Pure functions, used by
// tools/anim-to-svg.mjs (writes public/assets/svg/anim/*.svg) and by the tests.
//
// Colours: palette indices 215..218 (suit shades) and 231 (skis) are CSS classes `.suit-1…4` / `.ski` defined in the
// <style> block of every file; the renderer swaps that block per outfit (LoadSuit/LoadSkis), so a future palette of any
// size only has to change the CSS. Every other index is a fixed `fill`.
import type { Sprite } from '../../../formats/animSki';
import { vga8 } from '../../../formats/pcx';
import { applyOutfit } from '../../outfit';

/** SVG user units per original pixel: files are authored at the 1920x1200 scale (1 px = 6x6 units), so editors show real pixels */
export const UNIT = 6;
export const SUIT_FIRST = 215;
export const SKI_INDEX = 231;

/** CSS class of a palette index, or null for fixed colours. */
export function colorClass(index: number): string | null {
  if (index >= SUIT_FIRST && index < SUIT_FIRST + 4) return `suit-${index - SUIT_FIRST + 1}`;
  if (index === SKI_INDEX) return 'ski';
  return null;
}

const hex2 = (v: number): string => v.toString(16).padStart(2, '0');
/** "#rrggbb" of a 6-bit VGA palette entry */
export function paletteHex(pal: ArrayLike<number>, index: number): string {
  return `#${hex2(vga8(pal[index * 3] as number))}${hex2(vga8(pal[index * 3 + 1] as number))}${hex2(vga8(pal[index * 3 + 2] as number))}`;
}

/** CSS for one outfit (SJ3 LoadSuit / LoadSkis indices) — the content of the <style> block. */
export function outfitCss(suit = 0, skis = 0): string {
  const pal = applyOutfit(new Uint8Array(768), suit, skis);
  const rules: string[] = [];
  for (let t = 0; t < 4; t++) rules.push(`.suit-${t + 1}{fill:${paletteHex(pal, SUIT_FIRST + t)}}`);
  rules.push(`.ski{fill:${paletteHex(pal, SKI_INDEX)}}`);
  return rules.join('');
}

const STYLE_RE = /<style\b[^>]*>[\s\S]*?<\/style>/;
/** Swaps the outfit style block of a sprite SVG (files without a style block are returned unchanged). */
export function withOutfit(svg: string, suit: number, skis: number): string {
  return svg.replace(STYLE_RE, () => `<style>${outfitCss(suit, skis)}</style>`);
}

/** One <path> per colour; pixels of a row with the same colour are one horizontal run `M x y h w v6 h-w z` (units = UNIT per pixel). */
export function spritePaths(s: Sprite, hexOf: (index: number) => string): string[] {
  const runs = new Map<number, string[]>();
  for (let y = 0; y < s.h; y++) {
    let x = 0;
    while (x < s.w) {
      const c = s.pixels[y * s.w + x] as number;
      let e = x + 1;
      while (e < s.w && s.pixels[y * s.w + e] === c) e++;
      if (c !== 0) {
        const list = runs.get(c) ?? [];
        list.push(`M${x * UNIT} ${y * UNIT}h${(e - x) * UNIT}v${UNIT}h${(x - e) * UNIT}z`);
        runs.set(c, list);
      }
      x = e;
    }
  }
  return [...runs.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([c, d]) => {
      const cls = colorClass(c);
      return `<path data-c="${c}" ${cls ? `class="${cls}"` : `fill="${hexOf(c)}"`} d="${d.join('')}"/>`;
    });
}

/** Standalone SVG of one sprite; `viewBox` = sprite size, pivot in data-pivot-x/y. */
export function spriteSvg(n: number, s: Sprite, hexOf: (index: number) => string): string {
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" width="${s.w * UNIT}" height="${s.h * UNIT}" viewBox="0 0 ${s.w * UNIT} ${s.h * UNIT}" shape-rendering="crispEdges" data-frame="${n}" data-pivot-x="${s.pivotX}" data-pivot-y="${s.pivotY}">\n` +
    `<style>${outfitCss()}</style>\n` +
    spritePaths(s, hexOf).join('\n') +
    '\n</svg>\n'
  );
}

import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { loadAnimSki } from '../../../formats/animSki';
import { applyOutfit } from '../../outfit';
import { UNIT, colorClass, outfitCss, paletteHex, spriteSvg, withOutfit } from './animSvg';
import { setRootAttrs } from '../svgText';

const anim = loadAnimSki(new Uint8Array(readFileSync('src/testdata/ANIM.SKI')));
/** any distinct 6-bit palette does: the tests compare the SVG with the sprite drawn through the same one */
const pal = Uint8Array.from({ length: 768 }, (_, i) => (i * 7) % 64);
const hexOf = (i: number): string => paletteHex(pal, i);

/** Minimal rasteriser for our own files: 1 sample per original pixel (files are authored at UNIT units per pixel), returns the colour (#rrggbb, or null = transparent) of every pixel. */
function rasterise(svg: string): { w: number; h: number; px: (string | null)[] } {
  const [w, h] = (/viewBox="0 0 (\d+) (\d+)"/.exec(svg)!.slice(1).map(Number) as [number, number]).map((v) => v / UNIT) as [number, number];
  const css = new Map<string, string>();
  for (const m of svg.matchAll(/\.([\w-]+)\{fill:(#[0-9a-f]{6})\}/g)) css.set(m[1] as string, m[2] as string);
  const px: (string | null)[] = new Array(w * h).fill(null);
  for (const m of svg.matchAll(/<path\b([^>]*)\sd="([^"]*)"/g)) {
    const attrs = m[1] as string;
    const cls = /class="([^"]+)"/.exec(attrs)?.[1];
    const colour = cls ? css.get(cls) : /fill="([^"]+)"/.exec(attrs)?.[1];
    if (!colour) throw new Error(`no colour for ${attrs}`);
    for (const r of (m[2] as string).matchAll(/M(\d+) (\d+)h(\d+)v(\d+)h-\d+z/g)) {
      expect(Number(r[4])).toBe(UNIT);
      const [x, y, rw] = [Number(r[1]) / UNIT, Number(r[2]) / UNIT, Number(r[3]) / UNIT];
      for (let i = 0; i < rw; i++) px[y * w + x + i] = colour;
    }
  }
  return { w, h, px };
}

describe('ANIM.SKI -> SVG (S3 v2)', () => {
  it('has 177 frames', () => {
    expect(anim.length - 1).toBe(177);
  });

  it('every frame rasterised at scale 1 equals the ANIM.SKI pixels (colours from the default outfit / palette)', () => {
    const defPal = applyOutfit(pal); // default suit + skis
    for (let n = 1; n < anim.length; n++) {
      const s = anim[n]!;
      const r = rasterise(spriteSvg(n, s, hexOf));
      expect([r.w, r.h]).toEqual([s.w, s.h]);
      for (let i = 0; i < s.pixels.length; i++) {
        const c = s.pixels[i] as number;
        expect(r.px[i], `frame ${n} pixel ${i}`).toBe(c === 0 ? null : paletteHex(defPal, c));
      }
    }
  });

  it('suit and ski colours are CSS classes and the outfit swap changes only the style block', () => {
    expect(colorClass(215)).toBe('suit-1');
    expect(colorClass(218)).toBe('suit-4');
    expect(colorClass(231)).toBe('ski');
    expect(colorClass(240)).toBeNull();
    const n = anim.findIndex((a) => a?.pixels.includes(216));
    const svg = spriteSvg(n, anim[n]!, hexOf);
    const green = withOutfit(svg, 2, 2);
    expect(green).not.toBe(svg);
    expect(green.replace(/<style>.*<\/style>/, '')).toBe(svg.replace(/<style>.*<\/style>/, ''));
    expect(green).toContain(outfitCss(2, 2));
    expect(rasterise(green).px).not.toEqual(rasterise(svg).px);
  });
});

describe('svg text helpers', () => {
  it('setRootAttrs replaces size and viewBox and keeps the rest', () => {
    const out = setRootAttrs('<svg xmlns="x" width="6" height="6" viewBox="0 0 6 6" data-a="1"><g/></svg>', { width: 60, height: 30, viewBox: '1 2 3 4' });
    expect(out).toBe('<svg xmlns="x" data-a="1" width="60" height="30" viewBox="1 2 3 4"><g/></svg>');
  });

});

import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { loadAnimSki } from '../../../formats/animSki';
import { PALETTE, rasterPose } from './art';
import { outfitCssHd, withOutfitHd } from './common';
import { phaseOf } from './phases';
import { buildFigures } from './figures';
import { buildFrames } from './sets';
import { skiBackFor, skiVariantFor } from './skiArt';
import { measureSkiAngle, skiFrameAngles } from './skis';

const anim = loadAnimSki(new Uint8Array(readFileSync('src/testdata/ANIM.SKI')));
const ALL_POSES = buildFigures(anim);

describe('jumper HD (hand-drawn poses)', () => {
  it('every frame the game shows (101..177 without the unused ones) has a drawing', () => {
    const drawn = new Set(ALL_POSES.map((p) => p.n));
    for (let n = 101; n <= 177; n++) {
      if (phaseOf(n).id === 'unused') continue;
      expect(drawn.has(n), `frame ${n}`).toBe(true);
    }
    expect(ALL_POSES.length).toBe(new Set(ALL_POSES.map((p) => p.n)).size);
  });

  it('poses keep the original silhouette: ≥ 80 % of the original pixels covered in every frame, ≥ 92 % on average (boots: on the ski sprite)', () => {
    let sum = 0;
    for (const p of ALL_POSES) {
      const s = anim[p.n]!;
      const g = rasterPose(p);
      const pl = p.padL ?? 0;
      const pt = p.padT ?? 0;
      let hit = 0;
      let tot = 0;
      for (let y = 0; y < s.h; y++) for (let x = 0; x < s.w; x++) {
        const px = s.pixels[y * s.w + x] as number;
        if (!px) continue;
        // boot pixels (225 buckle, 226 grey) at the feet are drawn by the ski sprite, except in falls
        const nearFeet = Math.abs(x - s.pivotX) <= 2 && Math.abs(y - s.pivotY) <= 1;
        if (skiVariantFor(p.n) !== 'bare' && nearFeet && (px === 225 || px === 226)) continue;
        tot++;
        let c = 0;
        for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) if ((g[(y + pt) * 3 + j]?.[(x + pl) * 3 + i] ?? '.') !== '.') c++;
        if (c >= 3) hit++;
      }
      expect(hit / tot, `frame ${p.n}`).toBeGreaterThanOrEqual(0.8);
      sum += hit / tot;
    }
    expect(sum / ALL_POSES.length).toBeGreaterThanOrEqual(0.92);
  });

  it('grids are whole original pixels and use only palette letters', () => {
    for (const p of ALL_POSES) {
      expect(p.W % 3, `frame ${p.n}`).toBe(0);
      expect(p.H % 3, `frame ${p.n}`).toBe(0);
      for (const row of rasterPose(p)) for (const ch of row) if (ch !== '.') expect(PALETTE[ch], `frame ${p.n} letter ${ch}`).toBeDefined();
    }
  });

  it('skis: every variant has frames 71..95; the foot of a body sits on the ski variant it is drawn with', () => {
    const frames = buildFrames(anim);
    for (const base of [0, 1000, 2000, 3000, 4000, 5000, 6000, 7000, 8000]) for (let n = 71; n <= 95; n++) expect(frames.some((f) => f.n === base + n), `ski ${base + n}`).toBe(true);
    expect(skiVariantFor(107)).toBe('v');
    expect(skiVariantFor(124)).toBe('tele');
    expect(skiBackFor('v', 4)).toBe('vfar');
    expect(skiBackFor('v', 2)).toBe('vfar2');
    expect(skiBackFor('v', 0)).toBeNull();
    expect(skiBackFor('tele')).toBe('tfar');
    expect(skiBackFor('boots')).toBeNull();
    expect(skiVariantFor(145)).toBe('bare');
    expect(skiVariantFor(164)).toBe('boots');
  });

  it('ski angles grow with the frame number (72..83 nose down), 84..95 mirror them', () => {
    const a = skiFrameAngles();
    for (let n = 73; n <= 83; n++) expect(a.get(n)!).toBeGreaterThan(a.get(n - 1)!);
    for (let n = 72; n <= 83; n++) expect(a.get(n + 12)).toBeCloseTo(-a.get(n)!, 9);
    expect(a.get(83)!).toBeGreaterThan(50);
    // the table is what the original pixels say
    for (let n = 72; n <= 83; n++) expect(a.get(n)!, `ski ${n}`).toBeCloseTo(measureSkiAngle(anim[n]!), 3);
  });

  it('outfit swap: suit, ski and bib colours are CSS classes (leader bib is yellow)', () => {
    const svg = buildFrames(anim).find((f) => f.n === 107)!.svg;
    expect(svg).toContain('class="st-suit-2"');
    expect(svg).toContain('class="bib"');
    expect(withOutfitHd(svg, 3, 1)).toContain(outfitCssHd(3, 1));
    expect(outfitCssHd(0, 0, true)).toContain('.bib{fill:#ffd83a}');
    expect(outfitCssHd()).toContain('.st-suit-2{stroke:');
  });

  it('the pivots the game loads (public/assets/svg/anim/index.json) give the same frames as ANIM.SKI', () => {
    const idx = JSON.parse(readFileSync('public/assets/svg/anim/index.json', 'utf8')) as { frames: { n: number; pivotX: number; pivotY: number }[] };
    const pivots: { pivotX: number; pivotY: number }[] = [];
    for (const f of idx.frames) pivots[f.n] = f;
    expect(buildFrames(pivots)).toEqual(buildFrames(anim));
  });
});

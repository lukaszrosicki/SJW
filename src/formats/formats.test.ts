import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { loadAnimSki } from './animSki';

describe('ANIM.SKI', () => {
  const anim = loadAnimSki(new Uint8Array(readFileSync('src/testdata/ANIM.SKI')));
  it('first sprite is 5x6 with pivot', () => {
    expect([anim[1]?.w, anim[1]?.h]).toEqual([5, 6]);
  });
  it('flipped skis 84..95 mirror 72..83 vertically', () => {
    const a = anim[72]!;
    const b = anim[84]!;
    expect([b.w, b.h]).toEqual([a.w, a.h]);
    expect(b.pivotY).toBe(a.h - 1 - a.pivotY);
    expect(b.pixels[0]).toBe(a.pixels[(a.h - 1) * a.w]);
  });
  it('sprite count', () => {
    expect(anim.length - 1).toBe(177);
  });
  it('no pixel value 9 remains', () => {
    for (const s of anim) if (s) expect(s.pixels.includes(9)).toBe(false);
  });
});

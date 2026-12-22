import { describe, expect, it } from 'vitest';
import { FOVS, fovOf, kOptions, nMax, nOptions, pickK, pickN, pickPicture, resolveView } from './viewOptions';

describe('pack view options (H1)', () => {
  it('1920x1200: FOV 240 allows N 1 2 4 8, FOV 320 allows 1 2 3 6', () => {
    expect(nOptions(fovOf(240), 1920, 1200)).toEqual([1, 2, 4, 8]);
    expect(nOptions(fovOf(320), 1920, 1200)).toEqual([1, 2, 3, 6]);
    expect(nOptions(fovOf(280), 1920, 1200)).toEqual([1, 2, 3, 6]); // 1920/280 = 6.8, 1200/175 = 6.8
    expect(nMax(fovOf(240), 1920, 1200)).toBe(8);
  });
  it('the FOV heights keep 8:5', () => {
    for (const f of FOVS) expect(f.w * 5).toBe(f.h * 8);
  });
  it('k divides N', () => {
    expect(kOptions(8)).toEqual([1, 2, 4, 8]);
    expect(kOptions(6)).toEqual([1, 2, 3, 6]);
    expect(pickK(4, 6)).toBe(3);
    expect(pickK(4, 8)).toBe(4);
  });
  it('N falls back to the largest allowed', () => {
    expect(pickN(4, [1, 2, 4, 8])).toBe(4);
    expect(pickN(5, [1, 2, 4, 8])).toBe(8);
    expect(pickN(null, [1, 3])).toBe(3);
  });
  describe('resolveView: the FOV fills the window at the same N', () => {
    const png = (w: number, h: number, mode: 'fill' | 'fixed' = 'fill') =>
      resolveView({ base: fovOf(320), box: { w: Math.min(w, 2800), h: Math.min(h, 1200) }, nCap: { w: 1920, h: 1200 }, wantN: null, mode });
    it('1920x1080: N 5, 384x216 instead of 320x200 with bars', () => {
      expect(png(1920, 1080)).toMatchObject({ fov: { w: 384, h: 216 }, n: 5, m: 1 });
      expect(png(1920, 1080, 'fixed')).toMatchObject({ fov: { w: 320, h: 200 }, n: 5, m: 1 });
    });
    it('1920x1200: unchanged', () => {
      expect(png(1920, 1200)).toMatchObject({ fov: { w: 320, h: 200 }, n: 6 });
    });
    it('2560x1080: N 5, width stops at 21:9', () => {
      expect(png(2560, 1080)).toMatchObject({ fov: { w: 504, h: 216 }, n: 5 });
    });
    it('1366x768: N 3, 452x256', () => {
      expect(png(1366, 768)).toMatchObject({ fov: { w: 452, h: 256 }, n: 3 });
    });
    it('N is always the one the fixed FOV would choose', () => {
      for (const [w, h] of [[1920, 1080], [1920, 1200], [2560, 1080], [1366, 768], [1024, 768], [2560, 1440], [800, 600]] as const) {
        expect(png(w, h).n).toBe(png(w, h, 'fixed').n);
        expect(png(w, h).m).toBe(png(w, h, 'fixed').m);
      }
    });
    it('a tall window: at most 4:3, never below the base', () => {
      const v = png(1024, 1000);
      expect(v.fov.w / v.fov.h).toBeGreaterThanOrEqual(4 / 3 - 0.01);
      expect(v.fov.w).toBeGreaterThanOrEqual(320);
    });
    it('the canvas limits the FOV', () => {
      const v = resolveView({ base: fovOf(320), box: { w: 1920, h: 1080 }, nCap: { w: 1920, h: 1200 }, wantN: null, mode: 'fill', canvas: { w: 350, h: 210 } });
      expect(v.fov).toEqual({ w: 348, h: 210 });
    });
    it('vector, dpr 2: device px, the N box capped at 8x the base', () => {
      const v = resolveView({ base: fovOf(320), box: { w: 3840, h: 2160 }, nCap: { w: 2560, h: 1600 }, wantN: null, mode: 'fill' });
      expect(v.n).toBe(8);
      expect(v.fov).toEqual({ w: 352, h: 200 }); // the height is capped: the width follows the window's 16:9
    });
  });
  it('picture: the file of k (@k4 or @4) or k = 1 with a note', () => {
    expect(pickPicture({ 1: 'FRONT1.png', 4: 'FRONT1@4.png' }, 4, 8)).toEqual({ file: 'FRONT1@4.png', k: 4, note: null });
    expect(pickPicture({ 1: 'FRONT1.png' }, 4, 8)?.k).toBe(1);
    expect(pickPicture({ 1: 'FRONT1.png' }, 4, 8)?.note).toMatch(/k = 4/);
    expect(pickPicture({ 1: 'BACK0.png' }, 1, 8)?.note).toBeNull();
    expect(pickPicture({ 1: 'FRONT1.png', 4: 'FRONT1@4.png' }, 4, 6)?.k).toBe(1); // 4 does not divide 6
    expect(pickPicture({ 1: 'F.png', 3: 'F@k3.png' }, 3, 6)?.file).toBe('F@k3.png');
    expect(pickPicture({}, 1, 6)).toBeNull();
  });
});

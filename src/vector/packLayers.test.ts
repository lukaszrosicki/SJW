import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { drawOrder, migrateLegacyPack, newLayer, parsePackConfig, planLayer, pngFit, withLayerPatch, kOfFile, type PackConfig } from './packLayers';

const IDS = ['kuopio', 'lahti', 'planica'];
const legacy = (id: string): any => JSON.parse(readFileSync(`src/game/fixtures/pack-v1/${id}.json`, 'utf8'));
const shipped = (id: string): PackConfig => JSON.parse(readFileSync(`src/testdata/pack/${id}.json`, 'utf8')) as PackConfig;

describe('pack layers (H2)', () => {
  it.each(IDS)('%s: the H1 file migrates to a terrain layer (parallax 1) and a background layer (0.5)', (id) => {
    const old = legacy(id);
    const cfg = migrateLegacyPack(old);
    expect(cfg.schemaVersion).toBe(2);
    const teren = cfg.layers.find((l) => l.id === 'teren')!;
    const tlo = cfg.layers.find((l) => l.id === 'tlo')!;
    expect(teren).toMatchObject({ file: `FRONT${old.front.n}.png`, k: 1, offsetX: old.front.dx, offsetY: old.front.dy, parallaxX: 1, parallaxY: 1, mirror: false, brightness: 100 });
    expect(tlo).toMatchObject({ file: `BACK${old.back.n}.png`, offsetX: old.back.dx, offsetY: old.back.dy, parallaxX: 0.5, parallaxY: 0.5, mirror: old.bkmirror, brightness: old.bkbright });
    expect(drawOrder(cfg.layers).map((l) => l.id)).toEqual(['tlo', 'teren']); // BACK, then FRONT, as H1 drew
    expect(cfg.base).toEqual(old.base);
    expect(cfg.view).toEqual({ fov: old.view.fov, n: old.view.n });
  });

  it.each(IDS)('%s: the shipped file equals the migration of the H1 file', (id) => {
    expect(shipped(id)).toEqual(migrateLegacyPack(legacy(id)));
    expect(parsePackConfig(legacy(id))).toEqual(shipped(id));
  });

  it.each(IDS)('%s: every layer lands where the H1 renderer put it, for any camera and N', (id) => {
    // the H1 drawPic: offset = dx·n − round(parallax·cx), picture scale n / k
    const h1 = (dx: number, dy: number, parallax: number, k: number, n: number, cx: number, cy: number) => ({ offX: dx * n - Math.round(parallax * cx), offY: dy * n - Math.round(parallax * cy), scale: n / k });
    const old = legacy(id);
    const cfg = shipped(id);
    const teren = cfg.layers.find((l) => l.id === 'teren')!;
    const tlo = cfg.layers.find((l) => l.id === 'tlo')!;
    for (const n of [1, 2, 3, 4, 6, 8]) {
      for (const [cx, cy] of [[0, 0], [37, 11], [1234, 400], [4097, 1999]] as const) {
        expect(planLayer(teren, n, cx, cy)).toEqual(h1(old.front.dx, old.front.dy, 1, 1, n, cx, cy));
        expect(planLayer(tlo, n, cx, cy)).toEqual(h1(old.back.dx, old.back.dy, 0.5, 1, n, cx, cy));
      }
    }
  });

  it('reads v2 as it is, v1 migrated, and refuses nonsense', () => {
    expect(parsePackConfig(shipped('kuopio')).layers).toHaveLength(2);
    expect(() => parsePackConfig({ schemaVersion: 9, id: 'x' })).toThrow(/schemaVersion/);
    expect(() => parsePackConfig(null)).toThrow();
  });

  it('draw order follows z, ties keep the list order', () => {
    const l = (id: string, z: number) => ({ id, file: 'a.png', k: 1, offsetX: 0, offsetY: 0, parallaxX: 1, parallaxY: 1, z, mirror: false, brightness: 100 });
    expect(drawOrder([l('a', 1), l('b', -1), l('c', 1), l('d', 0)]).map((x) => x.id)).toEqual(['b', 'd', 'a', 'c']);
  });

  it('layer patches and file names', () => {
    const cfg = shipped('kuopio');
    expect(withLayerPatch(cfg, { teren: { offsetX: 5 } }).layers.find((x) => x.id === 'teren')!.offsetX).toBe(5);
    expect(withLayerPatch(cfg, {}).layers).toEqual(cfg.layers);
    expect(kOfFile('FRONT1@k4.png')).toBe(4);
    expect(kOfFile('FRONT1@3.png')).toBe(3);
    expect(kOfFile('FRONT1.png')).toBe(1);
  });
});

describe('a far PNG layer in a wider view (pngFit)', () => {
  const canvas = { w: 1024, h: 512 };
  // the SJ3 BACK: 672 px wide, parallax 0.5, exactly enough for 320 + 0.5 · (1024 − 320)
  const back = newLayer('tlo', 'BACK1.png', { parallaxX: 0.5, parallaxY: 0.5 });
  const pic = { w: 672, h: 356 };
  it('16:10: unchanged', () => {
    expect(pngFit(back, pic, 5, { w: 320, h: 200 }, canvas)).toBe(back);
  });
  it('the ground (parallax 1) is never scaled', () => {
    const ground = newLayer('teren', 'FRONT1.png');
    expect(pngFit(ground, { w: 1024, h: 512 }, 5, { w: 384, h: 216 }, canvas)).toBe(ground);
  });
  it('16:9: drawn larger with whole buffer px per picture px, covering the reach', () => {
    const fov = { w: 384, h: 216 };
    const l = pngFit(back, pic, 5, fov, canvas);
    const s = 5 / l.k; // buffer px per picture px
    expect(Number.isInteger(Math.round(s * 1e9) / 1e9)).toBe(true);
    const e = 1 / l.k;
    expect(l.offsetX).toBeLessThanOrEqual(0);
    expect(l.offsetX + 672 * e).toBeGreaterThanOrEqual(fov.w + 0.5 * (canvas.w - fov.w));
    expect(l.offsetY).toBeLessThanOrEqual(0);
    expect(l.offsetY + 356 * e).toBeGreaterThanOrEqual(fov.h + 0.5 * (canvas.h - fov.h) - 1e-9);
  });
});

describe('the drawing scale of a far PNG layer', () => {
  it('missing = 1, clamped to 0.4 … 1, and 1 is not kept', () => {
    const cfg = (scale: unknown): PackConfig => parsePackConfig({ schemaVersion: 2, id: 'x', name: 'x', profile: 'p.svg', base: {}, layers: [{ id: 'tlo', file: 'B.png', parallaxX: 0.5, parallaxY: 0.5, ...(scale === undefined ? {} : { scale }) }] });
    expect(cfg(undefined).layers[0]!.scale).toBeUndefined();
    expect(cfg(0.7).layers[0]!.scale).toBe(0.7);
    expect(cfg(0.1).layers[0]!.scale).toBe(0.4);
    expect('scale' in cfg(1).layers[0]!).toBe(false);
  });
  it('a picture wider than the view is drawn smaller, as far as it still covers', () => {
    const l = newLayer('tlo', 'WIDE.png', { parallaxX: 0.5, parallaxY: 0.5, scale: 0.5 });
    const fit = pngFit(l, { w: 1400, h: 800 }, 4, { w: 320, h: 200 }, { w: 1024, h: 512 }, 0.5);
    const e = 1 / fit.k;
    expect(e).toBeLessThan(1);
    expect(1400 * e).toBeGreaterThanOrEqual(320 + 0.5 * (1024 - 320));
    expect(Number.isInteger(Math.round((4 / fit.k) * 1e9) / 1e9)).toBe(true);
  });
});

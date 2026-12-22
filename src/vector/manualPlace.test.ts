import { describe, expect, it } from 'vitest';
import { hillLines, LIP_MIN } from './frame';
import { DEFAULT_PLACE, fitPlace, nativePlace, normalizeVector, placeOf, defaultVector } from './recipe';
import { manualShape } from './scene';
import { loadTestHill } from './hill2/testHills';
import { sameLine } from './guides';

describe('a guide line in the SVG that no longer matches the parameters', () => {
  const line: [number, number][] = [[0, 0], [100, 50], [200, 60]];
  it('is the same line with extra points on it, not the same when moved or cut', () => {
    expect(sameLine([[0, 0], [50, 25.4], [100, 50], [200, 60]], line)).toBe(true);
    expect(sameLine(line.map(([x, y]) => [x, y + 6] as [number, number]), line)).toBe(false);
    expect(sameLine(line.slice(0, 2), line)).toBe(false);
  });
});

describe('manual SVG layer: position and scale', () => {
  const size = { w: 400, h: 200 };

  it('default is the whole layer, as before', () => {
    expect(manualShape('a.svg', size.w, size.h).box).toEqual([0, 0, 400, 200]);
    expect(placeOf(defaultVector(), 'mtn-far')).toEqual(DEFAULT_PLACE);
  });

  it('moves and scales the picture', () => {
    expect(manualShape('a.svg', 400, 200, { x: 10, y: -5, sx: 0.5, sy: 2 }).box).toEqual([10, -5, 210, 395]);
  });

  it('keeps the proportions of the file, or its own units, standing on the bottom edge', () => {
    const fit = fitPlace(size, { w: 100, h: 100 });
    expect(manualShape('a.svg', 400, 200, fit).box).toEqual([100, 0, 300, 200]);
    const one = nativePlace(size, { w: 100, h: 50 });
    expect(manualShape('a.svg', 400, 200, one).box).toEqual([150, 150, 250, 200]);
  });

  it('stores only places that differ from the default, clamped', () => {
    const r = normalizeVector({ ...defaultVector(), place: { 'mtn-far': { ...DEFAULT_PLACE }, ridges: { x: 3, y: 0, sx: 100, sy: 1 } } });
    expect(r.place).toEqual({ ridges: { x: 3, y: 0, sx: 20, sy: 1 } });
    expect(normalizeVector(defaultVector()).place).toBeUndefined();
  });
});

describe('the white side of the landing hill follows the snow line', () => {
  it.each(['k40', 'k120', 'k240', 'lahti'])('%s: it widens with the line', (id) => {
    const h = loadTestHill(id);
    const input = h.frame.input;
    const lines = hillLines(input);
    // a snow line twice as deep must make a deeper white side, point for point
    const snow = input.guides.snow!;
    const land = lines.landing;
    const deeper = { ...input, guides: { ...input.guides, snow: { ...snow, pts: snow.pts.map(([x, y]) => [x, land(x) + 2 * (y - land(x))] as [number, number]) } } };
    const wide = hillLines(deeper);
    for (let x = lines.edge + 20; x < lines.end - 20; x += 17) {
      const depth = lines.lip(x) - land(x);
      expect(depth).toBeGreaterThanOrEqual(LIP_MIN);
      if (depth > LIP_MIN + 1) expect(wide.lip(x) - land(x)).toBeGreaterThan(depth * 1.7);
    }
  });
});

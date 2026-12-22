import { describe, expect, it } from 'vitest';
import { hillLines } from './frame';
import { loadTestHill } from './hill2/testHills';
import { VEC_LAYERS, normalizeVector } from './recipe';
import { buildScene } from './scene';
import { nestedSvg, referenceLayer, scenesToSvg } from './svgExport';

const hill = loadTestHill('k120');
const recipe = normalizeVector(hill.cfg.vector);
const balanced = (svg: string, tag: string): boolean =>
  (svg.match(new RegExp(`<${tag}\\b[^>]*[^/]>`, 'g')) ?? []).length === (svg.match(new RegExp(`</${tag}>`, 'g')) ?? []).length;

describe('the layers behind the barrier and on the run-out', () => {
  it('are drawn in the order: terrain, stadium, hill, run-out boards, foreground; all move with the ground', () => {
    const order = VEC_LAYERS.filter((l) => ['ground', 'stadium', 'hill', 'bands', 'front'].includes(l.id));
    expect(order.map((l) => l.id)).toEqual(['ground', 'stadium', 'hill', 'bands', 'front']);
    expect(order.map((l) => l.z)).toEqual([...order.map((l) => l.z)].sort((a, b) => a - b));
    for (const l of order) expect([l.parallax, l.parallaxY]).toEqual([1, 1]);
    expect(order.every((l) => l.z < 0)).toBe(true); // behind the jumper and the precipitation
  });

  it('the boards stand on the flat run-out, from the "bands" line down to the snow', () => {
    const scene = buildScene(recipe, hill.frame);
    const bands = scene.layers.find((l) => l.id === 'bands')!;
    expect(bands.shapes.length).toBeGreaterThan(3);
    expect(bands.shapes.every((s) => s.role === 'band')).toBe(true);
    const lines = hillLines(hill.frame.input);
    const guide = hill.frame.input.guides.bands!;
    const from = Math.min(...guide.pts.map((p) => p[0]));
    for (const s of bands.shapes) {
      expect(s.box[0]).toBeGreaterThanOrEqual(from - 4); // the box includes the stroke
      expect(s.box[2]).toBeLessThanOrEqual(lines.end + 4);
    }
  });

  it('the stadium has no generator: it appears only as a file of the user', () => {
    expect(buildScene(recipe, hill.frame).layers.some((l) => l.id === 'stadium')).toBe(false);
    const manual = normalizeVector({ ...recipe, mode: 'manual', files: { stadium: 'x-stadium.svg' } });
    const layer = buildScene(manual, hill.frame).layers.find((l) => l.id === 'stadium')!;
    expect(layer.shapes).toHaveLength(1);
    expect(layer.w).toBe(Math.ceil(hill.frame.input.w));
  });
});

describe('layered SVG export', () => {
  const file = '<?xml version="1.0"?><!DOCTYPE svg><svg width="100%" height="100%" viewBox="0 0 50 20" xmlns="http://www.w3.org/2000/svg" xmlns:serif="http://www.serif.com/" style="fill-rule:evenodd;"><defs><linearGradient id="g0"/></defs><path serif:id="a" id="p" fill="url(#g0)" d="M0 0L1 1"/></svg>';

  it('a file goes into its rectangle with its own ids', () => {
    const out = nestedSvg(file, [10, 5, 110, 45], 'vec-stadium');
    expect(out).toMatch(/^<svg [^>]*x="10" y="5" width="100" height="40" viewBox="0 0 50 20" preserveAspectRatio="none"/);
    expect(out).toContain('id="vec-stadium-g0"');
    expect(out).toContain('url(#vec-stadium-g0)');
    expect(out).toContain('serif:id="a"');
    expect(out).toContain('style="fill-rule:evenodd;"');
    expect(out).not.toContain('<?xml');
  });

  it('every plane is a named layer in the coordinates of the hill, with the reference lines as one more', () => {
    const manual = normalizeVector({ ...recipe, mode: 'manual', files: { stadium: 'x-stadium.svg' } });
    const scene = buildScene(manual, hill.frame);
    const svg = scenesToSvg(scene.layers, {
      w: Math.ceil(hill.frame.input.w),
      h: Math.ceil(hill.frame.input.h),
      label: (id) => VEC_LAYERS.find((l) => l.id === id)!.label,
      offset: (l) => [100 * (1 - l.parallax), 40 * (1 - l.parallaxY)],
      file: () => file,
      overlay: referenceLayer(hill.frame.input, () => '#00FF00'),
    });
    expect(svg).toContain(`viewBox="0 0 ${Math.ceil(hill.frame.input.w)} ${Math.ceil(hill.frame.input.h)}"`);
    expect((svg.match(/inkscape:groupmode="layer"/g) ?? []).length).toBe(scene.layers.length + 1);
    // world layers are not moved, a plane with parallax lies where the camera shows it
    expect(/<g id="vec-ground"[^>]*>/.exec(svg)![0]).not.toContain('transform');
    expect(/<g id="vec-mtn-far"[^>]*>/.exec(svg)![0]).toContain('transform="translate(88 36.8)"');
    expect(svg).toContain('viewBox="0 0 50 20"'); // the stadium file
    expect(svg).toContain('id="ref-zeskok"');
    expect(balanced(svg, 'g')).toBe(true);
    expect(balanced(svg, 'svg')).toBe(true);
    const ids = [...svg.matchAll(/\sid="([^"]+)"/g)].map((x) => x[1]);
    expect(new Set(ids).size).toBe(ids.length);
  });
});

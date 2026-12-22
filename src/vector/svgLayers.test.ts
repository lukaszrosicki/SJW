// Wektor → ręczny: the check of a layer SVG, the recipe fields and the manual layer in the scene.
import { describe, expect, it } from 'vitest';
import { checkSvgLayer, manualFiles } from './svgLayers';
import { isSvgFileName, manualFile, normalizeVector, defaultVector } from './recipe';
import { buildScene, manualShape } from './scene';
import { loadTestHill } from './hill2/testHills';
import { layerSize } from './frame';
import { addCustomLayer, layerFiles, removeCustomLayer } from './layerModel';

const ok = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 358 206"><path d="M0 0L10 10Z" fill="#fff"/></svg>';

describe('manual SVG layers', () => {
  it('accepts a plain SVG and reads its viewBox; warns when the size is not the layer size', () => {
    const c = checkSvgLayer(ok, { w: 358, h: 206 });
    expect(c).toMatchObject({ ok: true, errors: [], warnings: [], size: { w: 358, h: 206 } });
    const d = checkSvgLayer(ok, { w: 400, h: 206 });
    expect(d.ok).toBe(true);
    expect(d.warnings.join(' ')).toMatch(/rozciągany.*proporcje/);
  });

  it('refuses scripts, event handlers, foreign objects, external references and non-SVG text', () => {
    const bad = [
      ok.replace('<path', '<script>alert(1)</script><path'),
      ok.replace('<path', '<path onclick="x()"'),
      ok.replace('<path', '<foreignObject/><path'),
      ok.replace('<path', '<image href="https://example.com/a.png"/><path'),
      ok.replace('fill="#fff"', 'style="fill:url(https://x/y)"'),
      '<html></html>',
      '<svg xmlns="http://www.w3.org/2000/svg"><path d="M0 0"/></svg>',
    ];
    for (const s of bad) expect(checkSvgLayer(s).ok, s.slice(0, 80)).toBe(false);
    // a local reference to a gradient is fine
    expect(checkSvgLayer(ok.replace('fill="#fff"', 'fill="url(#g1)"')).ok).toBe(true);
  });

  it('file names never leave the folder', () => {
    for (const f of ['k120-sky.svg', 'a_b.c.svg']) expect(isSvgFileName(f)).toBe(true);
    for (const f of ['../x.svg', 'a/b.svg', 'x.png', '.svg', 'a..b.svg', 'C:\\x.svg']) expect(isSvgFileName(f), f).toBe(false);
  });

  it('the recipe keeps mode and files; automatic mode ignores the files', () => {
    const r = normalizeVector({ ...defaultVector(5), mode: 'manual', files: { sky: 'k120-sky.svg', clouds: '../bad.svg' } });
    expect(r.mode).toBe('manual');
    expect(r.files).toEqual({ sky: 'k120-sky.svg' });
    expect(manualFile(r, 'sky')).toBe('k120-sky.svg');
    expect(manualFile(r, 'clouds')).toBeNull();
    const auto = normalizeVector({ ...r, mode: undefined });
    expect(manualFile(auto, 'sky')).toBeNull();
    expect(auto.files).toEqual({ sky: 'k120-sky.svg' });
    expect(manualFiles(r, ['sky', 'clouds', 'hill'])).toEqual(['k120-sky.svg']);
  });

  it('a manual layer is one picture over the whole layer, the others stay generated', () => {
    const h = loadTestHill('k120');
    const base = normalizeVector(h.cfg.vector);
    const auto = buildScene(base, h.frame);
    const man = buildScene({ ...base, mode: 'manual', files: { 'mtn-far': 'k120-mtn-far.svg' } }, h.frame);
    const far = man.layers.find((l) => l.id === 'mtn-far')!;
    const size = layerSize(h.frame, far.parallax, far.parallaxY);
    expect(far.shapes).toEqual([manualShape('k120-mtn-far.svg', size.w, size.h)]);
    for (const l of auto.layers) if (l.id !== 'mtn-far') expect(JSON.stringify(man.layers.find((x) => x.id === l.id)!.shapes), l.id).toBe(JSON.stringify(l.shapes));
  });

  it('sprites: stored clamped, drawn on top of their layer, counted as its files, gone with an own layer', () => {
    const h = loadTestHill('k120');
    const base = normalizeVector(h.cfg.vector);
    const r = normalizeVector({ ...base, sprites: [
      { id: 4, layer: 'forest', file: 'k120-sprite-a.svg', x: 10.4, y: 20, w: 50, h: 80 },
      { id: 4, layer: 'forest', file: 'k120-sprite-b.svg', x: 0, y: 0, w: 0, h: 9e9 },
      { id: 9, layer: 'forest', file: '../evil.svg', x: 0, y: 0, w: 5, h: 5 },
    ] });
    expect(r.sprites).toHaveLength(2);
    expect(new Set(r.sprites!.map((x) => x.id)).size).toBe(2);
    expect(r.sprites![1]).toMatchObject({ w: 1, h: 20000 });
    expect(normalizeVector(JSON.parse(JSON.stringify(r))).sprites).toEqual(r.sprites);
    const forest = buildScene(r, h.frame).layers.find((l) => l.id === 'forest')!;
    const plain = buildScene(base, h.frame).layers.find((l) => l.id === 'forest')!;
    expect(forest.shapes.slice(0, plain.shapes.length)).toEqual(plain.shapes);
    expect(forest.shapes.slice(plain.shapes.length).map((x) => x.image)).toEqual(['k120-sprite-a.svg', 'k120-sprite-b.svg']);
    expect(layerFiles(r, 'forest')).toEqual(expect.arrayContaining(['k120-sprite-a.svg']));
    // an own layer that holds only sprites is in the scene; removing the layer removes them
    const own = normalizeVector(base);
    const id = addCustomLayer(own, 'Las', 'forest');
    own.sprites = [{ id: 0, layer: id, file: 'k120-sprite-a.svg', x: 0, y: 0, w: 30, h: 30 }];
    expect(buildScene(own, h.frame).layers.find((l) => l.id === id)?.shapes).toHaveLength(1);
    removeCustomLayer(own, id);
    expect(own.sprites).toBeUndefined();
  });
});

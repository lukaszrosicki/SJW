import { describe, expect, it } from 'vitest';
import { groupLayers } from './tiles';
import { loadTestHill } from './hill2/testHills';
import { styledScene, sceneFiles } from './light/apply';
import { lightingOf, layerOfFile, recolourFile } from './light/load';
import { emptyLightFile, type LightStyleId } from './light/styles';
import { JUMPER, addCustomLayer, layerFiles, layerIds, layerList, layerStack, moveInStack, moveLayer, pickVariant, removeCustomLayer } from './layerModel';
import { VEC_LAYERS, normalizeVector, type VectorRecipe } from './recipe';
import { buildScene } from './scene';

const hill = loadTestHill('k120');
const base = (): VectorRecipe => normalizeVector(hill.cfg.vector);
const manual = (patch: Partial<VectorRecipe>): VectorRecipe => normalizeVector({ ...base(), mode: 'manual', ...patch });

describe('the layer list', () => {
  it('without changes it is the built-in one, with the very same depths', () => {
    expect(layerList(base()).map((l) => [l.id, l.parallax, l.parallaxY, l.z])).toEqual(VEC_LAYERS.map((l) => [l.id, l.parallax, l.parallaxY, l.z]));
  });

  it('a moved layer takes its new place; moving it back stores nothing', () => {
    const r = base();
    moveLayer(r, 'forest', 0);
    expect(layerIds(r)[0]).toBe('forest');
    const z = layerList(r).map((l) => l.z);
    expect([...z].sort((a, b) => a - b)).toEqual(z);
    moveLayer(r, 'forest', VEC_LAYERS.findIndex((l) => l.id === 'forest'));
    expect(r.order).toBeUndefined();
  });

  it('own layers stand where they are put, behind the jumper, and survive normalising', () => {
    const r = base();
    const a = addCustomLayer(r, 'drzewa', 'forest');
    const b = addCustomLayer(r, 'na wierzchu');
    const n = normalizeVector(r);
    const ids = layerIds(n);
    expect(ids[ids.indexOf('forest') + 1]).toBe(a);
    expect(ids.at(-1)).toBe(b);
    const z = layerList(n).map((l) => l.z);
    expect(z.every((v, i) => v < 0 && (i === 0 || v > z[i - 1]!))).toBe(true);
    removeCustomLayer(n, a);
    removeCustomLayer(n, b);
    expect([n.extra, n.order]).toEqual([undefined, undefined]);
  });

  it('parallax can be changed, except for the hill', () => {
    const r = normalizeVector({ ...base(), parallax: { forest: { x: 0.9, y: 0.6 }, hill: { x: 0.5, y: 0.5 }, sky: { x: 0, y: 0 } } });
    expect(r.parallax).toEqual({ forest: { x: 0.9, y: 0.6 }, hill: { x: 0.5, y: 0.5 } });
    expect(layerList(r).find((l) => l.id === 'forest')!.parallax).toBe(0.9);
    expect(layerList(r).find((l) => l.id === 'hill')!.parallax).toBe(1);
    const scene = buildScene(r, hill.frame);
    expect(scene.layers.find((l) => l.id === 'forest')!.w).toBeGreaterThan(buildScene(base(), hill.frame).layers.find((l) => l.id === 'forest')!.w);
  });
});

describe('layers in front of the jumper', () => {
  const ahead = (r: VectorRecipe): string[] => layerList(r).filter((l) => l.ahead).map((l) => l.id);

  it('by default every layer is behind him, and the scene says nothing new', () => {
    expect(ahead(base())).toEqual([]);
    expect(layerStack(base()).at(-1)).toBe(JUMPER);
    expect(buildScene(base(), hill.frame).layers.some((l) => 'ahead' in l)).toBe(false);
  });

  it('own layers, light layers and the front plane can be put in front; the hill and the background cannot', () => {
    const r = base();
    const id = addCustomLayer(r, 'siatka');
    expect(moveInStack(r, JUMPER, layerStack(r).indexOf('front'))).toBe(true);
    expect(ahead(r)).toEqual(['front', 'glow-front', id]);
    expect(moveInStack(r, JUMPER, layerStack(r).indexOf('bands'))).toBe(false);
    expect(moveInStack(r, 'hill', layerStack(r).length)).toBe(false);
    expect(ahead(r)).toEqual(['front', 'glow-front', id]);
    const n = normalizeVector(r);
    expect(ahead(n)).toEqual(['front', 'glow-front', id]);
    expect(layerList(n).every((l) => l.z < 0)).toBe(true);
    const scene = buildScene(n, hill.frame);
    expect(scene.layers.filter((l) => l.ahead).map((l) => l.id)).toEqual(['front']);
    expect(styledScene(scene, n, lightingOf(n, emptyLightFile(), 'night')).layers.filter((l) => l.ahead).map((l) => l.id)).toEqual(['front']);
  });

  it('one row dragged over the jumper goes in front, a new layer stays on the side of its neighbour', () => {
    const r = base();
    const id = addCustomLayer(r, 'barierka', 'bands');
    expect(ahead(r)).toEqual([]);
    expect(moveInStack(r, id, layerStack(r).indexOf(JUMPER))).toBe(true);
    expect(ahead(r)).toEqual([id]);
    const over = addCustomLayer(r, 'nad barierką', id);
    expect(ahead(r)).toEqual([id, over]);
    expect(ahead(r).includes(addCustomLayer(r, 'z tyłu', 'front'))).toBe(false);
    removeCustomLayer(r, id);
    expect(ahead(r)).toEqual([over]);
    removeCustomLayer(r, over);
    expect(r.ahead).toBeUndefined();
  });

  it('moving a layer in the list keeps it on its side', () => {
    const r = base();
    const id = addCustomLayer(r, 'x');
    moveInStack(r, JUMPER, layerStack(r).indexOf(id));
    expect(ahead(r)).toEqual([id]);
    moveLayer(r, id, 0);
    expect(ahead(r)).toEqual([]);
    moveLayer(r, id, layerIds(r).length);
    expect(ahead(r)).toEqual([]);
  });

  it('layers on the two sides of the jumper never share a bitmap', () => {
    const r = base();
    const id = addCustomLayer(r, 'x');
    r.extra![0]!.sun = { x: 10, y: 10, r: 20, color: '#FFFFFF' };
    moveInStack(r, JUMPER, layerStack(r).indexOf('front'));
    const groups = groupLayers(buildScene(normalizeVector(r), hill.frame));
    expect(groups.some((g) => g.id.split('+').includes('front') && g.id.split('+').includes('hill'))).toBe(false);
    expect(groups.filter((g) => g.ahead).flatMap((g) => g.id.split('+'))).toEqual(['front', id]);
  });
});

describe('variants', () => {
  const r = manual({
    files: { forest: 'f.svg' },
    variants: { forest: [{ weather: 'night', file: 'f-night.svg', asDrawn: true }, { season: 'summer', file: 'f-summer.svg' }, { season: 'summer', weather: 'night', file: 'f-sn.svg' }, { weather: 'fog' }] },
  });
  const file = (style: LightStyleId): string | null | undefined => {
    const v = pickVariant(r, 'forest', style);
    return v ? (v.file ?? null) : undefined;
  };

  it('season and weather beat the season alone, which beats the weather alone; else the default', () => {
    expect([file('day'), file('night'), file('summer-day'), file('summer-night'), file('summer-fog')]).toEqual([undefined, 'f-night.svg', 'f-summer.svg', 'f-sn.svg', 'f-summer.svg']);
    expect(file('fog')).toBeNull();
  });

  it('the scene of a style draws the picture of its variant, or leaves the layer out', () => {
    const scene = buildScene(r, hill.frame);
    const shown = (style: LightStyleId): string[] => sceneFiles(styledScene(scene, r, lightingOf(r, emptyLightFile(), style)));
    expect([shown('day'), shown('night'), shown('summer-night')]).toEqual([['f.svg'], ['f-night.svg'], ['f-sn.svg']]);
    expect(styledScene(scene, r, lightingOf(r, emptyLightFile(), 'fog')).layers.some((l) => l.id === 'forest')).toBe(false);
  });

  it('a picture painted for its conditions keeps its colours', () => {
    const text = '<svg><path fill="#808080"/></svg>';
    expect(recolourFile(r, lightingOf(r, emptyLightFile(), 'night'), 'f-night.svg', text)).toBe(text);
    expect(recolourFile(r, lightingOf(r, emptyLightFile(), 'dusk'), 'f.svg', text)).not.toBe(text);
  });

  it('the old summer files are read as summer variants', () => {
    const old = normalizeVector({ ...base(), mode: 'manual', files: { forest: 'a.svg' }, summerFiles: { forest: 'a-summer.svg' } });
    expect(old.summerFiles).toBeUndefined();
    expect(old.variants).toEqual({ forest: [{ season: 'summer', file: 'a-summer.svg' }] });
    expect(normalizeVector(old)).toEqual(old);
  });

  it('an own layer works in the automatic mode, built-in files and variants only in the manual one', () => {
    const auto = base();
    const id = addCustomLayer(auto, 'x');
    auto.files = { [id]: 'own.svg', forest: 'f.svg' };
    auto.variants = { forest: [{ season: 'summer', file: 'f-summer.svg' }] };
    const n = normalizeVector(auto);
    const styled = styledScene(buildScene(n, hill.frame), n, lightingOf(n, emptyLightFile(), 'summer-day'));
    expect(sceneFiles(styled)).toEqual(['own.svg']);
    expect(layerOfFile(n, 'own.svg')).toBe(id);
  });

  it('a layer with nothing but variants shows only then; its frames belong to it', () => {
    const s = manual({ variants: { stadium: [{ season: 'summer', file: 'crowd.svg' }] }, clips: { 'crowd.svg': { frames: ['crowd-k2.svg'], fps: 6 } } });
    const scene = buildScene(s, hill.frame);
    expect(sceneFiles(styledScene(scene, s, lightingOf(s, emptyLightFile(), 'day')))).toEqual([]);
    expect(sceneFiles(styledScene(scene, s, lightingOf(s, emptyLightFile(), 'summer-day')))).toEqual(['crowd.svg']);
    expect(layerFiles(s, 'stadium')).toEqual(['crowd.svg', 'crowd-k2.svg']);
  });
});

describe('motion and the sun in the scene', () => {
  it('a moving layer is baked alone', () => {
    const r = normalizeVector({ ...base(), motion: { ground: { kind: 'sway', dx: 1, dy: 0, period: 4 } } });
    const groups = groupLayers(buildScene(r, hill.frame)).map((g) => g.id);
    expect(groups).toContain('ground');
  });

  it('the sun is a light of its own layer: no lighting style recolours it', () => {
    const r = base();
    const id = addCustomLayer(r, 'Słońce', 'sky');
    r.extra![0]!.sun = { x: 100, y: 50, r: 40, color: '#FFE7A8' };
    const n = normalizeVector(r);
    const scene = buildScene(n, hill.frame);
    const sun = scene.layers.find((l) => l.id === id)!;
    expect(sun.shapes.every((s) => s.blend === 'screen')).toBe(true);
    expect(styledScene(scene, n, lightingOf(n, emptyLightFile(), 'dusk')).layers.find((l) => l.id === id)!.shapes).toEqual(sun.shapes);
  });
});

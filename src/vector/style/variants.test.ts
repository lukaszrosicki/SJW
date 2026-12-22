// SPDX-License-Identifier: GPL-3.0-or-later
import { describe, expect, it } from 'vitest';
import tatraPalette from '../../../public/palettes/tatra.json';
import { layerStack } from '../layerModel';
import { newHillVector, normalizeVector } from '../recipe';
import { applyCopies, applyOff, applyStyleLayers, GENERATED_LAYERS, keyOf, mergeOrder } from './layers';
import { mistSvg, newMist, normalizeMist } from './mist';
import { chooseFromPool, poolVariants } from './variants';
import { applyLook, textureSvg, TEXTURES, toneOf } from './textures';
import { chooseVariants, newVariantId, type Variants } from './variants';

const variant = (id: string) => ({ id, name: id, data: {} });
const some: Variants = { sky: [variant('sky-1'), variant('sky-2'), variant('sky-3')], slopes: [variant('slopes-1'), variant('slopes-2')] };

describe('variants of a style', () => {
  it('draws the same ones from the same seed and only from the approved list', () => {
    for (let seed = 1; seed < 200; seed++) {
      const a = chooseVariants(some, seed);
      expect(chooseVariants(some, seed)).toEqual(a);
      expect(some.sky!.map((v) => v.id)).toContain(a.sky);
      expect(Object.keys(a)).toEqual(['sky', 'slopes']);
    }
    expect(new Set(Array.from({ length: 60 }, (_, i) => chooseVariants(some, i).sky)).size).toBe(3);
  });

  it('keeps a wanted variant and draws again for one that is gone', () => {
    expect(chooseVariants(some, 5, { sky: 'sky-3' }).sky).toBe('sky-3');
    expect(some.sky!.map((v) => v.id)).toContain(chooseVariants(some, 5, { sky: 'sky-9' }).sky);
  });

  it('draws each kind on its own: a new sky does not move the slopes', () => {
    const more = { ...some, sky: [...some.sky!, variant('sky-4')] };
    for (let seed = 1; seed < 40; seed++) expect(chooseVariants(more, seed).slopes).toBe(chooseVariants(some, seed).slopes);
  });

  it('gives a free id', () => {
    expect(newVariantId(some, 'sky')).toBe('sky-4');
    expect(newVariantId(some, 'hills')).toBe('hills-1');
  });

  it('is kept in the recipe of a hill', () => {
    const r = normalizeVector({ ...newHillVector(1), style: 'tatra', styleVariants: { sky: 'sky-2', look: '../x' } });
    expect(r.styleVariants).toEqual({ sky: 'sky-2' });
  });
});

describe('layers of a style', () => {
  const withLayers = () => {
    const r = newHillVector(1);
    r.extra = [{ id: 'custom-1', label: GENERATED_LAYERS['slope-1']! }];
    r.files = { 'custom-1': 'a.svg' };
    return normalizeVector(r);
  };

  it('copies a layer, orders the copy and switches layers off', () => {
    const r = withLayers();
    applyCopies(r, [{ key: 'copy-1', of: 'slope-1', x: 40, y: 0, scale: 1, parallax: 0.2 }]);
    const copy = r.extra!.find((l) => l.label === GENERATED_LAYERS['copy-1'])!;
    expect(r.files![copy.id]).toBe('a.svg');
    applyCopies(r, [{ key: 'copy-1', of: 'slope-1', x: 40, y: 0, scale: 1, parallax: 0.2 }]);
    expect(r.extra!.filter((l) => l.label === GENERATED_LAYERS['copy-1'])).toHaveLength(1);
    applyStyleLayers(r, ['hill', 'copy-1']);
    const keys = layerStack(r).map((id) => keyOf(r, id));
    expect(keys.indexOf('copy-1')).toBeGreaterThan(keys.indexOf('hill'));
    applyOff(r, ['slope-1', 'hill']);
    expect(r.layers!['custom-1' as never]).toBe(false);
    expect(r.layers!.hill).not.toBe(false);
  });

  it('merges the order of one hill into the list of the style', () => {
    expect(mergeOrder(['a', 'x', 'b', 'c'], ['c', 'a', 'b'])).toEqual(['c', 'x', 'a', 'b']);
    expect(mergeOrder(['a', 'b'], ['a', 'n', 'b'])).toEqual(['a', 'n', 'b']);
    expect(mergeOrder(undefined, ['a', 'b'])).toEqual(['a', 'b']);
  });
});

describe('fog bands and textures', () => {
  const ramps = tatraPalette.ramps as Record<string, string[]>;
  const all = new Set(Object.values(ramps).flat().map((c) => c.toLowerCase()));
  const colours = (svg: string): string[] => (svg.match(/#[0-9a-f]{6}/gi) ?? []).map((c) => c.toLowerCase());

  it('draws a band the same way every time, in the given colour only', () => {
    const m = newMist(1);
    const one = mistSvg(m, '#aabbcc', { w: 800, h: 400 }, 200, 200, m.opacity);
    expect(mistSvg(m, '#aabbcc', { w: 800, h: 400 }, 200, 200, m.opacity)).toBe(one);
    expect(new Set(colours(one))).toEqual(new Set(['#aabbcc']));
    expect(normalizeMist({ n: 99, opacity: 7 })).toMatchObject({ n: 6, opacity: 1 });
  });

  it('has the five textures, drawn only in palette colours', () => {
    expect(TEXTURES).toHaveLength(5);
    for (const t of TEXTURES) for (const c of colours(textureSvg(t.id, ramps[t.ramp]!))) expect(all).toContain(c);
  });

  it('puts a look on a hill and takes it off', () => {
    const r = newHillVector(1);
    const texts = applyLook(r, { textures: { beam: 'planks' }, colours: { wall: 'rock.2', beam: 'nope.1' } }, ramps, 'test');
    expect(Object.keys(texts)).toEqual(['test-tex-beam.svg']);
    expect(r.substructure).toEqual({ colours: { wall: toneOf(ramps, 'rock.2') }, textures: { beam: { file: 'test-tex-beam.svg', w: 32, h: 24 } } });
    applyLook(r, {}, ramps, 'test');
    expect(r.substructure).toBeUndefined();
  });
});

describe('variants of other styles', () => {
  const own = { mountains: [{ id: 'mountains-1', name: 'A', data: 1 }] };
  const pool = poolVariants(own, [{ id: 'finnish', name: 'Fiński', variants: { hills: [{ id: 'hills-3', name: 'jezioro', data: 3 }] } }]);
  it('are taken only when the hill names them', () => {
    expect(chooseFromPool(own, pool, 5)).toEqual({ mountains: 'mountains-1' });
    expect(chooseFromPool(own, pool, 5, { hills: 'finnish/hills-3' })).toEqual({ mountains: 'mountains-1', hills: 'finnish/hills-3' });
  });
});

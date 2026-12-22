import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { layerStack } from '../layerModel';
import { normalizeVector, type VectorRecipe } from '../recipe';
import { applyStyleLayers, GENERATED_LAYERS } from './layers';
import { PolyStyle } from './poly';

const json = <T>(path: string): T => JSON.parse(readFileSync(path, 'utf8')) as T;
const palette = json('public/palettes/tatra.json');
const tatra = PolyStyle.normalize(json('public/styles/tatra.json'), palette);
const hill = (id: string): VectorRecipe => normalizeVector(json<{ vector: VectorRecipe }>(`public/hills/pack/${id}.json`).vector, 1);
/** a hill whose layers came from the generators, slopes in front included */
const layered = (): VectorRecipe => normalizeVector(json<{ vector: VectorRecipe }>('src/testdata/layered/zakopane.json').vector, 1);
/** the stack with the generated layers by their keys */
const keys = (r: VectorRecipe): string[] =>
  layerStack(r).map((id) => Object.keys(GENERATED_LAYERS).find((k) => GENERATED_LAYERS[k] === r.extra?.find((l) => l.id === id)?.label) ?? id);
const tatraHills = readdirSync('public/hills/pack').filter((f) => f !== 'index.json' && json<{ vector?: VectorRecipe }>(`public/hills/pack/${f}`).vector?.style === 'tatra').map((f) => f.replace('.json', ''));

describe('the layer order of a style (v2)', () => {
  it('has a key for every layer a style may name', () => {
    for (const key of Object.keys(GENERATED_LAYERS)) expect(PolyStyle.LAYERS).toContain(key);
  });

  it('knows the names the generators give their layers', () => {
    const source = ['sky-game.js', 'mountains-game.js', 'game.js'].map((f) => readFileSync(`generatory_pasm/${f}`, 'utf8')).join('\n');
    for (const [key, label] of Object.entries(GENERATED_LAYERS)) if (/^(poly|cloud|mountain)/.test(key)) expect(source).toContain(`'${label}'`);
  });

  it.each(tatraHills)('%s keeps the order it has', (id) => {
    const r = hill(id);
    const before = JSON.stringify(r);
    expect(applyStyleLayers(r, tatra.layers)).toBe(true);
    expect(JSON.stringify(r)).toBe(before);
  });

  it('puts a slope in front of the jump', () => {
    const r = layered();
    const order = tatra.layers!.filter((k) => k !== 'slope-3');
    order.splice(order.indexOf('hill') + 1, 0, 'slope-3');
    expect(applyStyleLayers(r, order)).toBe(true);
    const now = keys(r);
    expect(now.indexOf('slope-3')).toBeGreaterThan(now.indexOf('hill'));
    expect(now.indexOf('slope-3')).toBeLessThan(now.indexOf('jumper'));
    expect(now.filter((k) => k !== 'slope-3')).toEqual(keys(layered()).filter((k) => k !== 'slope-3'));
  });

  it('refuses the jump in front of the jumper', () => {
    expect(PolyStyle.validate({ ...(json('public/styles/tatra.json') as object), layers: ['jumper', 'hill'] }, palette)).toEqual(['layers: warstwa hill nie może stać przed skoczkiem']);
    expect(PolyStyle.validate({ ...(json('public/styles/tatra.json') as object), layers: ['hill', 'moon', 'hill'] }, palette)).toHaveLength(2);
  });
});

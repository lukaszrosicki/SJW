import { describe, expect, it } from 'vitest';
import { defaultVector, normalizeVector, type VectorRecipe } from '../recipe';
import { buildScene, sceneHash } from '../scene';
import { VEC_PALETTES } from '../palette';
import { loadTestHill } from './testHills';

const hill = loadTestHill('k120');
const base = normalizeVector(hill.cfg.vector ?? defaultVector(1));
const scene = (rails?: VectorRecipe['rails']) => buildScene(normalizeVector({ ...base, rails }), hill.frame);
const shapes = (rails: VectorRecipe['rails'] | undefined, role: string) => scene(rails).layers.find((l) => l.id === 'hill')!.shapes.filter((s) => s.role === role);
const WOOD: string[] = Object.values(VEC_PALETTES.day.fence);

describe('the barriers', () => {
  it('the metal barrier is the default and is not stored', () => {
    expect(sceneHash(scene({ inrun: 'metal', landing: 'metal' }))).toBe(sceneHash(scene()));
    expect(normalizeVector({ ...base, rails: { inrun: 'metal' } }).rails).toBeUndefined();
    expect(normalizeVector({ ...base, rails: { inrun: 'wood', landing: 'x' as 'wood' } }).rails).toEqual({ inrun: 'wood' });
  });

  it('each place is chosen on its own', () => {
    expect(shapes({ inrun: 'wood' }, 'barrier')).toEqual(shapes(undefined, 'barrier'));
    expect(shapes({ landing: 'none' }, 'barrier')).toHaveLength(0);
    expect(shapes({ landing: 'none' }, 'railing')).toEqual(shapes(undefined, 'railing'));
  });

  it('the wooden one is a closed fence in the wood colours, without see-through paint', () => {
    const list = shapes({ landing: 'wood' }, 'barrier');
    expect(list.length).toBeGreaterThanOrEqual(5);
    expect(list.every((s) => WOOD.includes((s.fill ?? s.stroke!.paint) as string))).toBe(true);
    expect(shapes({ inrun: 'wood' }, 'railing').filter((s) => WOOD.includes((s.fill ?? s.stroke?.paint) as string)).length).toBeGreaterThanOrEqual(5);
  });
});

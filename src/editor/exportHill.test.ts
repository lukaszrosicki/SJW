import { describe, expect, it } from 'vitest';
import { newLayer } from '../vector/packLayers';
import { planExport } from './exportHill';

const sizes: Record<string, { w: number; h: number }> = { 'art.png': { w: 600, h: 300 }, 'front.png': { w: 220, h: 100 }, 'sky.png': { w: 500, h: 200 } };
const size = (f: string) => sizes[f] ?? null;

describe('export of the whole hill', () => {
  it('uses the largest k, draws back to front and keeps every layer at its offset', () => {
    const plan = planExport([newLayer('art', 'art.png', { k: 3, z: 2 }), newLayer('teren', 'front.png', { k: 1, z: 0 })], size, { w: 200, h: 100 });
    expect(plan.scale).toBe(3);
    expect(plan.items.map((i) => i.layer.id)).toEqual(['teren', 'art']);
    // the terrain layer sticks out 20 grid px to the right of the profile canvas
    expect([plan.width, plan.height]).toEqual([660, 300]);
    expect(plan.items[0]).toMatchObject({ x: 0, y: 0, w: 660, h: 300 });
  });
  it('a parallax background does not widen the frame; a negative offset of the terrain does; missing pictures are listed', () => {
    const plan = planExport(
      [newLayer('tlo', 'sky.png', { z: -1, parallaxX: 0.5 }), newLayer('teren', 'front.png', { offsetX: -10, offsetY: -5 }), newLayer('x', 'gone.png', { z: 3 })],
      size,
      { w: 200, h: 100 },
    );
    expect([plan.width, plan.height]).toEqual([220, 105]);
    expect(plan.items.find((i) => i.layer.id === 'tlo')).toMatchObject({ x: 10, y: 5, w: 500 });
    expect(plan.missing).toEqual(['x']);
  });
});

// Scenery 2.0, stage 2: the landscape planes P0–P4 and the fog bands. Parallax as in SPECIFICATION §3, no gaps at the edges of
// the camera range, translucent fog, whole clouds, deterministic planes that do not depend on one another, and the firs around
// the hill never above the profile.
import { describe, expect, it, vi } from 'vitest';
import { VEC_LAYERS, defaultVector, normalizeVector, type VectorRecipe } from '../recipe';
import { buildScene, sceneHash } from '../scene';
import type { VecScene } from '../types';
import { loadTestHill } from '../hill2/testHills';
import { readHill } from '../hill2/adapter';
import { decorTrees, decorRoof } from '../hill2/decor';
import { layerSize } from '../frame';

const IDS = ['k40', 'k120', 'k240'] as const;
const hills = Object.fromEntries(IDS.map((id) => [id, loadTestHill(id)])) as Record<(typeof IDS)[number], ReturnType<typeof loadTestHill>>;
const recipeOf = (id: (typeof IDS)[number]): VectorRecipe => normalizeVector(hills[id].cfg.vector ?? defaultVector(1));
const sceneOf = (id: (typeof IDS)[number], r = recipeOf(id)): VecScene => buildScene(r, hills[id].frame);

describe('scenery 2.0: landscape planes', () => {
  it('has the planes of the specification in draw order, with its parallax X / Y', () => {
    const want: Record<string, [number, number]> = { sky: [0, 0], 'mtn-far': [0.12, 0.08], 'fog-far': [0.17, 0.1], ridges: [0.28, 0.18], 'fog-mid': [0.35, 0.22], valley: [0.48, 0.32], 'fog-valley': [0.6, 0.4], forest: [0.75, 0.55], ground: [1, 1], hill: [1, 1] };
    for (const [id, [px, py]] of Object.entries(want)) expect(VEC_LAYERS.find((l) => l.id === id), id).toMatchObject({ parallax: px, parallaxY: py });
    const z = VEC_LAYERS.map((l) => l.z);
    expect([...z].sort((a, b) => a - b)).toEqual(z);
  });

  it('every opaque plane reaches the bottom of its layer, so no camera position shows a gap under it', () => {
    for (const id of IDS) {
      const s = sceneOf(id);
      for (const l of s.layers) {
        if (!['sky', 'mtn-far', 'ridges', 'valley', 'forest'].includes(l.id)) continue;
        const { w, h } = layerSize(hills[id].frame, l.parallax, l.parallaxY);
        expect([l.w, l.h]).toEqual([w, h]);
        const bottom = Math.max(...l.shapes.map((sh) => sh.box[3]));
        const left = Math.min(...l.shapes.map((sh) => sh.box[0]));
        const right = Math.max(...l.shapes.map((sh) => sh.box[2]));
        expect(bottom, `${id} ${l.id}`).toBeGreaterThanOrEqual(l.h);
        expect(left, `${id} ${l.id}`).toBeLessThanOrEqual(0);
        expect(right, `${id} ${l.id}`).toBeGreaterThanOrEqual(l.w);
      }
    }
  });

  it('fog is translucent; clouds are whole inside their layer', () => {
    const s = sceneOf('k120');
    for (const l of s.layers.filter((x) => x.id.startsWith('fog'))) {
      expect(l.shapes.length).toBeGreaterThan(0);
      for (const sh of l.shapes) {
        const stops = typeof sh.fill === 'string' ? [sh.fill] : sh.fill && 'stops' in sh.fill ? sh.fill.stops.map((x) => x[1]) : [];
        for (const c of stops) expect(c).toMatch(/^rgba\(\d+,\d+,\d+,(0(\.\d+)?)\)$/);
      }
    }
    const clouds = s.layers.find((l) => l.id === 'clouds')!;
    expect(clouds.shapes.length).toBeGreaterThan(0);
    for (const sh of clouds.shapes) {
      expect(sh.box[0]).toBeGreaterThanOrEqual(-1);
      expect(sh.box[2]).toBeLessThanOrEqual(clouds.w + 1);
    }
  });

  it('is deterministic, never calls Math.random, and one knob changes only its own plane', () => {
    const spy = vi.spyOn(Math, 'random');
    const a = sceneOf('k120');
    expect(sceneHash(a)).toBe(sceneHash(sceneOf('k120')));
    expect(spy).not.toHaveBeenCalled();
    spy.mockRestore();
    const b = sceneOf('k120', { ...recipeOf('k120'), peaks: 1.3 });
    for (const l of a.layers) {
      const same = JSON.stringify(l.shapes) === JSON.stringify(b.layers.find((x) => x.id === l.id)!.shapes);
      expect(same, l.id).toBe(l.id !== 'mtn-far');
    }
  });

  it('the firs around the hill keep their crowns below the profile', () => {
    for (const id of IDS) {
      const geo = readHill(hills[id].frame);
      const trees = decorTrees(geo, recipeOf(id).seed, 1);
      expect(trees.length).toBeGreaterThan(10);
      for (const t of trees) for (let x = t.x - t.h * 0.3; x <= t.x + t.h * 0.3; x += 2) expect(t.y - t.h).toBeGreaterThanOrEqual(decorRoof(geo, x) - 1e-9);
      expect(decorTrees(geo, 1, 0)).toEqual([]);
    }
  });
});

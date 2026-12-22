// Scenery 2.0: the ProfileAdapter only reads, the HillVisualBuilder keeps the riding surfaces on the profile, uses roles and
// filled bands instead of lines, and stays deterministic and inside the bake budget.
import { describe, expect, it, vi } from 'vitest';
import { hillLines } from '../frame';
import { normalizeVector, defaultVector, type VectorRecipe } from '../recipe';
import { buildScene, sceneHash } from '../scene';
import { scenesToSvg } from '../svgExport';
import { groupLayers, planTiles, tileBytes } from '../tiles';
import type { PathData, Shape, VecScene } from '../types';
import { readHill } from './adapter';
import { BELOW_PROFILE, HILL_ROLES, builderCurves, type HillRole } from './builder';
import { loadTestHill } from './testHills';
import { HILL_TONES, tonesOf } from './palette';
import { LANDSCAPE_TONES } from '../landscape/palette';

const IDS = ['k40', 'k120', 'k240', 'lahti'] as const;
const hills = Object.fromEntries(IDS.map((id) => [id, loadTestHill(id)])) as Record<(typeof IDS)[number], ReturnType<typeof loadTestHill>>;
const recipeOf = (id: (typeof IDS)[number]): VectorRecipe => normalizeVector(hills[id].cfg.vector ?? defaultVector(1));
const sceneOf = (id: (typeof IDS)[number]): VecScene => buildScene(recipeOf(id), hills[id].frame);
const layer = (s: VecScene, id: string): Shape[] => s.layers.find((l) => l.id === id)!.shapes;

/** the end points of the path commands (move / line / cubic end), and every control point */
function points(d: PathData): [number, number][] {
  const out: [number, number][] = [];
  for (let i = 0; i < d.length; ) {
    const op = d[i++];
    const pairs = op === 2 ? 3 : op === 3 ? 0 : 1;
    for (let p = 0; p < pairs; p++) out.push([d[i++]!, d[i++]!]);
  }
  return out;
}
const r2 = (v: number): number => Math.round(v * 100) / 100;

describe('scenery 2.0: ProfileAdapter', () => {
  it('only reads: the frame and the config are the same after reading, the result is frozen', () => {
    const h = hills.k120;
    const before = JSON.stringify([h.frame.input, h.cfg]);
    const geo = readHill(h.frame, h.pack.imp.report);
    expect(JSON.stringify([h.frame.input, h.cfg])).toBe(before);
    expect(Object.isFrozen(geo)).toBe(true);
    expect(Object.isFrozen(geo.inrunTop)).toBe(true);
    expect(Object.isFrozen(geo.guides)).toBe(true);
    expect(() => ((geo as { edge: number }).edge = 1)).toThrow();
  });

  it('hands out the profile vertices as the physics reads them, and P / K / HS on the landing line', () => {
    for (const id of IDS) {
      const h = hills[id];
      const geo = readHill(h.frame, h.pack.imp.report);
      expect(geo.inrunTop.map((p) => [...p])).toEqual(h.frame.input.inrun);
      for (const [x, y] of geo.landingTop.slice(1)) expect(y).toBe(h.frame.input.landing.find((p) => p[0] === x)![1]);
      // K: 120 m of chord on K120, at the grid column of the generator's own K mark (741.1)
      if (id === 'k120') {
        expect(r2(geo.marks.K!.m)).toBeCloseTo(120, 1);
        expect(geo.marks.K!.x).toBeCloseTo(741.2, 0);
      }
      expect(geo.px(geo.mPerPx * 10)).toBeCloseTo(10, 9);
    }
  });
});

describe('scenery 2.0: HillVisualBuilder', () => {
  it('the top of the landing snow and of the inrun track is the profile polyline itself', () => {
    for (const id of IDS) {
      const geo = readHill(hills[id].frame);
      const hill = layer(sceneOf(id), 'hill');
      const snow = hill.find((s) => s.role === 'snow-surface')!;
      const top = points(snow.d).slice(0, geo.landingTop.length);
      expect(top).toEqual(geo.landingTop.map(([x, y]) => [r2(x), r2(y)]));
      const track = hill.find((s) => s.role === 'inrun-track')!;
      expect(points(track.d).slice(0, geo.inrunTop.length)).toEqual(geo.inrunTop.map(([x, y]) => [r2(x), r2(y)]));
    }
  });

  it('nothing of the riding surface or below it sticks out above the profile', () => {
    for (const id of IDS) {
      const geo = readHill(hills[id].frame);
      for (const s of layer(sceneOf(id), 'hill')) {
        if (!BELOW_PROFILE.includes(s.role as HillRole)) continue;
        for (const [x, y] of points(s.d)) {
          if (x < geo.start - 0.01 || x > geo.end + 0.01) continue;
          // at the edge column the drop is vertical: either side of it is the profile there
          const at = Math.abs(x - geo.edge) < 0.6 ? Math.min(geo.inrun(geo.edge), geo.landing(geo.edge)) : geo.profile(x);
          expect(y, `${id} ${s.role} at x=${x}`).toBeGreaterThanOrEqual(at - 0.011);
        }
      }
    }
  });

  it('every shape has a known role; surfaces and structure are fills, lines only for railings and boards', () => {
    const strokeOk: HillRole[] = ['railing', 'barrier', 'board'];
    for (const id of IDS) {
      const s = sceneOf(id);
      for (const sh of [...layer(s, 'hill'), ...layer(s, 'ground')]) {
        expect(HILL_ROLES).toContain(sh.role);
        if (sh.stroke) expect(strokeOk, `${id} ${sh.role}`).toContain(sh.role);
      }
    }
  });

  it('paints only the colours of its palettes (hill tones, the firs of the landscape; railing, barrier and boards are V1 objects)', () => {
    const own = new Set([...tonesOf(HILL_TONES.day), ...Object.values(LANDSCAPE_TONES.day.fir)]);
    const colours = (p: Shape['fill']): string[] => (p === undefined ? [] : typeof p === 'string' ? [p] : p.stops.map((s) => s[1]));
    for (const sh of [...layer(sceneOf('k120'), 'hill'), ...layer(sceneOf('k120'), 'ground')]) {
      if (['railing', 'barrier', 'board'].includes(sh.role!)) continue;
      for (const c of colours(sh.fill)) expect(own, sh.role).toContain(c);
    }
  });

  it('the smoothed terrain never drops below the ground (no gap under the hill); the foundation stays under the snow', () => {
    for (const id of IDS) {
      const geo = readHill(hills[id].frame);
      const c = builderCurves(geo);
      for (let x = -8; x < geo.w + 8; x += 1.5) expect(c.terrainTop(x)).toBeLessThanOrEqual(geo.ground(x) + 1e-9);
      for (let x = geo.edge; x <= geo.end; x += 2) expect(c.foundationBottom(x)).toBeGreaterThanOrEqual(geo.lip(x) + 6 - 1e-9);
    }
  });

  it('is deterministic and never calls Math.random', () => {
    const spy = vi.spyOn(Math, 'random');
    expect(sceneHash(sceneOf('k120'))).toBe(sceneHash(sceneOf('k120')));
    expect(spy).not.toHaveBeenCalled();
    spy.mockRestore();
  });

  it('K240 in Full HD stays within the memory budget of the bake; tiles within the safe size', () => {
    const scene = sceneOf('k240');
    let bytes = 0;
    for (const g of groupLayers(scene)) {
      const tiles = planTiles(g, 5, 1024, g.parallax === 1 ? scene.floor : undefined);
      for (const t of tiles) expect(Math.max(t.w, t.h)).toBeLessThanOrEqual(1024);
      bytes += tileBytes(tiles);
    }
    expect(bytes / 1048576).toBeLessThan(256);
  });

  it('the ground covers the canvas under the hill at every column the camera can show', () => {
    for (const id of IDS) {
      const geo = readHill(hills[id].frame);
      const s = sceneOf(id);
      const body = layer(s, 'ground').find((sh) => sh.role === 'terrain')!;
      expect(body.box[0]).toBeLessThanOrEqual(0);
      expect(body.box[2]).toBeGreaterThanOrEqual(geo.w);
      expect(body.box[3]).toBeGreaterThanOrEqual(geo.h);
      // under the landing hill the terrain starts no lower than the foundation's bottom
      const c = builderCurves(geo);
      for (let x = geo.edge + 2; x < geo.end; x += 5) expect(c.terrainTop(x)).toBeLessThanOrEqual(c.foundationBottom(x) + 0.5);
    }
  });

  it('the adapter hands out the curves of frame.ts unchanged', () => {
    const l = hillLines(hills.k120.frame.input);
    const geo = readHill(hills.k120.frame);
    for (let x = geo.start; x < geo.end; x += 11) expect(geo.ground(x)).toBe(l.ground(x));
  });
});

describe('scenery 2.0: export', () => {
  it('exports the hill as SVG: viewBox in grid px, one group per layer, a role and an id on every shape', () => {
    const h = hills.k40;
    const s = buildScene(recipeOf('k40'), h.frame, ['ground', 'hill']);
    const svg = scenesToSvg(s.layers, { w: h.frame.input.w, h: h.frame.input.h, backdrop: '#B4E0FB', note: 'test -- note' });
    expect(svg).toContain(`viewBox="0 0 ${h.frame.input.w} ${h.frame.input.h}"`);
    expect(svg).toContain('<g id="vec-ground"');
    expect(svg).toContain('<g id="vec-hill"');
    const shapes = s.layers.reduce((n, l) => n + l.shapes.length, 0);
    expect((svg.match(/<(path|text) id="/g) ?? []).length).toBe(shapes);
    for (const role of ['terrain', 'foundation', 'snow-surface', 'inrun-track', 'support', 'tower']) expect(svg).toContain(`data-role="${role}"`);
    expect(svg).not.toMatch(/<script|href=/);
    expect(svg).not.toContain('-- note');
  });
});

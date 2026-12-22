// The near hills and lakes generator (generatory_pasm/poly-hills.js): deterministic, and every colour comes from the style's palette.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import '../../../generatory_pasm/poly-core.js';
import '../../../generatory_pasm/poly-structures.js';
import '../../../generatory_pasm/poly-mountains.js';
import '../../../generatory_pasm/poly-style.js';
import '../../../generatory_pasm/poly-hills.js';

const json = <T>(path: string): T => JSON.parse(readFileSync(path, 'utf8')) as T;
interface Hills { layer(o: Record<string, unknown>, w: number, h: number): string }
interface Look { ramps: Record<string, string[]>; full?: Record<string, string[]> }
interface Styles { normalize(raw: unknown, palette: unknown): unknown; install(style: unknown, rules: object, seed: number): string[]; resolve(style: unknown, season: string, time: string, rules: object, seed: number): Look; allowed(look: Look): Set<string> }
const g = globalThis as unknown as { PolyHills: Hills; PolyStyle: Styles };
const hills = g.PolyHills;
const style = g.PolyStyle.normalize(json('public/styles/tatra.json'), json('public/palettes/tatra.json'));
g.PolyStyle.install(style, {}, 1);

const base = { seed: 5, id: 't', palette: 'tatra', light: 135, contrast: 1, irregularity: 0.6, smooth: 0, plane: 12, horizon: 110, haze: 0.1 };
const hill = {
  ...base, type: 'hill', points: [{ x: 0, y: 40 }, { x: 0.5, y: 26 }, { x: 1, y: 38 }], cover: 'conifer', under: 'rock', band: 14,
  trees: { zones: [[0.1, 0.5]], density: 60, min: 6, max: 12, rows: 2, sink: 18, rowGap: 2, spread: 30, cluster: 20 }, treeRamps: ['conifer', 'forest2'], rowStyle: 'contrast',
  rocks: { zones: [[0.6, 0.7]], density: 6, min: 4, max: 8, sink: 30, ramp: 'rock' }, outcrops: { zones: [[0.2, 0.3]], height: 8 },
};
const lake = { ...base, type: 'lake', lake: { x: 50, width: 70, level: 40, depth: 40, flat: 1, shine: 0.5, ramp: 'water', shore: 'snow', seed: 2 } };

describe('PolyHills', () => {
  it('draws the same hill from the same options', () => {
    expect(hills.layer(hill, 600, 280)).toBe(hills.layer(structuredClone(hill), 600, 280));
  });

  it('changes with the seed and with the smoothing', () => {
    const a = hills.layer(hill, 600, 280);
    expect(hills.layer({ ...hill, seed: 6 }, 600, 280)).not.toBe(a);
    expect(hills.layer({ ...hill, smooth: 0.8 }, 600, 280)).not.toBe(a);
  });

  it('melts the snow cover in summer, unless a summer cover is chosen', () => {
    const snowy = { ...hill, cover: 'snow', under: '', trees: { ...hill.trees, zones: [] } };
    const summer = { ...snowy, palette: 'tatra-summer' };
    expect(hills.layer(summer, 600, 280)).toBe(hills.layer({ ...summer, cover: 'meadow' }, 600, 280));
    expect(hills.layer({ ...summer, coverSummer: 'rock' }, 600, 280)).not.toBe(hills.layer(summer, 600, 280));
    expect(hills.layer(snowy, 600, 280)).toBe(hills.layer({ ...snowy, coverSummer: 'rock' }, 600, 280));
  });

  it('grows rows of trees under the line of the hill a forest is tied to', () => {
    const wood = { ...base, type: 'forest', host: hill, zones: [[0, 1]], drop: 10, rows: 3, rowStep: 8, density: 30, min: 6, max: 10, treeRamps: ['conifer'], rowStyle: 'contrast' };
    const one = hills.layer({ ...wood, rows: 1 }, 600, 280);
    expect(one).toContain('translate');
    expect(hills.layer(wood, 600, 280).length).toBeGreaterThan(one.length * 2);
    expect(hills.layer({ ...wood, host: null }, 600, 280)).toBe('');
  });

  it('puts no trees on a hill without zones (no automatic forest)', () => {
    const bare = hills.layer({ ...hill, trees: { ...hill.trees, zones: [] } }, 600, 280);
    expect(bare).not.toContain('-trees');
    expect(hills.layer(hill, 600, 280)).toContain('-trees');
  });

  it('draws a lake, and another one from another seed', () => {
    const svg = hills.layer(lake, 600, 280);
    expect(svg.length).toBeGreaterThan(500);
    expect(hills.layer({ ...lake, lake: { ...lake.lake, seed: 3 } }, 600, 280)).not.toBe(svg);
  });

  it('uses only colours of the style', () => {
    const colours = [...g.PolyStyle.allowed(g.PolyStyle.resolve(style, 'winter', 'day', {}, 1)), '#3a2418'];
    const rgb = (h: string): number[] => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
    const palette = colours.map(rgb);
    // how far a colour is from the nearest mix of two palette colours (haze, shading); the trunk of a fir is in the list
    const near = (c: number[]): number => {
      let best = Infinity;
      for (const a of palette) {
        for (const b of palette) {
          const d = b.map((v, k) => v - a[k]!), n = d.reduce((s, v) => s + v * v, 0), t = n ? Math.max(0, Math.min(1, d.reduce((s, v, k) => s + v * (c[k]! - a[k]!), 0) / n)) : 0;
          best = Math.min(best, Math.hypot(...a.map((v, k) => v + d[k]! * t - c[k]!)));
          if (best <= 8) return best;
        }
      }
      return best;
    };
    for (const svg of [hills.layer(hill, 600, 280), hills.layer(lake, 600, 280)]) {
      const seen = new Set(svg.match(/#[0-9a-f]{6}\b/gi)!.map((c) => c.toLowerCase()));
      for (const c of seen) expect(near(rgb(c)), c).toBeLessThanOrEqual(8);
    }
  });
});

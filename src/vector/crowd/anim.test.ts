import { describe, expect, it } from 'vitest';
import { groupLayers } from '../tiles';
import type { VecScene } from '../types';
import { DEFAULT_CROWD_ANIM, MAX_SEGMENTS, REACTIONS, crowdGroups, normalizeCrowdAnim, poseOf, posedShapes, type CrowdAnim, type CrowdGroup, type CrowdReaction } from './anim';
import { builtinFigures } from './figures';
import { crowdShapes, newCrowd, seatsOf, takenSeats, type CrowdBlock } from './model';

const block: CrowdBlock = { id: 1, kind: 'area', points: [[0, 0.2], [1, 0.2], [1, 0.8], [0, 0.8]], rows: 6, size: 0.05, spacing: 0.012, jitter: 0.4, far: 0.8 };
const seats = seatsOf({ ...newCrowd(), blocks: [block] }, { x: 0, y: 0, w: 1000, h: 200 }, 3);
const shapes = crowdShapes(takenSeats(seats, 1), builtinFigures('winter'));
const groups = crowdGroups(shapes);
const anim = (patch: Partial<CrowdAnim> = {}): CrowdAnim => ({ ...DEFAULT_CROWD_ANIM, ...patch });
/** the groups that are off the ground or have their arms up at t */
const busy = (a: CrowdAnim, t: number, r?: CrowdReaction): CrowdGroup[] => groups.filter((g) => {
  const p = poseOf(a, g, t, r);
  return p.up || p.dy !== 0;
});
const times = Array.from({ length: 200 }, (_, i) => i * 0.05);

describe('the groups of a crowd', () => {
  it('a few per row, rows in their order, nobody lost or doubled', () => {
    expect(groups.map((g) => g.row)).toEqual([...groups.map((g) => g.row)].sort((a, b) => a - b));
    for (let row = 0; row < block.rows; row++) {
      const n = groups.filter((g) => g.row === row).length;
      expect(n).toBeGreaterThan(2);
      expect(n).toBeLessThanOrEqual(2 * MAX_SEGMENTS);
    }
    expect(groups.flatMap((g) => g.shapes).length).toBe(shapes.length);
    expect(new Set(groups.flatMap((g) => g.shapes))).toEqual(new Set(shapes));
    for (const g of groups) expect(new Set(g.shapes.map((s) => s.fan!.index % 2))).toEqual(new Set([g.parity]));
  });

  it('a fuller stand never moves anybody to another group', () => {
    const few = crowdShapes(takenSeats(seats, 0.35), builtinFigures('winter'));
    const full = new Set(shapes.map((s) => JSON.stringify(s)));
    expect(few.every((s) => full.has(JSON.stringify(s)))).toBe(true);
  });
});

describe('movement', () => {
  it('standing still is the default during the jump', () => {
    expect(times.every((t) => busy(anim(), t).length === 0)).toBe(true);
    expect(normalizeCrowdAnim({ ...DEFAULT_CROWD_ANIM })).toBeUndefined();
    expect(normalizeCrowdAnim({ during: 'wave', amp: 9 })).toEqual({ during: 'wave', amp: 1, period: 2.5, react: true });
    expect(normalizeCrowdAnim({ react: false })?.react).toBe(false);
  });

  it('every kind moves some and not all, jumps go up with raised arms and never below the feet', () => {
    for (const during of ['wave', 'rows', 'alternate', 'random'] as const) {
      const counts = times.map((t) => busy(anim({ during }), t).length);
      expect(Math.max(...counts), during).toBeGreaterThan(0);
      expect(Math.max(...counts), during).toBeLessThan(groups.length);
      for (const g of groups) for (const t of times) expect(poseOf(anim({ during }), g, t).dy).toBeLessThanOrEqual(0);
    }
  });

  it('rows jump as whole rows; every other person never both halves at once; the wave travels along', () => {
    for (const t of times) {
      const rows = anim({ during: 'rows' });
      for (let row = 0; row < block.rows; row++) expect(new Set(groups.filter((g) => g.row === row).map((g) => poseOf(rows, g, t).up)).size).toBe(1);
      expect(new Set(busy(anim({ during: 'alternate' }), t).map((g) => g.parity)).size).toBeLessThanOrEqual(1);
    }
    const wave = anim({ during: 'wave', period: 4 });
    const where = (t: number): number => {
      const up = busy(wave, t);
      return up.reduce((a, g) => a + g.along, 0) / up.length;
    };
    expect(where(2)).toBeGreaterThan(where(1.2));
  });

  it('the stands cheer after the landing, from its moment on and for a while; a better jump moves more of them', () => {
    const at = 10;
    const cheering = (kind: CrowdReaction['kind'], t: number): number => busy(anim(), t, { kind, at }).length;
    expect(cheering('great', at - 0.01)).toBe(0);
    expect(cheering('great', at + 1)).toBeGreaterThan(groups.length * 0.8);
    expect(cheering('weak', at + 1)).toBeLessThan(cheering('good', at + 1));
    expect(cheering('good', at + 1)).toBeLessThan(cheering('great', at + 1) + 1);
    expect(cheering('great', at + REACTIONS.great.seconds + 1)).toBe(0);
    expect(busy(anim({ react: false }), at + 1, { kind: 'great', at })).toEqual([]);
  });

  it('after a fall the movement stops: nobody raises their arms', () => {
    const wave = anim({ during: 'wave' });
    for (let t = 10.3; t < 12; t += 0.05) expect(groups.some((g) => poseOf(wave, g, t, { kind: 'fall', at: 10 }).up)).toBe(false);
    expect(times.some((t) => busy(wave, 14 + t, { kind: 'fall', at: 10 }).length > 0)).toBe(true);
  });

  it('a posed spectator keeps his place: the raised arms stand on the same feet', () => {
    const up = posedShapes(shapes, anim({ during: 'rows' }), 0.1);
    expect(up.length).toBe(shapes.length);
    expect(up.some((s) => s.image!.endsWith('-up.svg'))).toBe(true);
    const down = posedShapes(shapes, anim(), 5);
    expect(new Set(down)).toEqual(new Set(shapes));
  });

  it('a moving crowd is baked alone', () => {
    const layer = (id: 'ground' | 'custom-1' | 'hill', z: number, crowd?: CrowdAnim) => ({ id, z, parallax: 1, parallaxY: 1, w: 10, h: 10, shapes: [], ...(crowd ? { crowd } : {}) });
    const scene: VecScene = { backdrop: '#000000', layers: [layer('ground', -5), layer('custom-1', -4, anim()), layer('hill', -3)] };
    expect(groupLayers(scene).map((g) => g.id)).toEqual(['ground', 'custom-1', 'hill']);
  });
});

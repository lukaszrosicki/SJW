import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { buildPackHill, parsePackConfig } from '../../game/pack';
import { frameFrom } from '../hillScene';
import { readHill } from '../hill2/adapter';
import { LIGHT_STYLES } from '../light/styles';
import { groupLayers } from '../tiles';
import { sceneHash } from '../scene';
import type { VecScene } from '../types';
import type { SceneFrame } from '../frame';
import { sceneryOf, sceneryScene } from './build';
import { fanSvg } from './fans';
import { FLAGS } from './flags';
import { readBuild } from './kit';
import { PALETTES, isScenery, type SceneryId } from './palette';
import { boardName } from './stadium';
import { STYLES } from './styles';

const frameOf = (id: string): SceneFrame => {
  const cfg = parsePackConfig(JSON.parse(readFileSync(`public/hills/pack/${id}.json`, 'utf8')));
  const svg = readFileSync(cfg.profile, 'utf8');
  return frameFrom(buildPackHill(cfg, svg).pack!.imp, svg, cfg, { w: 384, h: 216 })!;
};
const HILLS = (JSON.parse(readFileSync('public/hills/pack/index.json', 'utf8')) as { hills: string[] }).hills;
/** the scenery of a hill as its file says */
const own = (id: string): { scenery: SceneryId; seed: number; build: ReturnType<typeof readBuild> } => {
  const v = (JSON.parse(readFileSync(`public/hills/pack/${id}.json`, 'utf8')) as { vector: { scenery: SceneryId; seed: number; build: unknown } }).vector;
  return { scenery: v.scenery, seed: v.seed, build: readBuild(v.build) };
};
const shapes = (s: VecScene): number => s.layers.reduce((a, l) => a + l.shapes.length, 0);

describe('scenery', () => {
  it('is the same picture for the same seed, and another one for another seed', () => {
    const f = frameOf('zakopane');
    expect(sceneHash(sceneryScene('tatra', 7, f, 'day', 'full'))).toBe(sceneHash(sceneryScene('tatra', 7, f, 'day', 'full')));
    expect(sceneHash(sceneryScene('tatra', 7, f, 'day', 'full'))).not.toBe(sceneHash(sceneryScene('tatra', 8, f, 'day', 'full')));
  });

  it('draws every hill of the game in full, with finite coordinates and layers that cover the view', () => {
    for (const id of HILLS) {
      const f = frameOf(id);
      const v = own(id);
      const s = sceneryScene(v.scenery, v.seed, f, 'day', 'full', v.build);
      expect(shapes(s), id).toBeGreaterThan(1500);
      expect(shapes(s), id).toBeLessThan(16000);
      for (const l of s.layers) {
        expect(l.w - l.parallax * (f.input.w - f.fovW), `${id} ${l.id}`).toBeGreaterThanOrEqual(f.fovW - 0.01);
        expect(l.h - l.parallaxY * (f.input.h - f.fovH), `${id} ${l.id}`).toBeGreaterThanOrEqual(f.fovH - 0.01);
        for (const q of l.shapes) if (!q.box.every(Number.isFinite) || !q.d.every(Number.isFinite)) throw new Error(`${id} ${l.id}: a broken shape (${q.role})`);
      }
    }
  });

  it('keeps the landing hill clear: no tree stands in front of the snow the jumper lands on', () => {
    for (const id of ['szczyrk', 'zakopane', 'planica']) {
      const f = frameOf(id);
      const geo = readHill(f);
      const hill = sceneryScene('tatra', 3, f, 'day', 'full').layers.find((l) => l.id === 'hill')!;
      const from = hill.shapes.findIndex((q) => q.role === 'foreground');
      expect(from).toBeGreaterThan(0);
      for (const q of hill.shapes.slice(from)) {
        const mid = (q.box[0] + q.box[2]) / 2;
        if (mid > geo.edge + 20 && mid < geo.end) expect(q.box[1], `${id} x=${mid}`).toBeGreaterThan(geo.landing(mid) - 1);
      }
    }
  });

  it('has all twelve times of day, the stands filled as asked and a file for every spectator', () => {
    const scene = sceneryOf('tatra', 3, frameOf('zakopane'));
    for (const { id } of LIGHT_STYLES) {
      const s = scene.restyle!(id, 'full');
      const people = s.layers.flatMap((l) => l.shapes).filter((q) => q.fan);
      expect(people.length).toBeGreaterThan(300);
      for (const p of people.slice(0, 40)) expect(fanSvg(p.image!), p.image).toContain('<svg');
      expect(s.layers.some((l) => l.id === 'glow-back')).toBe(/dusk|night|fog/.test(id));
    }
    const count = (n: 'empty' | 'few' | 'full'): number => scene.restyle!('day', n).layers.flatMap((l) => l.shapes).filter((q) => q.fan).length;
    expect(count('empty')).toBe(0);
    expect(count('few')).toBeLessThan(count('full') / 2);
    expect(fanSvg('fan-winter-day-99.svg')).toBeUndefined();
  });

  it('has a style, a country and a build for every hill, and every style is used', () => {
    const used = new Set<string>();
    for (const id of HILLS) {
      const v = own(id);
      expect(isScenery(v.scenery), id).toBe(true);
      expect(v.build?.country, id).toBeDefined();
      used.add(v.scenery);
    }
    expect([...used].sort()).toEqual(Object.keys(STYLES).sort());
    expect(Object.keys(PALETTES).sort()).toEqual(Object.keys(STYLES).sort());
  });

  it('draws every style in summer and at night', () => {
    const f = frameOf('szczyrk');
    for (const id of Object.keys(STYLES) as SceneryId[]) {
      for (const time of ['summer-day', 'night'] as const) {
        for (const l of sceneryScene(id, 1111, f, time, 'few').layers) for (const q of l.shapes) if (!q.d.every(Number.isFinite)) throw new Error(`${id} ${time} ${l.id}: a broken shape`);
      }
    }
  });

  it('has no flag of Russia', () => {
    expect(Object.keys(FLAGS)).not.toContain('RU');
  });

  it('writes on the boards a name that fits', () => {
    expect(['Zakopane', 'Lahti (normalna)', 'Titisee-Neustadt', 'Garmisch-Partenkirchen', 'Lake Placid'].map(boardName)).toEqual(['ZAKOPANE', 'LAHTI', 'TITISEE', 'GARMISCH', 'LAKE PLACID']);
  });

  it('is baked into few bitmaps', () => {
    expect(groupLayers(sceneryScene('tatra', 3, frameOf('planica'), 'night', 'full')).length).toBeLessThanOrEqual(9);
  });
});

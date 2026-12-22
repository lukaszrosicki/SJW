import { describe, expect, it } from 'vitest';
import { ARENA_LABELS, addArenaLayer, arenaStart } from './arena';
import { allSeats, spriteBlocks, withCrowds } from './crowd/scene';
import { loadTestHill } from './hill2/testHills';
import { arenaLayers, crowdOf, layerFiles, layerInfo, layerList, lightsLayerOf } from './layerModel';
import { lightingOf } from './light/load';
import { emptyLightFile } from './light/styles';
import { LEGACY_LAYERS, defaultVector, dropLegacyLayers, newHillVector, normalizeVector, spriteFileIn, spriteFiles, type Sprite, type VectorRecipe } from './recipe';
import { buildScene } from './scene';
import { spriteGlows, spriteScene } from './spriteStyle';
import type { VecScene } from './types';

const hill = loadTestHill('k120');
const base = (): VectorRecipe => normalizeVector(hill.cfg.vector);

const stand = (patch: Partial<Sprite> = {}): Sprite => ({
  id: 3, layer: 'custom-1', file: 'k-arena-grandstand-1-1.svg', x: 100, y: 50, w: 140, h: 64,
  gen: { kind: 'grandstand', shape: 0, variant: 0 },
  alt: [{ season: 'summer', file: 'k-arena-grandstand-1-1-summer.svg' }],
  seats: [{ points: [[0.1, 0.3], [0.4, 0.3], [0.4, 0.8], [0.1, 0.8]], rows: 3, size: 0.2, spacing: 0.04 }],
  front: 'k-arena-grandstand-1-1-front.svg',
  ...patch,
});

describe('sprites of the generator in the recipe', () => {
  it('keep their kit fields through normalization and drop broken ones', () => {
    const r = normalizeVector({ ...defaultVector(1), extra: [{ id: 'custom-1', label: 'a' }], sprites: [
      { ...stand(), lamps: [[0.5, 0.2, 0.03], [1, 2]] },
      { ...stand({ id: 4 }), seats: [{ points: [[0, 0]], rows: 2 }], alt: [{ file: 'x.svg' }, { season: 'summer', file: 'nope' }], front: 'a b' },
    ] } as unknown as VectorRecipe);
    const [a, b] = r.sprites!;
    expect(a!.gen).toEqual({ kind: 'grandstand', shape: 0, variant: 0 });
    expect(a!.alt).toEqual([{ season: 'summer', file: 'k-arena-grandstand-1-1-summer.svg' }]);
    expect(a!.seats![0]!.rows).toBe(3);
    expect(a!.lamps).toEqual([[0.5, 0.2, 0.03]]);
    expect(b!.seats).toBeUndefined();
    expect(b!.alt).toBeUndefined();
    expect(b!.front).toBeUndefined();
  });

  it('a sprite shows its summer file in summer styles and its own file otherwise', () => {
    const s = stand({ alt: [{ season: 'summer', file: 's.svg' }, { season: 'summer', weather: 'night', file: 'sn.svg' }, { weather: 'fog', file: 'f.svg' }] });
    expect(spriteFileIn(s, 'winter', 'day')).toBe(s.file);
    expect(spriteFileIn(s, 'summer', 'day')).toBe('s.svg');
    expect(spriteFileIn(s, 'summer', 'night')).toBe('sn.svg');
    expect(spriteFileIn(s, 'winter', 'fog')).toBe('f.svg');
    expect(spriteFileIn(s, 'summer', 'fog')).toBe('s.svg');
    expect(spriteFiles(s)).toEqual([s.file, 's.svg', 'sn.svg', 'f.svg', s.front]);
  });

  it('spriteScene swaps the picture of sprite shapes only', () => {
    const scene: VecScene = { layers: [{ id: 'custom-1', z: 1, w: 10, h: 10, parallax: 1, parallaxY: 1, shapes: [{ role: 'sprite', image: stand().file }, { role: 'x', image: stand().file }] }] } as unknown as VecScene;
    const r = { ...defaultVector(1), sprites: [stand()] };
    const shapes = spriteScene(scene, r, 'summer-day').layers[0]!.shapes;
    expect(shapes.map((s) => s.image)).toEqual(['k-arena-grandstand-1-1-summer.svg', stand().file]);
    expect(spriteScene(scene, r, 'day')).toBe(scene);
  });
});

describe('the zone behind the hill', () => {
  it('the starting layout makes its layers once and switches the built-in stands off', () => {
    const r = base();
    const stands = arenaStart(r)!;
    expect(arenaStart(r)).toBeNull();
    const labels = arenaLayers(r).map((id) => layerInfo(r, id).label);
    expect(labels).toEqual([ARENA_LABELS.town, ARENA_LABELS.back, ARENA_LABELS.lights, ARENA_LABELS.stands, ARENA_LABELS.crowd]);
    expect(layerInfo(r, arenaLayers(r)[0]!).parallax).toBe(0.55);
    expect(r.layers?.stadium).toBe(false);
    const back = arenaLayers(r)[1]!;
    expect(lightsLayerOf(r, back)).toBe(arenaLayers(r)[2]);
    const crowd = crowdOf(r, arenaLayers(r)[4]!)!;
    expect(crowd.host).toBe(stands);
    expect(crowd.fromSprites).toBe(true);
    // it survives normalization (zone, lightsFor, fromSprites)
    const again = normalizeVector(JSON.parse(JSON.stringify(r)));
    expect(arenaLayers(again)).toEqual(arenaLayers(r));
    expect(lightsLayerOf(again, back)).toBe(arenaLayers(r)[2]);
    expect(crowdOf(again, arenaLayers(r)[4]!)!.fromSprites).toBe(true);
  });

  it('a light layer of the zone moves with the layer whose lamps it shows', () => {
    const r = base();
    arenaStart(r);
    const town = arenaLayers(r)[0]!;
    const lights = addArenaLayer(r, 'światła miasteczka', town, true);
    const L = layerList(r).find((x) => x.id === lights)!;
    expect([L.parallax, L.parallaxY]).toEqual([0.55, 0.4]);
  });

  it('floodlight sprites give one lamp each in the light layer of their layer, and none when it is off', () => {
    const r = base();
    arenaStart(r);
    const [, back, lights] = arenaLayers(r);
    r.sprites = [{ id: 0, layer: back!, file: 'lamp.svg', x: 100, y: 200, w: 50, h: 100, lamps: [[0.2, 0.1, 0.04], [0.8, 0.1, 0.04]] }];
    const glows = spriteGlows(r);
    expect(glows.map((g) => [g.layer, g.kind === 'lamps' ? g.points : null])).toEqual([[lights, [[110, 210]]], [lights, [[140, 210]]]]);
    r.layers = { ...r.layers, [back!]: false };
    expect(spriteGlows(r)).toEqual([]);
  });

  it('spectators sit on the stands sprites; moving a stand takes its people along', () => {
    const r = base();
    const stands = arenaStart(r)!;
    const crowdId = arenaLayers(r)[4]!;
    r.sprites = [stand({ layer: stands })];
    const size = { w: 2000, h: 600 };
    const seats = allSeats(r, crowdId, size);
    expect(seats.length).toBeGreaterThan(0);
    expect(spriteBlocks(r.sprites[0]!)[0]!.id).toBe(2_000_000 + 300);
    r.sprites = [stand({ layer: stands, x: 160 })];
    const moved = allSeats(r, crowdId, size);
    expect(moved.map((s) => Math.round((s.x - 60) * 1e6))).toEqual(seats.map((s) => Math.round(s.x * 1e6)));
    // without the switch nobody sits there
    r.extra = r.extra!.map((l) => (l.id === crowdId ? { ...l, crowd: { ...l.crowd!, fromSprites: false } } : l));
    expect(allSeats(r, crowdId, size)).toEqual([]);
  });

  it('people on stands sprites are of one size: in every row and on stands scaled differently', () => {
    const r = base();
    const stands = arenaStart(r)!;
    const crowdId = arenaLayers(r)[4]!;
    r.sprites = [stand({ layer: stands }), stand({ id: 7, layer: stands, x: 400, w: 210, h: 96 })];
    const seats = allSeats(r, crowdId, { w: 2000, h: 600 });
    const fan = 0.2 * 64;
    expect(seats.length).toBeGreaterThan(0);
    // only the small random spread of seatsOf (jitter 0.35 × 12 %)
    expect(seats.every((s) => Math.abs(s.h / fan - 1) <= 0.35 * 0.12 + 1e-9)).toBe(true);
    // the bigger stand has more places, not bigger people
    const bySprite = (id: number) => seats.filter((s) => Math.floor((s.block - 2_000_000) / 100) === id).length;
    expect(bySprite(7)).toBeGreaterThan(bySprite(3));
  });

  it('the barrier of a stand comes as a still layer right over its spectators', () => {
    const r = base();
    const stands = arenaStart(r)!;
    const crowdId = arenaLayers(r)[4]!;
    r.sprites = [stand({ layer: stands })];
    const scene = withCrowds(buildScene(r, hill.frame), r, 'day', 'full');
    const fans = scene.layers.filter((l) => l.id === crowdId);
    expect(fans).toHaveLength(2);
    expect(fans[1]!.z).toBeGreaterThan(fans[0]!.z);
    expect(fans[1]!.shapes.map((s) => s.image)).toEqual([stand().front]);
    expect(layerFiles(r, stands)).toEqual(expect.arrayContaining([stand().file, stand().front, 'k-arena-grandstand-1-1-summer.svg']));
  });

  it('a layer whose sprites have a summer picture is not turned green in summer', () => {
    const r = base();
    const stands = arenaStart(r)!;
    r.sprites = [stand({ layer: stands })];
    expect(lightingOf(r, emptyLightFile(), 'summer-day').key).toContain(stands);
    r.sprites = [stand({ layer: stands, alt: undefined })];
    expect(lightingOf(r, emptyLightFile(), 'summer-day').key).not.toContain(stands);
  });
});

describe('old layers', () => {
  it('a new hill starts without the planes the generators replace', () => {
    const r = newHillVector(5);
    expect(LEGACY_LAYERS.every((id) => r.layers?.[id] === false)).toBe(true);
    expect(r.trees).toBe(0);
    expect(normalizeVector(JSON.parse(JSON.stringify(r))).layers).toEqual(r.layers);
  });

  it('dropLegacyLayers switches them off in an old hill and keeps the rest', () => {
    const r = base();
    r.layers = { ...r.layers, hill: true } as VectorRecipe['layers'];
    dropLegacyLayers(r);
    expect(LEGACY_LAYERS.every((id) => r.layers?.[id] === false)).toBe(true);
    expect(r.layers?.sky).toBeUndefined();
  });
});

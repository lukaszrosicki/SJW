import { describe, expect, it } from 'vitest';
import { coneWidth, glowShapes, newBeam, newLamps, newMatrix, newMatrixBeam, normalizeGlowStyles, normalizeGlows, type Glow, type LampsGlow, type MatrixGlow } from './glow';
import { inrunPoints, inrunReach } from './glowAlong';
import { addPoint, handlesOf, moveGlow, nearestPart, removePoint, withLength } from './glowEdit';
import { lampPlaces, lampSpots, matrixPlaces, rowLength, rowLine } from './glowShapes';
import { readHill } from './hill2/adapter';
import { yOf } from './curve';
import { styledScene, recolourSvg, sceneColours, sceneFiles } from './light/apply';
import { recolourFile } from './light/load';
import { emptyLightFile, makeLighting, type LightStyleId } from './light/styles';
import { addLightLayer, layerFiles, layerList, moveLayer, layerIds, removeCustomLayer } from './layerModel';
import { defaultVector, normalizeVector, type VectorRecipe } from './recipe';
import { buildScene, sceneHash } from './scene';
import { scenesToSvg } from './svgExport';
import { groupLayers } from './tiles';
import { loadTestHill } from './hill2/testHills';

const hill = loadTestHill('k120');
const base = normalizeVector(hill.cfg.vector ?? defaultVector(1));
const lighting = (style: LightStyleId) => makeLighting(style, emptyLightFile(), undefined);
const lit = (recipe: VectorRecipe, style: LightStyleId) => styledScene(buildScene(recipe, hill.frame), recipe, lighting(style));
const lights = [newBeam(900, 300, 700, 480), newLamps(300, 200, 340, 220, 5)];

describe('stored lights', () => {
  it('old ones go to the two built-in light layers and keep their look', () => {
    const old = [
      { kind: 'beam', plane: 'back', color: '#FFF1C4', strength: 0.55, styles: ['night'], x: 900, y: 300, tx: 700, ty: 480, angle: 28, softness: 0.7 },
      { kind: 'lamps', plane: 'front', color: '#FFE08A', strength: 0.9, styles: ['night'], x: 10, y: 20, x2: 50, y2: 40, count: 5, radius: 4 },
    ];
    const [beam, row] = normalizeGlows(old)!;
    expect(beam).toEqual(expect.objectContaining({ layer: 'glow-back', w0: 2.8, w1: coneWidth(Math.hypot(200, 180), 28), falloff: 0.5, softness: 0.7 }));
    expect(row).toEqual(expect.objectContaining({ layer: 'glow-front', points: [[10, 20], [50, 40]], curve: 'line', count: 5 }));
    expect(lampSpots(row as LampsGlow)).toEqual([[10, 20], [20, 25], [30, 30], [40, 35], [50, 40]]);
    // the shapes of the old cone: six nested trapezoids, 1.4 px to each side at the source, the full opening at the target
    const cone = glowShapes([beam!]);
    expect(cone).toHaveLength(8);
    const half = Math.hypot(200, 180) * Math.tan((28 * Math.PI) / 360);
    const d = cone[0]!.d;
    expect(Math.hypot(d[1]! - 900, d[2]! - 300)).toBeCloseTo(1.4, 1);
    expect(Math.hypot(d[4]! - 700, d[5]! - 480)).toBeCloseTo(half, 1);
    const stops = (cone[0]!.fill as unknown as { stops: [number, string][] }).stops.map(([, c]) => Number(c.split(',')[3]!.replace(')', '')));
    expect(stops[1]! / stops[0]!).toBeCloseTo(0.5, 1);
    expect(stops[2]).toBeLessThan(0.001);
  });

  it('are clamped, and what cannot be read is left out', () => {
    expect(normalizeGlows([{ kind: 'beam', x: 1, y: 2, strength: 9, styles: ['night', 'nope'] }, { kind: 'sun', x: 1, y: 1 }, { kind: 'lamps', points: [] }])).toEqual([
      expect.objectContaining({ kind: 'beam', strength: 1, styles: ['night'], layer: 'glow-back' }),
    ]);
    expect(normalizeGlows([])).toBeUndefined();
    const [m] = normalizeGlows([{ kind: 'matrix', x: 0, y: 0, rows: 99, cols: 0, housing: { file: '../x.svg' } }]) as MatrixGlow[];
    expect([m!.rows, m!.cols, m!.housing]).toEqual([20, 1, undefined]);
    // a layer that does not exist: the built-in one
    expect(normalizeGlows([{ ...lights[0], layer: 'custom-7' }])![0]!.layer).toBe('glow-back');
    expect(normalizeGlows([{ ...lights[0], layer: 'custom-7' }], ['custom-7'])![0]!.layer).toBe('custom-7');
  });

  it('come back the same from the recipe', () => {
    const matrix: MatrixGlow = { ...newMatrix(500, 200), angle: 20, long: { length: 6, thickness: 1.5, angle: 10 }, housing: { file: 'k120-housing-a.svg', w: 30, h: 20, dx: 1, dy: -2 } };
    const row: LampsGlow = { ...newLamps(0, 0, 100, 0, 4), curve: 'smooth', points: [[0, 0], [50, 20], [100, 0]], gap: 10, size: 1.2, long: { length: 7, thickness: 2 } };
    const all: Glow[] = [...lights, { ...matrix, beam: newMatrixBeam(matrix) }, row];
    const once = normalizeVector({ ...base, glows: all });
    expect(once.glows).toEqual(all);
    expect(normalizeVector(JSON.parse(JSON.stringify(once))).glows).toEqual(all);
  });

  it('keep the weathers of the light files by layer; the old plane names move over and the default is left out', () => {
    expect(normalizeGlowStyles({ back: ['dusk', 'night'], front: ['night'] })).toEqual({ 'glow-front': ['night'] });
    expect(normalizeGlowStyles({ 'custom-1': ['fog'], 'custom-2': ['fog'] }, ['custom-1'])).toEqual({ 'custom-1': ['fog'] });
  });
});

describe('rows of lamps', () => {
  it('stand at equal distances along a polyline or a smooth curve', () => {
    const bent: LampsGlow = { ...newLamps(0, 0, 0, 0, 7), points: [[0, 0], [30, 0], [30, 30]] };
    expect(lampSpots(bent)).toEqual([[0, 0], [10, 0], [20, 0], [30, 0], [30, 10], [30, 20], [30, 30]]);
    const curve: LampsGlow = { ...bent, curve: 'smooth', count: 12, points: [[0, 0], [50, 30], [100, 0]] };
    const spots = lampSpots(curve);
    const steps = spots.slice(1).map((p, i) => Math.hypot(p[0] - spots[i]![0], p[1] - spots[i]![1]));
    expect(Math.max(...steps) - Math.min(...steps)).toBeLessThan(0.3);
    expect(spots[11]).toEqual([100, 0]);
    expect(rowLine(curve.points, 'smooth')).toContainEqual([50, 30]);
    expect(rowLength(curve)).toBeGreaterThan(2 * Math.hypot(50, 30));
  });

  it('can be set by the spacing, and one lamp stands at the first point', () => {
    const row: LampsGlow = { ...newLamps(0, 0, 55, 0, 2), gap: 10 };
    expect(lampSpots(row).map((p) => p[0])).toEqual([0, 10, 20, 30, 40, 50]);
    expect(lampSpots(newLamps(10, 20, 50, 40, 1))).toEqual([[10, 20]]);
  });

  it('can be elongated, turned with the line or at a fixed angle', () => {
    const row: LampsGlow = { ...newLamps(0, 0, 0, 90, 4), long: { length: 8, thickness: 2 } };
    expect(lampPlaces(row)[1]!.angle).toBeCloseTo(90);
    const last = (g: LampsGlow) => glowShapes([g]).at(-1)!;
    const along = last(row).box;
    const fixed = last({ ...row, long: { length: 8, thickness: 2, angle: 0 } }).box;
    expect(along[3] - along[1]).toBeGreaterThan(along[2] - along[0]);
    expect(fixed[2] - fixed[0]).toBeGreaterThan(fixed[3] - fixed[1]);
    expect(glowShapes([row]).every((s) => s.stroke?.cap === 'round' && s.blend === 'screen')).toBe(true);
  });

  it('are edited by their points', () => {
    const row = newLamps(0, 0, 100, 0, 5);
    expect(handlesOf(row).map((h) => h.id)).toEqual([0, 1, 'all']);
    expect((moveGlow(row, 1, 0, 10) as LampsGlow).points).toEqual([[0, 0], [100, 10]]);
    expect((moveGlow(row, 'all', 5, 5) as LampsGlow).points).toEqual([[5, 5], [105, 5]]);
    expect(addPoint(row, 0).glow.points).toEqual([[0, 0], [50, 0], [100, 0]]);
    expect(addPoint(row, 1).glow.points).toEqual([[0, 0], [100, 0], [200, 0]]);
    const three = addPoint(row, 0, [40, 30]).glow;
    expect(nearestPart(three, 70, 14).after).toBe(1);
    expect(nearestPart({ ...three, curve: 'smooth' }, 20, 17).after).toBe(0);
    expect(removePoint(three, 1).points).toEqual(row.points);
  });

  it('can be laid along the inrun at a height over it', () => {
    const geo = readHill(hill.frame);
    const line = { start: geo.start, edge: geo.edge, inrun: geo.inrun, mPerPx: geo.mPerPx };
    expect(inrunReach(line)).toBeGreaterThan(50);
    const points = inrunPoints(line, 0, 60, 2)!;
    expect(points.length).toBeGreaterThan(3);
    expect(points.at(-1)![0]).toBeCloseTo(geo.edge, -1);
    // the far end is 60 m from the edge, measured on the inrun under it (2 m lower)
    expect(Math.abs(Math.hypot(points[0]![0] - geo.edge, points[0]![1] - geo.inrun(geo.edge)) * geo.mPerPx - 60)).toBeLessThan(1.5);
    // the curve through the points stays at that height over the whole stretch
    const target = yOf(Array.from({ length: 400 }, (_, i) => [geo.start + (i / 399) * (geo.edge - geo.start), geo.inrun(geo.start + (i / 399) * (geo.edge - geo.start))] as const));
    for (const [x, y] of rowLine(points, 'smooth').slice(10, -10)) {
      const slope = (target(x + 2) - target(x - 2)) / 4;
      expect(((target(x) - y) / Math.hypot(1, slope)) * geo.mPerPx).toBeCloseTo(2, 0);
    }
    expect(inrunPoints(line, 20, 20, 2)).toBeNull();
  });
});

describe('floodlights', () => {
  const matrix: MatrixGlow = { ...newMatrix(100, 100), rows: 3, cols: 4, gapX: 6, gapY: 4, radius: 0 };

  it('have rows × columns lamps around their centre, turned together', () => {
    const places = matrixPlaces(matrix);
    expect(places).toHaveLength(12);
    expect([places[0]!.x, places[0]!.y, places[11]!.x, places[11]!.y]).toEqual([91, 96, 109, 104]);
    const turned = matrixPlaces({ ...matrix, angle: 90 });
    expect(turned[0]!.x).toBeCloseTo(104);
    expect(turned[0]!.y).toBeCloseTo(91);
    expect(glowShapes([matrix])).toHaveLength(24);
  });

  it('take their beam along and keep it when only the target moves', () => {
    const m = { ...matrix, beam: newMatrixBeam(matrix) };
    const moved = moveGlow(m, 'all', 10, 0) as MatrixGlow;
    expect([moved.x, moved.beam!.tx]).toEqual([110, m.beam.tx + 10]);
    const aimed = moveGlow(m, 'target', 0, 7) as MatrixGlow;
    expect([aimed.y, aimed.beam!.ty]).toEqual([100, m.beam.ty + 7]);
    expect(withLength({ tx: 0, ty: 10 }, 0, 0, 30)).toEqual({ tx: 0, ty: 30 });
  });

  it('show their housing in every style, as a normal layer under the lights, recoloured with the style', () => {
    const recipe = normalizeVector({ ...base, glows: [{ ...matrix, angle: 15, housing: { file: 'k120-housing-a.svg', w: 30, h: 20, dx: 0, dy: 0 } }] });
    const day = lit(recipe, 'day');
    expect(day.layers.filter((l) => l.id === 'glow-back')).toEqual([expect.objectContaining({ housing: true })]);
    expect(day.layers.find((l) => l.id === 'glow-back')!.blend).toBeUndefined();
    const night = lit(recipe, 'night').layers.filter((l) => l.id === 'glow-back');
    expect(night.map((l) => [!!l.housing, l.blend])).toEqual([[true, undefined], [false, 'screen']]);
    expect(night[0]!.z).toBeLessThan(night[1]!.z);
    expect(night[0]!.shapes[0]).toEqual(expect.objectContaining({ image: 'k120-housing-a.svg', turn: expect.objectContaining({ angle: 15 }) }));
    expect(sceneFiles(day)).toContain('k120-housing-a.svg');
    expect(layerFiles(recipe, 'glow-back')).toContain('k120-housing-a.svg');
    expect(recolourFile(recipe, lighting('night'), 'k120-housing-a.svg', '<path fill="#C0C0C0"/>')).not.toContain('#C0C0C0');
    expect(recolourFile(recipe, lighting('day'), 'k120-housing-a.svg', '<path fill="#C0C0C0"/>')).toContain('#C0C0C0');
    expect(scenesToSvg(night, { w: 100, h: 100, file: () => '<svg viewBox="0 0 3 2"/>' })).not.toContain('id="vec-glow-back">\n<g id="vec-glow-back"');
  });
});

describe('light layers', () => {
  it('shine only in their styles, behind or in front of the hill', () => {
    const recipe = { ...base, glows: lights };
    expect(lit(recipe, 'day').layers.some((l) => l.id.startsWith('glow'))).toBe(false);
    const night = lit(recipe, 'night').layers.map((l) => l.id);
    expect(night.indexOf('glow-back')).toBeLessThan(night.indexOf('hill'));
    expect(night.indexOf('glow-front')).toBeGreaterThan(night.indexOf('front'));
    expect(lit(recipe, 'night').layers.filter((l) => l.id.startsWith('glow')).every((l) => l.z < 0 && l.blend === 'screen' && l.shapes.every((s) => s.blend === 'screen'))).toBe(true);
    // the picture without lights is not touched
    expect(sceneHash(lit(base, 'day'))).toBe(sceneHash(buildScene(base, hill.frame)));
  });

  it('can be added anywhere, with a parallax of their own and a size to match', () => {
    const recipe = normalizeVector(base);
    const id = addLightLayer(recipe, 'Światła daleko', 'mtn-far');
    recipe.parallax = { [id]: { x: 0.12, y: 0.08 } };
    recipe.glows = [{ ...newBeam(200, 100, 100, 200), layer: id }];
    const stored = normalizeVector(JSON.parse(JSON.stringify(recipe)));
    expect(stored.glows![0]!.layer).toBe(id);
    expect(layerList(stored).find((l) => l.id === id)).toEqual(expect.objectContaining({ light: true, custom: true, parallax: 0.12 }));
    const scene = lit(stored, 'night');
    const ids = scene.layers.map((l) => l.id);
    expect(ids.indexOf(id)).toBe(ids.indexOf('mtn-far') + 1);
    const far = scene.layers.find((l) => l.id === id)!;
    const mountains = scene.layers.find((l) => l.id === 'mtn-far')!;
    expect([far.w, far.h, far.blend]).toEqual([mountains.w, mountains.h, 'screen']);
    expect(lit(stored, 'day').layers.some((l) => l.id === id)).toBe(false);
    // switched off, and removed with its lights
    expect(lit({ ...stored, layers: { [id]: false } }, 'night').layers.some((l) => l.id === id)).toBe(false);
    removeCustomLayer(stored, id);
    expect([stored.glows, stored.extra, stored.parallax?.[id]]).toEqual([undefined, undefined, undefined]);
  });

  it('are baked on their own, neighbours with the same movement together', () => {
    const recipe = normalizeVector({ ...base, glows: lights });
    const scene = lit(recipe, 'night');
    const groups = groupLayers(scene);
    expect(groups.filter((g) => g.blend === 'screen').map((g) => g.id)).toEqual(['glow-back', 'glow-front']);
    expect(groups.every((g) => g.id.split('+').every((id) => (g.blend === 'screen') === id.startsWith('glow')))).toBe(true);
    // two light layers next to each other share a bitmap
    const more = normalizeVector(recipe);
    const id = addLightLayer(more, 'druga', 'glow-front');
    more.glows = [...lights, { ...newLamps(10, 10, 20, 20, 2), layer: id }];
    expect(groupLayers(lit(more, 'night')).find((g) => g.blend === 'screen' && g.id.includes('+'))!.id).toBe(`glow-front+${id}`);
    moveLayer(more, id, layerIds(more).indexOf('sky') + 1);
    expect(groupLayers(lit(more, 'night')).filter((g) => g.blend === 'screen')).toHaveLength(3);
    // without lights nothing is cut apart
    expect(groupLayers(lit(recipe, 'day')).map((g) => g.id)).toEqual(groupLayers(lit(base, 'day')).map((g) => g.id));
  });

  it('keep their colour in every style and stay out of the palette', () => {
    const recipe = { ...base, glows: lights };
    const scene = lit(recipe, 'night');
    expect(scene.layers.find((l) => l.id === 'glow-front')!.shapes).toEqual(glowShapes([lights[1]!]));
    expect(sceneColours(scene).has('glow-front')).toBe(false);
    expect(recolourSvg('<path fill="#FFF1C4"/>', 'glow-back', lighting('night'))).toBe('<path fill="#FFF1C4"/>');
    expect(scenesToSvg(scene.layers.filter((l) => l.id === 'glow-front'), { w: 100, h: 100 })).toContain('mix-blend-mode:screen');
  });

  it("show the user's own light file only in the weathers chosen for it, in own layers too", () => {
    const recipe = normalizeVector({ ...base, mode: 'manual', files: { 'glow-back': 'beams.svg' } });
    const has = (style: 'day' | 'night', r = recipe) => lit(r, style).layers.find((l) => l.id === 'glow-back')?.shapes[0];
    expect(has('day')).toBeUndefined();
    expect(has('night')).toEqual(expect.objectContaining({ image: 'beams.svg', blend: 'screen' }));
    expect(has('day', { ...recipe, glowStyles: { 'glow-back': ['day'] } })).toBeDefined();
    const own = normalizeVector(base);
    const id = addLightLayer(own, 'moje');
    own.files = { ...own.files, [id]: 'mine.svg' };
    own.glowStyles = { [id]: ['fog'] };
    expect(lit(own, 'night').layers.some((l) => l.id === id)).toBe(false);
    expect(lit(own, 'fog').layers.find((l) => l.id === id)).toEqual(expect.objectContaining({ blend: 'screen' }));
    expect(recolourFile(own, lighting('night'), 'mine.svg', '<path fill="#FFF1C4"/>')).toBe('<path fill="#FFF1C4"/>');
  });
});

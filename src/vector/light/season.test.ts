import { describe, expect, it } from 'vitest';
import { loadTestHill } from '../hill2/testHills';
import { defaultVector, normalizeVector } from '../recipe';
import { buildScene, sceneHash } from '../scene';
import { lightScene, sceneFiles, styledScene } from './apply';
import { parseColour } from './colour';
import { summerAuto, summerScene, SUMMER_TRACK } from './season';
import { emptyLightFile, LIGHT_STYLES, makeLighting, seasonOf, styleId, weatherOf } from './styles';
import { lightingOf } from './load';

const hill = loadTestHill('k120');
const recipe = normalizeVector(defaultVector(7));
const scene = buildScene(recipe, hill.frame);
const light = (id: Parameters<typeof makeLighting>[0]) => makeLighting(id, emptyLightFile(), undefined);
const green = (hex: string): boolean => {
  const c = parseColour(hex)!;
  return c.g > c.r && c.g > c.b;
};

describe('styles in two directions', () => {
  it('twelve styles: six weathers in two seasons, winter keeps the old names', () => {
    expect(LIGHT_STYLES).toHaveLength(12);
    expect(LIGHT_STYLES.slice(0, 4).map((s) => s.id)).toEqual(['morning', 'day', 'dusk', 'night']);
    for (const s of LIGHT_STYLES) expect(styleId(seasonOf(s.id), weatherOf(s.id))).toBe(s.id);
  });

  it('summer turns the snow of the generator green, the track grey, and leaves the sky', () => {
    const summer = light('summer-day');
    expect(green(summer.resolve('hill', '#FFFFFF', 'gen').hex)).toBe(true);
    expect(green(summer.resolve('forest', '#F6FAFF', 'gen').hex)).toBe(true);
    expect(summer.resolve('sky', '#1A69D2', 'gen').hex).toBe('#1A69D2');
    expect(summer.resolve('clouds', '#FFFFFF', 'gen').hex).toBe('#FFFFFF');
    const hillLayer = lightScene(scene, summer).layers.find((l) => l.id === 'hill')!;
    expect(hillLayer.shapes.filter((s) => s.role === 'inrun-track').map((s) => s.fill)).toEqual([SUMMER_TRACK.lit]);
    expect(green(hillLayer.shapes.find((s) => s.role === 'snow-surface')!.fill as string)).toBe(true);
    // the white lettering of the boards stays white
    expect(hillLayer.shapes.filter((s) => s.text).every((s) => !green(s.text!.color))).toBe(true);
  });

  it('only changes colours, and the winter drawing is left as it was', () => {
    const before = sceneHash(scene);
    const summer = lightScene(scene, light('summer-night'));
    expect(sceneHash(scene)).toBe(before);
    expect(summer.layers.map((l) => l.shapes.map((s) => s.d))).toEqual(scene.layers.map((l) => l.shapes.map((s) => s.d)));
    expect(summerScene(scene).layers.map((l) => l.shapes.length)).toEqual(scene.layers.map((l) => l.shapes.length));
  });

  it('what summer does not change looks as in winter; what it changes goes through the weather from the summer colour', () => {
    expect(light('summer-night').resolve('sky', '#1A69D2', 'gen')).toEqual(light('night').resolve('sky', '#1A69D2', 'gen'));
    expect(light('summer-dusk').resolve('hill', '#FFFFFF', 'gen').hex).not.toBe(light('dusk').resolve('hill', '#FFFFFF', 'gen').hex);
    const file = emptyLightFile();
    file.colours = { hill: { '#FFFFFF': { 'summer-day': '#123456', 'summer-night': '#654321' } } };
    expect(makeLighting('summer-day', file, undefined).resolve('hill', '#FFFFFF', 'gen').hex).toBe('#123456');
    expect(makeLighting('summer-night', file, undefined).resolve('hill', '#FFFFFF', 'gen').hex).toBe('#654321');
    expect(makeLighting('day', file, undefined).resolve('hill', '#FFFFFF', 'gen').hex).toBe('#FFFFFF');
  });

  it('turns the whites of a hand-drawn landscape green, not elsewhere and not in a layer with its own summer file', () => {
    expect(green(summerAuto('forest', '#EEF4FD'))).toBe(true);
    expect(summerAuto('forest', '#E8C070')).toBe('#E8C070'); // warm
    expect(summerAuto('forest', '#24577F')).toBe('#24577F'); // dark
    expect(summerAuto('stadium', '#FFFFFF')).toBe('#FFFFFF');
    expect(summerAuto('mtn-far', '#FFFFFF')).toBe('#FFFFFF'); // the snow near the tops
    expect(green(summerAuto('mtn-far', '#C3D7F2'))).toBe(true);
    expect(green(light('summer-day').resolve('forest', '#EEF4FD', 'file').hex)).toBe(true);
    expect(makeLighting('summer-day', emptyLightFile(), undefined, ['forest']).resolve('forest', '#EEF4FD', 'file').hex).toBe('#EEF4FD');
  });

  it('takes the summer file of a manual layer only in summer', () => {
    const manual = normalizeVector({ ...recipe, mode: 'manual', files: { forest: 'a.svg' }, summerFiles: { forest: 'a-summer.svg' } });
    const drawn = buildScene(manual, hill.frame);
    expect(sceneFiles(styledScene(drawn, manual, lightingOf(manual, emptyLightFile(), 'night')))).toEqual(['a.svg']);
    expect(sceneFiles(styledScene(drawn, manual, lightingOf(manual, emptyLightFile(), 'summer-night')))).toEqual(['a-summer.svg']);
  });

  it('thick weather makes the bands of fog thicker and takes the far planes into the haze, not the hill', () => {
    const alpha = (s: typeof scene): number => Math.max(...(s.layers.find((l) => l.id === 'fog-far')!.shapes[0]!.fill as unknown as { stops: [number, string][] }).stops.map((x) => parseColour(x[1])!.a));
    expect(alpha(lightScene(scene, light('fog')))).toBeGreaterThan(alpha(scene));
    const spread = (hex: string): number => {
      const c = parseColour(hex)!;
      const a = parseColour('#CED6DF')!;
      return Math.hypot(c.r - a.r, c.g - a.g, c.b - a.b);
    };
    expect(spread(light('fog').resolve('mtn-far', '#3E6AB5', 'gen').hex)).toBeLessThan(spread(light('fog').resolve('hill', '#3E6AB5', 'gen').hex));
  });
});

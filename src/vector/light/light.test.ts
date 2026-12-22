import { describe, expect, it } from 'vitest';
import { loadTestHill } from '../hill2/testHills';
import { normalizeVector } from '../recipe';
import { buildScene, sceneHash } from '../scene';
import { lightScene, recolourSvg, sceneColours, svgColours } from './apply';
import { parseColour, toHex } from './colour';
import { lightingOf } from './load';
import { applyRule, DEFAULT_RULES, depthOf, emptyLightFile, makeLighting, normalizeHillLight, normalizeLightFile } from './styles';

const hill = loadTestHill('k120');
const recipe = normalizeVector(hill.cfg.vector);
const scene = buildScene(recipe, hill.frame);
const lum = (hex: string): number => {
  const c = parseColour(hex)!;
  return 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
};

describe('colour strings', () => {
  it('reads the forms of the generator and of SVG exports', () => {
    expect(toHex('#abc')).toBe('#AABBCC');
    expect(toHex('rgb(8, 90, 110)')).toBe('#085A6E');
    expect(toHex('white')).toBe('#FFFFFF');
    expect(parseColour('rgba(214,230,251,0)')!.a).toBe(0);
    for (const bad of ['none', 'url(#g0)', 'currentColor', '#12', 'evenodd']) expect(parseColour(bad)).toBeNull();
  });
});

describe('lighting rules', () => {
  it('the day is the drawing as it is', () => {
    const day = lightingOf(recipe, emptyLightFile());
    expect(day.identity('gen')).toBe(true);
    expect(lightScene(scene, day)).toBe(scene);
    expect(recolourSvg('<path fill="#123456"/>', 'forest', day)).toBe('<path fill="#123456"/>');
  });

  it('night darkens snow, and a far plane takes more of the air than the world', () => {
    expect(lum(applyRule('#FFFFFF', DEFAULT_RULES.night, 0))).toBeLessThan(150);
    expect(depthOf('hill')).toBe(0);
    expect(depthOf('sky')).toBe(1);
    expect(applyRule('#808080', DEFAULT_RULES.dusk, depthOf('mtn-far'))).not.toBe(applyRule('#808080', DEFAULT_RULES.dusk, 0));
  });

  it('a value set by hand wins: layer over every layer over built-in over the rule', () => {
    const zenith = '#1A69D2';
    const file = emptyLightFile();
    expect(makeLighting('night', file, undefined).resolve('sky', zenith, 'gen')).toEqual({ hex: '#050B22', from: 'default' });
    file.colours = { '*': { [zenith]: { night: '#111111' } } };
    expect(makeLighting('night', file, undefined).resolve('sky', zenith, 'gen')).toEqual({ hex: '#111111', from: 'user' });
    file.colours.sky = { [zenith]: { night: '#222222' } };
    expect(makeLighting('night', file, undefined).resolve('sky', zenith, 'gen').hex).toBe('#222222');
    expect(makeLighting('night', file, undefined).resolve('hill', zenith, 'gen').hex).toBe('#111111');
  });

  it('a corrected day colour is the base of the other styles', () => {
    const file = emptyLightFile();
    file.colours = { '*': { '#333D65': { day: '#FF0000' } } };
    expect(makeLighting('day', file, undefined).identity('gen')).toBe(false);
    expect(makeLighting('day', file, undefined).resolve('hill', '#333D65', 'gen').hex).toBe('#FF0000');
    expect(makeLighting('dusk', file, undefined).resolve('hill', '#333D65', 'gen').hex).toBe(applyRule('#FF0000', DEFAULT_RULES.dusk, 0));
  });

  it('a source of light keeps its day colour', () => {
    const night = makeLighting('night', emptyLightFile(), { colours: { stadium: { '#FC9408': { glow: true } } } });
    expect(night.resolve('stadium', '#FC9408', 'file')).toEqual({ hex: '#FC9408', from: 'glow' });
    expect(night.resolve('hill', '#FFF6CC', 'gen')).toEqual({ hex: '#FFF6CC', from: 'glow' }); // the generator's lamps
    // the exceptions of one layer do not touch another one
    expect(night.resolve('forest', '#FC9408', 'file').from).toBe('rule');
  });

  it('stored data is cleaned', () => {
    expect(normalizeHillLight({ style: 'day', colours: { nope: { '#000000': { night: '#111111' } }, sky: { red: { night: 'url(x)' } } } })).toBeUndefined();
    expect(normalizeHillLight({ style: 'night', colours: { sky: { 'rgb(0,0,0)': { dusk: '#abc', glow: true } } } })).toEqual({ style: 'night', colours: { sky: { '#000000': { dusk: '#AABBCC', glow: true } } } });
    expect(normalizeLightFile({ rules: { night: { saturation: 9, light: 'x' } } }).rules).toEqual({ night: { saturation: 2 } });
    expect(normalizeVector({ ...recipe, light: { style: 'dusk' } }).light).toEqual({ style: 'dusk' });
  });
});

describe('lighting of the scene and of SVG files', () => {
  it('changes colours only: the same shapes, and the day scene is left untouched', () => {
    const before = sceneHash(scene);
    const night = lightScene(scene, lightingOf(recipe, emptyLightFile(), 'night'));
    expect(sceneHash(scene)).toBe(before);
    expect(night.layers.map((l) => l.shapes.map((s) => s.d))).toEqual(scene.layers.map((l) => l.shapes.map((s) => s.d)));
    expect(night.backdrop).toBe('#050B22');
    expect([...sceneColours(night).get('hill')!.keys()]).not.toEqual([...sceneColours(scene).get('hill')!.keys()]);
  });

  it('keeps alpha', () => {
    const fog = lightScene(scene, lightingOf(recipe, emptyLightFile(), 'dusk')).layers.find((l) => l.id === 'fog-far')!;
    const paint = fog.shapes[0]!.fill as { stops: readonly (readonly [number, string])[] };
    expect(paint.stops[0]![1]).toMatch(/^rgba\(.*,0\)$/);
  });

  const svg = '<svg><style>.a{fill:#fff}</style><linearGradient id="face"><stop stop-color="#ff0000"/></linearGradient>'
    + '<path style="fill:rgb(8,90,110);fill-rule:evenodd;stroke:white;fill-opacity:0.5" fill="url(#face)" stroke="none"/><use href="#add"/></svg>';

  it('finds the colours of a file and nothing that only looks like one', () => {
    expect([...svgColours(svg).keys()].sort()).toEqual(['#085A6E', '#FF0000', '#FFFFFF']);
  });

  it('replaces them and leaves the rest of the file alone', () => {
    const night = makeLighting('night', emptyLightFile(), { colours: { forest: { '#FF0000': { night: '#00FF00' } } } });
    const out = recolourSvg(svg, 'forest', night);
    expect(out).toContain('stop-color="#00FF00"');
    expect(out).toContain('url(#face)');
    expect(out).toContain('href="#add"');
    expect(out).toContain('fill-rule:evenodd');
    expect(out).toContain('stroke="none"');
    expect(out).not.toContain('rgb(8,90,110)');
    expect(out).not.toContain('stroke:white');
  });
});

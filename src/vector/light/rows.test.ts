import { describe, expect, it } from 'vitest';
import type { ColourCount } from './apply';
import { colourRows, differs, paletteSheet, removeEntry, setEntry } from './rows';
import { emptyLightFile, makeLighting, type ColourTable, type LightStyleId } from './styles';
import type { VecLayerId } from '../types';

const counts = new Map<VecLayerId, ColourCount>([
  ['hill', new Map([['#FFFFFF', 9], ['#333D65', 2]])],
  ['sky', new Map([['#1A69D2', 1], ['#FFFFFF', 1]])],
]);

describe('palette rows', () => {
  it('merges the generator colours over the layers, the main layer first', () => {
    const rows = colourRows(counts, true);
    expect(rows.map((r) => r.hex)).toEqual(['#1A69D2', '#FFFFFF', '#333D65']);
    expect(rows[1]).toEqual({ hex: '#FFFFFF', key: '*', layers: ['hill', 'sky'], uses: 10 });
  });

  it('keeps layers apart for the files and for one layer', () => {
    expect(colourRows(counts, false)).toHaveLength(4);
    expect(colourRows(counts, true, 'sky').map((r) => r.key)).toEqual(['sky', 'sky']);
  });

  it('says when the layers of a merged row have different values', () => {
    const file = emptyLightFile();
    const light = (s: LightStyleId) => makeLighting(s, file, undefined);
    const white = colourRows(counts, true)[1]!;
    expect(differs(white, light, 'gen')).toBe(false);
    file.colours = { sky: { '#FFFFFF': { dusk: '#FF0000' } } };
    expect(differs(white, light, 'gen')).toBe(true);
  });

  it('stores and removes entries without leaving empty ones', () => {
    const t: ColourTable = {};
    setEntry(t, '*', '#FFFFFF', 'night', '#000011');
    setEntry(t, '*', '#FFFFFF', 'glow', true);
    setEntry(t, '*', '#FFFFFF', 'glow', undefined);
    expect(t).toEqual({ '*': { '#FFFFFF': { night: '#000011' } } });
    removeEntry(t, '*', '#FFFFFF');
    expect(t).toEqual({});
  });

  it('draws a sheet with a swatch per colour and style', () => {
    const rows = colourRows(counts, true);
    const svg = paletteSheet(rows, (s) => makeLighting(s, emptyLightFile(), undefined), 'gen', 'a <title>');
    expect((svg.match(/<rect id=/g) ?? []).length).toBe(rows.length * 6);
    const summer = paletteSheet(rows, (s) => makeLighting(s, emptyLightFile(), undefined), 'gen', 't', 'summer');
    expect(summer).toContain('-summer-night"');
    expect(svg).toContain('a &lt;title>');
    expect(svg).toContain('#050B22');
  });
});

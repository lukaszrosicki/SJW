import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { importPackProfile } from '../src/sim/hill/profilePack';
import { DEFAULTS, polyY, snowLine, thickness } from './lib/snowLine.mjs';

describe('snow line tool', () => {
  it('thickness: start at the edge, max from endK·K on, smooth in between', () => {
    expect(thickness(0, 120, DEFAULTS)).toBe(12);
    expect(thickness(78, 120, DEFAULTS)).toBeCloseTo(48, 9);
    expect(thickness(200, 120, DEFAULTS)).toBe(48);
    const mid = thickness(39, 120, DEFAULTS);
    expect(mid).toBeCloseTo(30, 9); // smoothstep(0.5) = 0.5
  });
  it('the line lies below the profile by exactly the thickness', () => {
    const ground = [[0, 0], [100, 0], [101, 8], [600, 300]];
    const pk = 0.89;
    const pts = snowLine(ground, 100, 600, 120, pk, DEFAULTS, 0);
    for (const [x, y] of pts.filter((_, i) => i % 40 === 0)) expect(y).toBeCloseTo(polyY(ground, x) + thickness((x - 100) * (pk / 4), 120, DEFAULTS), 6);
    expect(pts[0][0]).toBe(101);
  });
  it('the game ignores the green line: the profile imports the same with it', () => {
    const svg = readFileSync('src/testdata/profiles/kuopio.svg', 'utf8');
    const base = { kr: 120, hs: 144, pk: 0.89, plsave: 0.3217, vxfinal: 148 };
    const withSnow = svg.replace('</svg>', '<path id="snow" d="M353 180 L1424 521" stroke="#00FF00" fill="none"/></svg>');
    const a = importPackProfile(svg, base, { id: 'x', name: 'x' }).def;
    const b = importPackProfile(withSnow, base, { id: 'x', name: 'x' }).def;
    expect(b.profile).toEqual(a.profile);
  });
});

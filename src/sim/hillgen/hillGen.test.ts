import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { generateProfile, INRUN_DEG, paramsOf, type HillSpec } from './hillGen';

const list = JSON.parse(readFileSync('content/hills/world-cup.json', 'utf8')) as { hills: HillSpec[] };
const base: HillSpec = { id: 'x', name: 'X', k: 120, hs: 134, style: 'alpine', seed: 7 };

describe('hill generator (step 3)', () => {
  it('is deterministic from the spec', () => {
    expect(paramsOf(base)).toEqual(paramsOf({ ...base }));
    expect(generateProfile(base).res.landing).toEqual(generateProfile(base).res.landing);
  });

  it('the seed moves the profile a little, not the marks', () => {
    const a = generateProfile(base);
    const b = generateProfile({ ...base, seed: 8 });
    expect(a.params.tailLen).not.toBe(b.params.tailLen);
    expect(Math.abs((a.params.tailLen as number) / (b.params.tailLen as number) - 1)).toBeLessThan(0.11);
    expect(b.res.r.k).toBe(120);
    expect(b.res.r.hs).toBe(134);
  });

  it('the words of the character change what they say', () => {
    const p = (character: HillSpec['character']) => paramsOf({ ...base, character });
    expect(p({ inrun: 'long' }).inrunLen!).toBeGreaterThan(p({ inrun: 'short' }).inrunLen!);
    expect(p({ flight: 'high' }).slopeDeg!).toBeGreaterThan(p({ flight: 'low' }).slopeDeg!);
    expect(p({ landing: ['long'] }).tailLen!).toBeGreaterThan(p({}).tailLen!);
    expect(p({ outrun: 'bowl' }).outrunDeg).toBeLessThan(0);
    expect(p({ tower: 'tall' }).top).toBe('extend');
  });

  it('every hill of the World Cup list passes the FIS check, with the inrun angle in the norm', () => {
    expect(list.hills).toHaveLength(21);
    for (const spec of list.hills) {
      const g = generateProfile(spec);
      expect(g.fis.ok, `${spec.id}: ${g.notes.map((n) => n.text).join('; ')}`).toBe(true);
      expect(g.fis.inrunDeg).toBeGreaterThanOrEqual(INRUN_DEG[0] - 0.05);
      expect(g.fis.inrunDeg).toBeLessThanOrEqual(INRUN_DEG[1] + 0.05);
      expect(g.res.pts.K).not.toBeNull();
      expect(g.res.pts.HS).not.toBeNull();
    }
  });
});

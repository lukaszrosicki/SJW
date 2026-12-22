import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it } from 'vitest';
import { SAMPLE_PACK, athletesFromPack, parseAthletePack } from './athletePack';
import { generateAthletes, setActiveAthletePack } from './names';

afterEach(() => setActiveAthletePack(null));

describe('athlete pack', () => {
  it('rejects junk and skips bad entries', () => {
    expect('error' in parseAthletePack(null)).toBe(true);
    expect('error' in parseAthletePack({ format: 'x', version: 1, athletes: [] })).toBe(true);
    const r = parseAthletePack({ format: 'sjw-athletes', version: 1, athletes: [{ name: 'A B', country: 'pol' }, { name: '', country: 'POL' }, { name: 'A B', country: 'NOR' }, { name: 'C', country: 'XX' }] });
    expect('pack' in r && r.pack.athletes).toEqual([{ name: 'A B', country: 'POL' }]);
    expect('skipped' in r && r.skipped).toBe(3);
  });
  it('is deterministic, fills a small pack from the generator and has no duplicates', () => {
    const a = athletesFromPack(SAMPLE_PACK, 20, 7, (n) => generateAthletes(n, 7));
    expect(a).toHaveLength(20);
    expect(athletesFromPack(SAMPLE_PACK, 20, 7, (n) => generateAthletes(n, 7))).toEqual(a);
    expect(new Set(a.map((x) => x.name)).size).toBe(20);
  });
  it('a small pack fills a whole field', () => {
    setActiveAthletePack(SAMPLE_PACK);
    expect(new Set(generateAthletes(74, 5).map((a) => a.name)).size).toBe(74);
  });
  it('the pack on the site is whole, and its best stay near the top of the World Cup only', () => {
    const r = parseAthletePack(JSON.parse(readFileSync('site/public/dodatki/skoczkowie-2026-27.json', 'utf8')));
    if ('error' in r) throw new Error(r.error);
    expect(r.skipped).toBe(0);
    expect(r.pack.athletes.length).toBeGreaterThanOrEqual(74);
    setActiveAthletePack(r.pack);
    const best = r.pack.athletes[0]!.name;
    const at = (level: 'wc' | 'coc' | 'jun') => generateAthletes(74, 11, level).findIndex((a) => a.name === best);
    expect(at('wc')).toBeGreaterThanOrEqual(0);
    expect(at('wc')).toBeLessThan(15);
    expect([at('coc'), at('jun')]).toEqual([-1, -1]);
    expect(generateAthletes(74, 11, 'coc')).toHaveLength(74);
  });
  it('the active pack feeds generateAthletes; none = old fictional names', () => {
    const before = generateAthletes(10, 3);
    setActiveAthletePack(SAMPLE_PACK);
    expect(generateAthletes(3, 3).every((x) => SAMPLE_PACK.athletes.some((p) => p.name === x.name))).toBe(true);
    setActiveAthletePack(null);
    expect(generateAthletes(10, 3)).toEqual(before);
  });
});

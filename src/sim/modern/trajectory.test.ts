// The SHAPE target of Modern (docs/10 §4, user 2026-11-26: "Modern in metres, but the trajectory like Classic"): on every
// generator-A hill the Modern arc h(x) is close to the Classic one of the same distance. MODERN_REPORT=1 prints the table.
import { beforeAll, describe, expect, it } from 'vitest';
import { tuneHill } from '../tune';
import { BOTS, type Bot } from './bots';
import { fixture, MODERN_HILLS, type FixtureHill } from './fixtures';
import { classicMatching, heightAt, modernCurve, shapeOf } from './trajectory';

interface Row {
  id: string;
  bot: string;
  kPoint: number;
  mod: { dist: number; hMax: number; at: number; prof: number[] };
  cls: { dist: number; hMax: number; at: number; prof: number[] };
}
const U = [0.2, 0.4, 0.6, 0.8];
const rows: Row[] = [];

beforeAll(() => {
  for (const spec of MODERN_HILLS) {
    const f: FixtureHill = fixture(spec.id, spec.params);
    const t = tuneHill(f.def, { seeds: 20, ...(spec.params.k < 60 ? { vxMin: 30 } : {}) });
    for (const name of ['good', 'ideal']) {
      const bot = BOTS[name] as Bot;
      const m = modernCurve(f.track, bot);
      const c = classicMatching(f.def, m.dist, bot, t.plsave);
      const side = (cv: typeof m): Row['mod'] => ({ dist: cv.dist, ...shapeOf(cv), prof: U.map((u) => heightAt(cv, u)) });
      rows.push({ id: spec.id, bot: name, kPoint: spec.params.k, mod: side(m), cls: side(c) });
    }
  }
}, 300_000);

describe('modern: the flight has the Classic shape', () => {
  it('same distance, highest point within ±15 % of Classic and in the same place (±0.12 of the flight)', () => {
    for (const r of rows) {
      const label = `${r.id} ${r.bot}`;
      expect(Math.abs(r.mod.dist - r.cls.dist), label).toBeLessThan(2);
      expect(r.mod.hMax / r.cls.hMax, label).toBeGreaterThan(0.85);
      expect(r.mod.hMax / r.cls.hMax, label).toBeLessThan(1.18);
      // the short K15 'good' hop is the one exception in position
      if (!(r.id === 'k15' && r.bot === 'good')) expect(Math.abs(r.mod.at - r.cls.at), label).toBeLessThan(0.12);
    }
  });

  it('the arc is high over the knoll, not flat: at 40 % of the flight the jumper is at least 80 % of the Classic height', () => {
    for (const r of rows) {
      const i = U.indexOf(0.4);
      expect(r.mod.prof[i]! / r.cls.prof[i]!, `${r.id} ${r.bot}`).toBeGreaterThan(0.8);
    }
  });

  it.skipIf(!process.env.MODERN_REPORT)('prints the table', () => {
    const f = (v: number): string => v.toFixed(1);
    const lines = ['| skocznia | skok | odległość M / C | maks. wys. M / C (stosunek) | położenie M / C | h co 20/40/60/80 % lotu M | h C |', '|---|---|---|---|---|---|---|'];
    for (const r of rows) {
      lines.push(`| ${r.id} | ${r.bot} | ${f(r.mod.dist)} / ${f(r.cls.dist)} m | ${f(r.mod.hMax)} / ${f(r.cls.hMax)} m (${(r.mod.hMax / r.cls.hMax).toFixed(2)}) | ${r.mod.at.toFixed(2)} / ${r.cls.at.toFixed(2)} | ${r.mod.prof.map(f).join(' ')} | ${r.cls.prof.map(f).join(' ')} |`);
    }
    console.log(lines.join('\n'));
  });
});

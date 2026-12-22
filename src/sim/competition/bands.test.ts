// The CPU field on hills of every kind (docs/17 §6): the top ten around K, the end of the list not far behind, few falls, also
// where HS is close to K. The hills come from the pack and from the generator, the way the game builds them.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { buildPackHill, parsePackConfig } from '../../game/pack';
import { modernTrack, type TrainingHill } from '../../game/session';
import { Rng } from '../core';
import { classicGeom } from '../hillgen/classicProfile';
import { generateProfile, type HillSpec } from '../hillgen/hillGen';
import { geomSvg } from '../hillgen/profileGeom';
import { createModernState, stepModernState } from '../modern';
import { cpuInput, createCpuBrain } from './cpu';
import type { Level } from './difficulty';
import { hillTuning } from './jury';

const read = (path: string): string => readFileSync(new URL(`../../../${path}`, import.meta.url), 'utf8');
const json = (id: string) => JSON.parse(read(`public/hills/pack/${id}.json`));

function packHill(id: string): TrainingHill {
  const c = parsePackConfig(json(id));
  return buildPackHill(c, read(c.profile)).hill;
}

function generatedHill(k: number, hs: number, seed: number, character: HillSpec['character']): TrainingHill {
  const id = `gen-${k}-${hs}`;
  const g = generateProfile({ id, name: id, k, hs, style: 'tatra', seed, character });
  const mPerUnit = g.res.r.mPerUnit;
  const base = json('kuopio');
  const c = parsePackConfig({ ...base, id, name: id, base: { ...base.base, kr: k, hs, p: Math.round((k * 2) / 3), pk: Math.round(mPerUnit * 40000) / 10000 }, recipe: { kind: 'classic-profile' }, modernSpeedKmh: g.speedKmh });
  return buildPackHill(c, geomSvg(classicGeom(g.res), { mPerUnit, generator: 'classic-profile' }).svg).hill;
}

interface Band {
  /** × K */
  mean: number;
  /** × HS */
  max: number;
  /** expected share of falls: the mean of the risks the falls are drawn from (steadier than counting the drawn ones) */
  falls: number;
}

/** jumps of the positions first…first+9 in the wind of a competition day */
function band(h: TrainingHill, first: number, level: Level = 'wc', jumps = 200): Band {
  const track = modernTrack(h);
  const { gate } = hillTuning(h.profile, track);
  const rng = new Rng(7);
  let sum = 0;
  let max = 0;
  let falls = 0;
  for (let i = 0; i < jumps; i++) {
    const seed = rng.rand(1e9);
    const brain = createCpuBrain(first + (i % 10), { level, strength: 100 }, seed);
    let j = createModernState(h.profile, track, { gate, seed, wind: { mean: (rng.rand(200) - 100) / 100, sigma: 0.2, gustRate: 0.4 } });
    while (j.phase !== 'finished') j = stepModernState(j, cpuInput(j, brain));
    sum += j.modern.distance;
    max = Math.max(max, j.modern.distance);
    falls += j.modern.fall === 'noLanding' || j.modern.fall === 'badLanding' ? 1 : j.modern.risk / 1000;
  }
  return { mean: sum / jumps / h.def.kr, max: max / h.def.hs, falls: falls / jumps };
}

describe('CPU bands (World Cup, 100%)', () => {
  const HILLS: [string, () => TrainingHill][] = [
    ['K60 szczyrk', () => packHill('szczyrk')],
    ['K85 kranj', () => packHill('kranj')],
    ['K125 engelberg', () => packHill('engelberg')],
    ['K120 innsbruck, HS128', () => packHill('innsbruck')],
    ['K200 planica', () => packHill('planica')],
    ['generated K20 HS25', () => generatedHill(20, 25, 2, { inrun: 'very-long', takeoff: 'strong', flight: 'low', landing: ['long'] })],
    ['generated K145 HS152', () => generatedHill(145, 152, 0, { inrun: 'long', takeoff: 'short', flight: 'low', landing: ['gentle'] })],
    ['generated K225 HS277', () => generatedHill(225, 277, 8, { inrun: 'short', takeoff: 'strong', flight: 'low', landing: ['gentle'], outrun: 'long' })],
  ];
  for (const [name, make] of HILLS) {
    it(name, () => {
      const h = make();
      const [top, mid, tail] = [band(h, 1), band(h, 31), band(h, 65)];
      // where HS leaves no room behind K the jury keeps the top a little shorter
      expect(top.mean).toBeGreaterThan(h.def.hs / h.def.kr < 1.1 ? 0.95 : 0.97);
      expect(top.mean).toBeLessThan(1.05);
      expect(top.max).toBeGreaterThan(h.def.hs / h.def.kr > 1.2 ? 0.86 : 0.93);
      expect(mid.mean).toBeGreaterThan(0.86);
      expect(mid.mean).toBeLessThan(0.94);
      expect(tail.mean).toBeGreaterThan(0.75);
      expect(tail.mean).toBeLessThan(mid.mean - 0.06);
      for (const b of [top, mid, tail]) expect(b.falls).toBeLessThan(0.03);
    });
  }

  it('the lower levels stay weaker', () => {
    const h = packHill('zakopane');
    const means = (['wc', 'coc', 'fis', 'jun'] as const).map((l) => band(h, 1, l, 100).mean);
    for (let i = 1; i < means.length; i++) expect(means[i]).toBeLessThan((means[i - 1] as number) - 0.05);
  });
});

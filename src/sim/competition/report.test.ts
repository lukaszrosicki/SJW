// Calibration report of the CPU field (docs/17 §6): `COMP_REPORT=1 npx vitest run src/sim/competition/report.test.ts`
import { it } from 'vitest';
import { fixture, MODERN_HILLS } from '../modern/fixtures';
import { Rng } from '../core';
import { NO_INPUT, result } from '../jump';
import { createModernState, stepModernState } from '../modern';
import { createCpuBrain, cpuInput } from './cpu';
import { measureFactors } from './compensation';
import type { Difficulty } from './difficulty';

it.runIf(process.env.COMP_REPORT)('calibration table', () => {
  for (const h of MODERN_HILLS) {
    const f = fixture(h.id, h.params);
    console.log(h.id, 'factors', JSON.stringify(measureFactors(f.profile, f.track)), 'gate', f.track.defaultGate);
    const cases: Difficulty[] = [{ level: 'wc', strength: 70 }, { level: 'wc', strength: 100 }, { level: 'wc', strength: 140 }, { level: 'coc', strength: 100 }, { level: 'fis', strength: 100 }];
    for (const d of cases) {
      for (const [lo, hi] of [[1, 10], [31, 40], [65, 74]] as const) {
        const rng = new Rng(7);
        let dist = 0, falls = 0, tele = 0, unprep = 0, n = 0, max = 0;
        for (let i = 0; i < 300; i++) {
          const seed = rng.rand(1e9);
          const brain = createCpuBrain(lo + (i % (hi - lo + 1)), d, seed);
          let j = createModernState(f.profile, f.track, { gate: f.track.defaultGate, seed, wind: { mean: 0, sigma: 0, gustRate: 0 } });
          while (j.phase !== 'finished') j = stepModernState(j, { ...NO_INPUT, ...cpuInput(j, brain) });
          const r = result(j);
          dist += r.distanceDm / 10;
          max = Math.max(max, r.distanceDm / 10);
          if (r.fall) falls++;
          if (r.landing === 1) tele++;
          if (j.modern.pose < 300) unprep++;
          n++;
        }
        console.log(`  ${d.level} ${d.strength}% p${lo}-${hi}: mean ${(dist / n).toFixed(1)} max ${max} falls ${((100 * falls) / n).toFixed(1)}% telemark ${((100 * tele) / n).toFixed(0)}% unprepared ${((100 * unprep) / n).toFixed(0)}%`);
      }
    }
  }
}, 600000);

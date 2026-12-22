// K5: hill tuning. The physics only knows plsave / vxfinal / pk, not K (docs/07 §1): K "hits" when the ideal script lands
// there. tuneHill() finds vxfinal (bisection, mean ideal distance at gate 15 over `seeds` seeds → K), then trims plsave.
import { idealStats, type IdealStats } from './ideal';
import { profileFromMeters, type HillDefinition } from './hill/definition';

export interface TuneOptions {
  seeds?: number;
  /** target mean distance, m (default K) */
  target?: number;
  /** accepted deviation, m */
  tol?: number;
  /** search range of vxfinal (default 80…240); small generated hills need less (Modern A2, docs/09 §6) */
  vxMin?: number;
  vxMax?: number;
}

export interface Tuned {
  plsave: number;
  vxfinal: number;
  stats: IdealStats;
}

const measure = (def: HillDefinition, plsave: number, vxfinal: number, seeds: number): IdealStats =>
  idealStats(profileFromMeters({ ...def, plsave, vxfinal }), def.hs, seeds);

export function tuneHill(def: HillDefinition, opts: TuneOptions = {}): Tuned {
  const seeds = opts.seeds ?? 30;
  const target = opts.target ?? def.kr;
  const tol = opts.tol ?? 0.5;
  const round = (v: number, d: number): number => Math.round(v * 10 ** d) / 10 ** d;
  let plsave = def.plsave;
  let lo = opts.vxMin ?? 80;
  let hi = opts.vxMax ?? 240;
  for (let i = 0; i < 24 && hi - lo > 0.05; i++) {
    const mid = (lo + hi) / 2;
    if (measure(def, plsave, mid, seeds).mean < target) lo = mid;
    else hi = mid;
  }
  let vxfinal = round((lo + hi) / 2, 1);
  let stats = measure(def, plsave, vxfinal, seeds);
  // vxfinal moves the mean in coarse steps; plsave (more lift = longer) trims the rest
  if (Math.abs(stats.mean - target) > tol) {
    let pl = 0.29;
    let ph = 0.35;
    for (let i = 0; i < 20 && ph - pl > 0.00005; i++) {
      const mid = (pl + ph) / 2;
      if (measure(def, mid, vxfinal, seeds).mean < target) pl = mid;
      else ph = mid;
    }
    plsave = round((pl + ph) / 2, 4);
    stats = measure(def, plsave, vxfinal, seeds);
  }
  return { plsave, vxfinal, stats };
}

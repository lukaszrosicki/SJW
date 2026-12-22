// H2: a smooth track for DRAWING the jumper on the inrun, the bar and the run-out. The physics rides the integer grid (groundY), whose
// stairs make the drawn jumper bob and the ski angle flicker; the hand-drawn profile (HillDefinition.profile, metres) is smooth.
// Nothing here is read by src/sim: it only changes the JumperView (y of the jumper, the ski frame) when TrainingSession.smoothTrack is on.
import { groundAtM, type HillDefinition } from '../sim';

export interface Track {
  /** ground height in sim rows at a (fractional) column */
  y(x: number): number;
  /** SJ3 MakiKulma ≈ 44·tan θ, continuous: 4 · (y(x + 7.5) − y(x − 3.5)) (the original sums 4 columns around +7.5 minus 4 around −3.5) */
  idx(x: number): number;
}

const cache = new WeakMap<HillDefinition, Track>();

export function trackOf(def: HillDefinition): Track {
  let t = cache.get(def);
  if (!t) {
    const s = def.pk / 4;
    const edge = def.takeoffEdgeX;
    const y = (x: number): number => groundAtM(def.profile, (x - edge) * s) / s + def.takeoffEdgeY;
    t = {
      y,
      // on the table (edge − 14 … edge) SJ3 reports 0
      idx: (x) => (x > edge - 15 && x <= edge ? 0 : 4 * (y(x + 7.5) - y(x - 3.5))),
    };
    cache.set(def, t);
  }
  return t;
}

/** keeps the previous ski index until the new one is at least `band` away (no flicker at a threshold) */
export function hold(prev: number | null, next: number, band = 1.2): number {
  return prev === null || Math.abs(next - prev) >= band ? next : prev;
}

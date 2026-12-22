import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { buildPackHill } from './pack';
import { parsePackConfig } from '../vector/packLayers';
import { hold, trackOf } from './smoothTrack';
import { TrainingSession, smoothGround } from './session';
import { slope } from '../sim';
import type { TickInput } from './input';

const load = (id: string) => {
  const cfg = parsePackConfig(JSON.parse(readFileSync(`src/testdata/pack/${id}.json`, 'utf8')));
  return buildPackHill(cfg, readFileSync(`src/testdata/${cfg.profile}`, 'utf8')).hill;
};

/** how jerky the track is: the root mean square of the second difference of y (the change of the slope per px) */
function roughness(y: (x: number) => number, from: number, to: number): number {
  let sum = 0;
  let n = 0;
  for (let x = from; x < to; x += 0.5) {
    const d = y(x + 1) - 2 * y(x) + y(x - 1);
    sum += d * d;
    n++;
  }
  return Math.sqrt(sum / n);
}

describe('smooth track for drawing (H2)', () => {
  it.each(['kuopio', 'lahti', 'planica'])('%s: follows the grid within a pixel and kinks less than the interpolated grid', (id) => {
    const hill = load(id);
    const trk = trackOf(hill.def);
    const e = hill.profile.takeoffEdgeX;
    const from = (hill.profile.startColumn ?? 10) + 2;
    for (let x = from; x < e - 2; x += 3) expect(Math.abs(trk.y(x) - smoothGround(hill.profile, x))).toBeLessThanOrEqual(1);
    expect(roughness(trk.y, from, e - 2)).toBeLessThan(roughness((x) => smoothGround(hill.profile, x), from, e - 2));
  });

  it('the continuous ski index is close to MakiKulma and 0 on the table', () => {
    const hill = load('kuopio');
    const trk = trackOf(hill.def);
    const e = hill.profile.takeoffEdgeX;
    const start = hill.profile.startColumn ?? 10;
    let n = 0;
    for (let x = start + 5; x < e - 20; x += 4) {
      expect(Math.abs(trk.idx(x) - slope(hill.profile, x))).toBeLessThanOrEqual(3);
      n++;
    }
    expect(n).toBeGreaterThan(5);
    expect(trk.idx(e - 5)).toBe(0);
  });

  it('the dead band keeps the frame until the index moves far enough', () => {
    expect(hold(null, 10)).toBe(10);
    expect(hold(10, 10.8)).toBe(10);
    expect(hold(10, 11.3)).toBe(11.3);
  });

  it('off by default: the session view is the grid view (classic and tests unchanged)', () => {
    expect(TrainingSession.smoothTrack).toBe(false);
  });

  describe('take-off pressed long before the edge', () => {
    const NONE: TickInput = { takeoffHeld: false, event: null };
    /** the views on the ramp (stage inrun) of a jump that takes off `before` ticks before the edge */
    function rampViews(id: string, before: number, smooth: boolean) {
      TrainingSession.smoothTrack = smooth;
      try {
        const s = new TrainingSession([load(id)], () => 5, null);
        s.tick({ takeoffHeld: false, event: 'right' });
        const out: { frame: number; ponn: number | undefined; takeoffTicks: number }[] = [];
        for (let i = 0; i < 3000 && s.stage === 'inrun'; i++) {
          const j = s.jump;
          const go = j.takeoffTicks === 0 ? -j.distX <= before * j.speedX * 0.01 : j.takeoffTicks < 20;
          s.tick(go ? { takeoffHeld: true, event: null } : NONE);
          if (s.stage === 'inrun' && j.takeoffTicks > 0) out.push({ frame: s.view.jumperFrame, ponn: s.view.air?.ponn, takeoffTicks: s.jump.takeoffTicks });
        }
        return out;
      } finally {
        TrainingSession.smoothTrack = false;
      }
    }

    // SJ3: PonnAnim 24..50 → 112 — the failed "too early" take-off shows the flight pose on the table, with the smooth track too
    it.each(['lahti', 'kuopio'])('%s: with the smooth track the ramp shows the flight pose 112 like SJ3', (id) => {
      const v = rampViews(id, 38, true);
      expect(v.length).toBeGreaterThan(24); // the chain really ran out before the edge
      expect(v[v.length - 1]!.frame).toBe(112);
      expect(v[v.length - 1]!.ponn).toBeGreaterThanOrEqual(25);
    });

    it('without it SJ3 behaviour is unchanged (flight pose 112 on the ramp)', () => {
      expect(rampViews('lahti', 38, false).some((x) => x.frame === 112)).toBe(true);
    });

    it('a very early take-off looks the same either way', () => {
      expect(rampViews('lahti', 38, true).map((x) => x.frame)).toEqual(rampViews('lahti', 38, false).map((x) => x.frame));
    });

    it('an ideal take-off looks the same either way', () => {
      expect(rampViews('lahti', 17, true)).toEqual(rampViews('lahti', 17, false));
    });
  });
});

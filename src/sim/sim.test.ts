import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import {
  FALL_NONE, FALL_NO_LANDING, HillProfile, JumpInput, JumpState, NO_INPUT, BAR_MAX_TICKS,
  Rng, createJump, distanceDm, distancePoints, ground, judgeStyle, landingZone, profileFromMeters, result, slope, step,
  type HillDefinition,
} from './index';

/** the SJ3 hill as metres, src/testdata/hills-v1 (same groundY and constants as the original) */
const loadHill = (id: string): HillProfile => profileFromMeters(JSON.parse(readFileSync(`src/testdata/hills-v1/${id}.json`, 'utf8')) as HillDefinition);

const kuopio = loadHill('kuopio');

/** Scripted player: ticks (relative to the edge) -> inputs. */
interface Script {
  /** take-off this many ticks before the table edge (16 = perfect); null = never */
  takeoffBefore: number | null;
  /** target body angle band: rotate forward while above hi, back while below lo */
  angleHi?: number;
  angleLo?: number;
  /** start landing once the height above ground is at or below this (px); null = never */
  landBelow?: number | null;
  landing?: 'telemark' | 'twoFeet';
  /** constant wind: rangeMin = rangeMax = angle, no gusts; value = cos(angle)·strength (0° = tailwind, 180° = headwind) */
  wind?: { angle: number; strength: number };
}

function play(hill: HillProfile, seed: number, sc: Script, gate = 15, trace?: (s: JumpState, n: number) => void): JumpState {
  let s = createJump(hill, { gate }, seed);
  if (sc.wind) s = { ...s, wind: { ...s.wind, rangeMin: sc.wind.angle, rangeMax: sc.wind.angle, gustiness: 0, strength: sc.wind.strength } };
  s = step(s, { ...NO_INPUT, start: true });
  let flightTicks = 0;
  for (let i = 0; i < 5000 && s.phase !== 'finished'; i++) {
    const inp: JumpInput = { ...NO_INPUT };
    if (s.phase === 'inrun' && sc.takeoffBefore !== null && s.takeoffTicks === 0) {
      // take off when the remaining distance equals what is covered in takeoffBefore ticks
      if (-s.distX <= sc.takeoffBefore * s.speedX * 0.01) inp.takeoff = true;
    }
    if (s.phase === 'flight') {
      flightTicks++;
      trace?.(s, flightTicks);
      if (s.bodyAngle > (sc.angleHi ?? 61)) inp.rotateForward = true;
      else if (s.bodyAngle < (sc.angleLo ?? 50)) inp.rotateBack = true;
      if (sc.landBelow != null && s.heightAboveGround <= sc.landBelow && flightTicks > 100) {
        if (sc.landing === 'twoFeet') inp.landTwoFeet = true;
        else inp.landTelemark = true;
      }
    }
    s = step(s, inp);
  }
  return s;
}

describe('hill profile (Kuopio)', () => {
  it('has K120 and stable take-off edge', () => {
    expect(kuopio.kr).toBe(120);
    expect(kuopio.pk).toBeCloseTo(0.89, 5);
    expect(kuopio.takeoffEdgeX).toBeGreaterThan(200);
    expect(kuopio.takeoffEdgeX).toBeLessThan(700);
    expect(kuopio.takeoffEdgeY).toBe(ground(kuopio, kuopio.takeoffEdgeX));
    // the table: profile drops steeply right after the edge
    expect(ground(kuopio, kuopio.takeoffEdgeX + 3)).toBeGreaterThan(ground(kuopio, kuopio.takeoffEdgeX));
  });
  it('ground() is 0 outside 1..1299 and flat after the bitmap', () => {
    expect(ground(kuopio, 0)).toBe(0);
    expect(ground(kuopio, -5)).toBe(0);
    expect(ground(kuopio, 1300)).toBe(0);
    expect(ground(kuopio, 1100)).toBe(ground(kuopio, 1023));
  });
  it('slope is 0 on the table and positive on the landing hill', () => {
    expect(slope(kuopio, kuopio.takeoffEdgeX)).toBe(0);
    expect(slope(kuopio, kuopio.takeoffEdgeX - 14)).toBe(0);
    const z = landingZone(kuopio);
    expect(z.startX).toBeGreaterThan(kuopio.takeoffEdgeX);
    expect(z.kX).toBeGreaterThan(z.startX);
    expect(z.endX).toBeGreaterThan(z.kX);
    expect(slope(kuopio, z.kX)).toBeGreaterThan(15);
  });
  it('distanceDm: 0 at the edge, steps of 5, K at the K line', () => {
    expect(distanceDm(kuopio, 0, kuopio.takeoffEdgeY)).toBe(0);
    const z = landingZone(kuopio);
    const dm = distanceDm(kuopio, z.kX - kuopio.takeoffEdgeX, ground(kuopio, z.kX));
    expect(dm % 5).toBe(0);
    expect(dm).toBeGreaterThanOrEqual(1200);
    expect(dm).toBeLessThan(1230);
  });
});

describe('jump simulation', () => {
  const ideal: Script = { takeoffBefore: 17, landBelow: 20, landing: 'twoFeet' };

  it('ideal script (take-off 16 ticks before the edge, angle 50-61, timely landing) lands near K without a fall', () => {
    let falls = 0;
    for (let seed = 1; seed <= 20; seed++) {
      const s = play(kuopio, seed, ideal);
      expect(s.takeoffTicks).toBe(16);
      expect(s.minBodyAngle).toBeGreaterThanOrEqual(45);
      const r = result(s);
      expect(r.distanceDm).toBeGreaterThanOrEqual(0.9 * kuopio.kr * 10);
      expect(r.distanceDm).toBeLessThanOrEqual(1.2 * kuopio.kr * 10);
      if (r.fall !== FALL_NONE) falls++;
    }
    expect(falls).toBeLessThanOrEqual(3);
  });

  it('no take-off gives a short jump', () => {
    const ideals = result(play(kuopio, 3, ideal)).distanceDm;
    const r = result(play(kuopio, 3, { takeoffBefore: null, landBelow: 20, landing: 'twoFeet' }));
    expect(r.distanceDm).toBeLessThan(ideals * 0.6);
  });

  it('constant headwind (value < 0, pod narty) gives a longer ideal jump than tailwind (value > 0, w plecy)', () => {
    const mean = (wind: Script['wind']): number => {
      let sum = 0;
      for (let seed = 1; seed <= 30; seed++) sum += result(play(kuopio, seed, { ...ideal, wind })).distanceDm;
      return sum / 30;
    };
    const headwind = mean({ angle: 180, strength: 40 }); // cos 180° · 40 = −40
    const tailwind = mean({ angle: 0, strength: 40 }); // cos 0° · 40 = +40
    expect(headwind).toBeGreaterThan(tailwind);
  });

  it('too early take-off is worse than a perfect one', () => {
    const perfect = result(play(kuopio, 3, ideal)).distanceDm;
    const early = result(play(kuopio, 3, { ...ideal, takeoffBefore: 30 })).distanceDm;
    expect(early).toBeLessThan(perfect);
  });

  it('no landing gives a fall (NO_LANDING) and a heavily reduced style score', () => {
    const r = result(play(kuopio, 3, { takeoffBefore: 17 }));
    expect(r.landing).toBe(0);
    expect(r.fall).toBe(FALL_NO_LANDING);
    expect(r.score!.style).toBeLessThanOrEqual(3 * 100);
  });

  it('is deterministic: same seed + inputs = same result, different seed = different wind', () => {
    const a = result(play(kuopio, 7, ideal));
    const b = result(play(kuopio, 7, ideal));
    expect(a).toEqual(b);
    expect(createJump(kuopio, { gate: 15 }, 1).wind).not.toEqual(createJump(kuopio, { gate: 15 }, 2).wind);
  });

  it('step() does not mutate the previous state', () => {
    const s0 = createJump(kuopio, { gate: 15 }, 5);
    const snapshot = JSON.stringify({ ...s0, hill: null });
    step(s0, { ...NO_INPUT, start: true });
    expect(JSON.stringify({ ...s0, hill: null })).toBe(snapshot);
  });

  it('training (barLimit false) never disqualifies on the bar', () => {
    let s = createJump(kuopio, { gate: 15, barLimit: false }, 1);
    for (let i = 0; i < 2 * BAR_MAX_TICKS; i++) s = step(s, NO_INPUT);
    expect(s.phase).toBe('onBar');
    expect(s.disqualified).toBe(false);
  });

  it('draws random(1000) at touchdown even without a landing, and the risk roll overrides the fall type (SJ3:2178)', () => {
    const spy = vi.spyOn(Rng.prototype, 'rand');
    const s = play(kuopio, 5, { takeoffBefore: 17 }); // never lands -> FALL_NO_LANDING
    const calls1000 = spy.mock.calls.filter((c) => c[0] === 1000).length;
    spy.mockRestore();
    expect(s.touchdown?.fall === FALL_NO_LANDING || s.touchdown?.fall === 3).toBe(true);
    expect(calls1000).toBe(1);
  });

  it('ski wobble state returns to NONE whenever skiPitch is 0 (SJ3: if kulmas=0 then ssuunta:=0)', () => {
    for (let seed = 1; seed <= 20; seed++) {
      let s = createJump(kuopio, { gate: 15 }, seed);
      s = step(s, { ...NO_INPUT, start: true });
      for (let i = 0; i < 3000 && s.phase !== 'finished'; i++) {
        const inp: JumpInput = { ...NO_INPUT };
        if (s.phase === 'inrun' && s.takeoffTicks === 0 && -s.distX <= 17 * s.speedX * 0.01) inp.takeoff = true;
        s = step(s, inp);
        if (s.phase === 'flight' && s.skiPitch === 0) expect(s.skiWobble).toBe(0);
      }
    }
  });

  it('gate shifts the maximum inrun speed', () => {
    expect(createJump(kuopio, { gate: 20 }, 1).maxSpeed).toBe(kuopio.vxfinal + 5);
    expect(createJump(kuopio, { gate: 1 }, 1).maxSpeed).toBe(kuopio.vxfinal - 14);
  });

  it('disqualifies on tick 701 on the bar (race, barLimit on)', () => {
    let s = createJump(kuopio, { gate: 15 }, 1);
    for (let i = 0; i < BAR_MAX_TICKS; i++) s = step(s, NO_INPUT);
    expect(s.phase).toBe('onBar'); // SJ3: laskuri > 700, so tick 700 is still fine
    s = step(s, NO_INPUT);
    expect(s.disqualified).toBe(true);
    expect(s.phase).toBe('finished');
    expect(result(s).score).toBeNull();
  });
});

describe('scoring', () => {
  it('distance points: 60.0 at K, 0 at 2/3 K', () => {
    expect(distancePoints(1200, 120)).toBe(600);
    expect(distancePoints(800, 120)).toBe(0);
  });
  it('style: 5 judges, the extremes are dropped, clamp 0..200', () => {
    const { judges, style } = judgeStyle(
      { styleBase: 195, landing: 1, fall: 0, distanceDm: 1300, kr: 120 },
      new Rng(9),
    );
    expect(judges).toHaveLength(5);
    expect(judges[0]).toBe(195);
    const sorted = [...judges].sort((a, b) => a - b);
    expect(style).toBe(sorted[1]! + sorted[2]! + sorted[3]!);
    for (const j of judges) expect(j).toBeLessThanOrEqual(200);
  });
  it('a fall costs 10 points of base; a short jump costs 0.5 per 6 m', () => {
    const fall = judgeStyle({ styleBase: 195, landing: 1, fall: 3, distanceDm: 1300, kr: 120 }, new Rng(1));
    expect(fall.judges[0]).toBe(95);
    const short = judgeStyle({ styleBase: 195, landing: 1, fall: 0, distanceDm: 840, kr: 120 }, new Rng(1));
    expect(short.judges[0]).toBe(195 - 5 * 7); // round((126 - 84) / 6) = 7
  });
});

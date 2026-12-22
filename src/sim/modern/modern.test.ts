import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import { NO_INPUT, result } from '../index';
import { BOTS, findPressTick, jumpWithBot, runBot, type Bot } from './bots';
import { createModernState, isModern, modernKmh, seededWind, stepModernState } from './classic';
import { DT, MODERN, NEUTRAL_MODS } from './constants';
import { cosDeg, sinDeg, sinRad, tanDeg } from './dmath';
import { fixture, MODERN_HILLS, type FixtureHill } from './fixtures';
import { aeroAreas, createModernJump, kmh, pushFraction, stepModern, type ModernInput, type ModernJump } from './jump';
import { chord, groundY, type ModernTrack } from './track';

let hills: FixtureHill[] = [];
beforeAll(() => {
  hills = MODERN_HILLS.map((h) => fixture(h.id, h.params));
});
const byK = (k: number): ModernTrack => (hills.find((h) => h.def.kr === k) as FixtureHill).track;
const good = BOTS.good as Bot;
const ideal = BOTS.ideal as Bot;
const gusty = { mean: 0.8, sigma: 1, gustRate: 1.5 };
const jump = (h: ModernTrack, bot: Bot, p: Partial<Parameters<typeof createModernJump>[1]> = {}): ModernJump =>
  jumpWithBot(() => createModernJump(h, { gate: h.defaultGate, ...p }), bot);

/** state fingerprint: every number of the jump, so any divergence shows up */
const fingerprint = (j: ModernJump): string =>
  JSON.stringify([j.tick, j.phase, j.s, j.v, j.x, j.y, j.vx, j.vy, j.pose, j.wind.value, j.rng.state, j.distance, j.hEq, j.risk, j.fall]);

describe('modern: deterministic math', () => {
  it('sin/cos/tan match Math within 1e-14 (no Math.sin in the code path)', () => {
    for (let d = -720; d <= 720; d += 0.37) {
      expect(Math.abs(sinDeg(d) - Math.sin((d * Math.PI) / 180))).toBeLessThan(1e-14);
      expect(Math.abs(cosDeg(d) - Math.cos((d * Math.PI) / 180))).toBeLessThan(1e-14);
    }
    expect(Math.abs(tanDeg(35) - Math.tan((35 * Math.PI) / 180))).toBeLessThan(1e-14);
    expect(sinRad(0)).toBe(0);
  });

  it('src/sim/modern uses no Math.random / Date / Math.sin|cos|tan|pow|exp|log / DOM', () => {
    const dir = resolve(__dirname);
    for (const f of readdirSync(dir).filter((f) => f.endsWith('.ts') && !f.includes('.test.') && f !== 'fixtures.ts' && f !== 'report.ts')) {
      const src = readFileSync(resolve(dir, f), 'utf8').replace(/\/\/.*$/gm, '');
      expect(src, f).not.toMatch(/Math\.random|Date\.|new Date|performance\.|document\.|window\./);
      // track.ts: one power per hill for the inrun factor, rounded (inrunGForK) — never in the tick loop
      expect(src.match(/Math\.(sin|cos|tan|atan2?|pow|exp|log|hypot)\b/g) ?? [], f).toEqual(f === 'track.ts' ? ['Math.pow'] : []);
    }
  });
});

describe('modern: tracks from generator A (classic SJ3 shape, grid scale from K)', () => {
  it('K and HS by chord on the landing, T at the end of the inrun, the table is flat (SJ3)', () => {
    for (const { track: h, def } of hills) {
      const P = h.landing.pts;
      const iK = P.findIndex((p) => chord(p[0], p[1]) >= h.K);
      expect(iK, def.id).toBeGreaterThan(0);
      expect(h.inrun.pts[h.inrun.pts.length - 1]).toEqual([0, 0]);
      const pre = h.inrun.pts[h.inrun.pts.length - 2]!;
      expect(pre[1], def.id).toBeCloseTo(0, 2); // flat table before the edge
      expect(groundY(h, 0.5), def.id).toBeGreaterThan(0.5); // the drop under the edge (10 grid units)
    }
  });

  it('gates: 30 hanging from the top of the inrun (graphics only), default 15, spacing = norm spacing in effective height (÷ inrun factor)', () => {
    for (const { track: h, def } of hills) {
      expect(h.gateH.length, def.id).toBe(30);
      expect(h.defaultGate).toBe(15);
      const top = Math.max(...h.inrun.pts.map((p) => -p[1]));
      expect(top - h.gateH[29]!, def.id).toBeLessThan(0.1);
      expect(h.gateH[14]! / top, def.id).toBeGreaterThan(0.3);
      for (let g = 1; g < h.gateH.length; g++) expect((h.gateH[g]! - h.gateH[g - 1]!) * Math.max(1, h.inrunG)).toBeLessThanOrEqual(0.405);
    }
  });

  it('inrun factor follows K (rule, not per-hill tuning): ~0.46 on K15, 2.35 on K120, ~4 on K240', () => {
    expect(byK(120).inrunG).toBe(2.35);
    expect(byK(15).inrunG).toBeCloseTo(0.46, 1);
    expect(byK(240).inrunG).toBeCloseTo(4.04, 1);
  });

  it('placing the gates twice gives identical numbers', () => {
    const a = fixture('x', MODERN_HILLS[2]!.params).track;
    const b = fixture('x', MODERN_HILLS[2]!.params).track;
    expect(JSON.stringify(a.gateH)).toBe(JSON.stringify(b.gateH));
  });
});

describe('modern: determinism', () => {
  it('seed + inputs ⇒ the same state on every tick (gusty wind)', () => {
    const h = byK(120);
    const make = (): ModernJump => createModernJump(h, { gate: 15, wind: gusty, seed: 4242 });
    const t = findPressTick(make, 16);
    const a = runBot(make(), ideal, t);
    const b = runBot(make(), ideal, t);
    expect(fingerprint(a)).toBe(fingerprint(b));
    expect(a.distance).toBeGreaterThan(100);
  });

  it('a recorded input stream replays to the same result, tick by tick', () => {
    const h = byK(90);
    const make = (): ModernJump => createModernJump(h, { gate: 17, wind: gusty, seed: 99 });
    const inputs: ModernInput[] = [];
    const states: string[] = [];
    const rec = make();
    const t = findPressTick(make, 15);
    for (let i = 0; rec.phase !== 'landed' && i < 10_000; i++) {
      const inp: ModernInput = {};
      if (rec.phase === 'inrun' && rec.tick + 1 === t) inp.takeoff = true;
      if (rec.phase === 'flight' && rec.flightTicks > 0 && rec.flightTicks < 30 && rec.flightTicks % 5 === 0) inp.right = true;
      if (rec.phase === 'flight' && rec.flightTicks === 150) inp.telemark = true;
      inputs.push(inp);
      stepModern(rec, inp);
      states.push(fingerprint(rec));
    }
    const rep = make();
    inputs.forEach((inp, i) => {
      stepModern(rep, inp);
      expect(fingerprint(rep)).toBe(states[i]);
    });
    expect(rep.phase).toBe('landed');
  });

  it('different seeds give different gusty jumps; in calm air the seed only moves the small speed spread', () => {
    const h = byK(120);
    const set = new Set([1, 2, 3, 4, 5, 6].map((seed) => jump(h, good, { wind: gusty, seed }).distance));
    expect(set.size).toBeGreaterThan(2);
    // with the edge speed given, the seed changes nothing in calm air
    expect(jump(h, good, { seed: 1, vEdge: h.vTarget }).distance).toBe(jump(h, good, { seed: 777, vEdge: h.vTarget }).distance);
    // the spread (±0.75 km/h at most) moves a calm jump by a couple of metres at most
    const calm = [1, 2, 3, 4, 5, 6, 7, 8].map((seed) => jump(h, good, { seed }).distance);
    expect(Math.max(...calm) - Math.min(...calm)).toBeLessThan(5);
  });
});

describe('modern: model', () => {
  it('push fraction: perfect plateau 15–17 ticks, late and early lose', () => {
    const c = MODERN;
    const m = NEUTRAL_MODS;
    expect(pushFraction(c, m, 16)).toBe(1);
    expect(pushFraction(c, m, 15)).toBe(1);
    expect(pushFraction(c, m, 17)).toBe(1);
    expect(pushFraction(c, m, 12)).toBeLessThan(0.85);
    expect(pushFraction(c, m, 22)).toBeLessThan(0.8);
    expect(pushFraction(c, m, 0)).toBe(0);
    expect(pushFraction(c, { ...m, perfectBand: 3 }, 13)).toBe(1);
  });

  it('aero: best L/D at the SJ3 sweet spot 50–61, over-rotation (< 50) loses lift', () => {
    const ld = (b: number): number => {
      const a = aeroAreas(MODERN, NEUTRAL_MODS, b);
      return a.L / a.D;
    };
    expect(ld(52)).toBeGreaterThan(ld(65));
    expect(ld(65)).toBeGreaterThan(ld(81));
    expect(ld(42)).toBeLessThan(ld(52) * 0.85);
    expect(aeroAreas(MODERN, NEUTRAL_MODS, 600).D).toBeGreaterThan(0.9);
  });

  it('inrun speed grows down to the table (no hard limit like vxfinal); the flat SJ3 table (36.5 units) costs < 6 %', () => {
    for (const { track: h, def } of hills) {
      const j = createModernJump(h, { gate: 15 });
      let max = 0;
      while (j.phase === 'inrun') {
        max = Math.max(max, j.v);
        stepModern(j);
      }
      expect(j.takeoffSpeed, def.id).toBeGreaterThan(0.94 * max);
    }
  });

  it('take-off window is fixed in ticks: a press 45 ticks before the edge is ignored on every hill', () => {
    for (const { track: h, def } of hills) {
      const make = (): ModernJump => createModernJump(h, { gate: 15 });
      const j0 = make();
      while (j0.phase === 'inrun') stepModern(j0);
      const j = make();
      while (j.phase === 'inrun') stepModern(j, { takeoff: j.tick + 1 === j0.tick - 45 });
      expect(j.takeoffPush, def.id).toBe(0);
    }
  });

  it('classic hills: the jump leaves along the flat table (horizontal) plus the push', () => {
    const h = byK(120);
    const j = createModernJump(h, { gate: 15 });
    while (j.phase === 'inrun') stepModern(j);
    expect(j.vy).toBeCloseTo(0, 6); // no push: horizontal
    const p = jump(h, ideal);
    expect(p.vPerpTakeoff).toBeCloseTo(MODERN.vPerp, 6);
  });
});

describe('modern: calibration (one constant set, classic hills K15–K240)', () => {
  // take-off speeds, km/h: normal / large hills near the real ones, flying hills arcade-fast (docs/10 §7)
  const speed: Record<number, [number, number]> = { 15: [20, 32], 40: [43, 58], 90: [75, 90], 120: [88, 103], 185: [112, 128], 240: [128, 146] };

  it('good jumper from the default gate lands at K, ideal near HS (1.2·K), speeds in range, flight high over the knoll', () => {
    for (const { track: h, def } of hills) {
      // at the hill's real target speed exactly (no per-jump spread)
      const g = jump(h, good, { vEdge: h.vTarget });
      const i = jump(h, ideal, { vEdge: h.vTarget });
      expect(Math.abs(g.distance - h.K), def.id).toBeLessThanOrEqual(1);
      expect(i.distance / h.HS, def.id).toBeGreaterThan(0.86);
      expect(i.distance / h.HS, def.id).toBeLessThan(1.0);
      const [lo, hi] = speed[h.K] as [number, number];
      expect(kmh(g.takeoffSpeed), def.id).toBeGreaterThan(lo);
      expect(kmh(g.takeoffSpeed), def.id).toBeLessThan(hi);
      expect(g.fall, def.id).toBe('none');
      // SJ3-like arc (Classic flies ~2× higher than a real glide over these hills): ≥ 4.5 % of K above the slope on big hills
      if (h.K >= 90) expect(g.maxHeight / h.K, def.id).toBeGreaterThan(0.045);
    }
  });

  it('bigger hills are harder through the flight: the same pose error costs more (relative)', () => {
    const loss = (h: ModernTrack): number => 1 - jump(h, { ...ideal, lo: 72, hi: 90 }).distance / jump(h, ideal).distance;
    const l = [15, 90, 240].map((k) => loss(byK(k)));
    for (let i = 1; i < l.length; i++) expect(l[i]!).toBeGreaterThan(l[i - 1]!);
  });

  it('landing far beyond HS is dangerous, at K it is safe', () => {
    for (const h of [byK(90), byK(120), byK(240)]) {
      expect(jump(h, good).risk, h.id).toBeLessThan(10);
      const far = jump(h, ideal, { gate: 30 });
      expect(far.distance, h.id).toBeGreaterThan(h.HS * 0.98);
      expect(far.risk, h.id).toBeGreaterThan(200);
    }
  });

  it('headwind (FIS +) makes the jump longer, tailwind shorter', () => {
    const h = byK(120);
    const d = (mean: number): number => jump(h, good, { wind: { mean, sigma: 0, gustRate: 0 } }).distance;
    expect(d(2)).toBeGreaterThan(d(0) + 3);
    expect(d(-2)).toBeLessThan(d(0) - 3);
  });
});

describe('modern: Classic-shaped state for the game', () => {
  it('bar → start → inrun → flight → landing through the JumpState wrapper; result() scores it', () => {
    const { profile, track } = hills.find((h) => h.def.kr === 90) as FixtureHill;
    let s = createModernState(profile, track, { gate: 15, seed: 7 });
    expect(isModern(s)).toBe(true);
    expect(s.phase).toBe('onBar');
    s = stepModernState(s, { ...NO_INPUT, start: true });
    expect(s.phase).toBe('inrun');
    let i = 0;
    let rights = 0;
    while (s.phase !== 'finished' && i++ < 5000) {
      const ttg = s.modern.phase === 'inrun' ? (s.modern.sEdge - s.modern.s) / (s.modern.v * DT || 1) : 99;
      const inp = { ...NO_INPUT, takeoff: s.phase === 'inrun' && ttg <= 16 };
      if (s.phase === 'flight' && s.modern.flightTicks % 3 === 0 && rights < 5) {
        inp.rotateForward = true;
        rights++;
      }
      if (s.phase === 'flight' && s.modern.flightTicks > 100 && s.heightAboveGround < 8 && s.landing === 0) inp.landTelemark = true;
      const prev = s;
      s = stepModernState(s, inp);
      expect(prev.modern).not.toBe(s.modern); // the previous state is kept intact
    }
    expect(s.phase).toBe('finished');
    expect(s.touchdown?.distanceDm).toBeGreaterThan(700);
    const r = result(s);
    expect(r.finished).toBe(true);
    expect(r.score?.total).toBeGreaterThan(0);
    expect(modernKmh(s)).toBeGreaterThan(60);
  });

  it('seeded wind is FIS-signed, within ±1.5 m/s, and the same for the same seed', () => {
    for (let seed = 1; seed < 50; seed++) {
      const w = seededWind(seed);
      expect(Math.abs(w.mean)).toBeLessThanOrEqual(1.5);
      expect(seededWind(seed)).toEqual(w);
    }
  });
});

// Single competition (docs/17): format, determinism, CPU brain, compensation and calibration.
import { beforeAll, describe, expect, it } from 'vitest';
import { Rng } from '../core';
import { NO_INPUT, result } from '../jump';
import { createModernState, stepModernState } from '../modern';
import { fixture, MODERN_HILLS, type FixtureHill } from '../modern/fixtures';
import { gatePoints, measureFactors, windPoints } from './compensation';
import { Competition, PLAYER_ID } from './competition';
import { cpuInput, cpuSkill, createCpuBrain } from './cpu';
import { BASE_DIFFICULTY, type Difficulty } from './difficulty';
import { advancing, qualifiersFor, rank, reverseOrder } from './format';
import { NATION_LIMIT, generateAthletes } from './names';

const hills = new Map<string, FixtureHill>();
const hill = (id: string) => hills.get(id) as FixtureHill;
beforeAll(() => {
  for (const h of MODERN_HILLS) hills.set(h.id, fixture(h.id, h.params));
});

const comp = (id: string, seed: number, difficulty?: Difficulty): Competition => {
  const f = hill(id);
  return new Competition({ profile: f.profile, track: f.track, hs: f.def.hs }, { seed, difficulty });
};

describe('format', () => {
  it('takes 50 from the qualification, 40 on a flying hill', () => {
    expect(qualifiersFor(144)).toBe(50);
    expect(qualifiersFor(184)).toBe(50);
    expect(qualifiersFor(185)).toBe(40);
    expect(qualifiersFor(240)).toBe(40);
  });

  it('shares places and lets ties on the last place through', () => {
    const list = rank(Array.from({ length: 60 }, (_, i) => ({ id: i, points: i >= 48 && i <= 51 ? 500 : 1000 - i * 10 })));
    const through = advancing(list, 50);
    expect(list.filter((r) => r.points === 500).map((r) => r.rank)).toHaveLength(4);
    expect(through.length).toBeGreaterThanOrEqual(50);
    for (const r of list) expect(through.includes(r.id)).toBe(r.rank <= 50);
  });

  it('starts the next round in reverse order', () => {
    const list = rank([{ id: 1, points: 300 }, { id: 2, points: 500 }, { id: 3, points: 400 }, { id: 4, points: 100 }]);
    expect(reverseOrder(list, [1, 2, 3])).toEqual([1, 3, 2]);
  });

  it('runs qualification → 50 → 30 on a large hill and 40 → 30 on a flying hill', () => {
    for (const [id, quali] of [['k120', 50], ['k185', 40]] as const) {
      const c = comp(id, 11);
      expect(c.order).toHaveLength(75);
      expect(c.order.indexOf(PLAYER_ID)).toBeGreaterThanOrEqual(30);
      expect(c.order.indexOf(PLAYER_ID)).toBeLessThan(60);
      c.simulateRest();
      expect(c.finished).toBe(true);
      const q = c.standings(0);
      const first = c.orders[1] as number[];
      expect(first.length).toBeGreaterThanOrEqual(quali);
      expect(first.length).toBe(q.filter((r) => r.rank <= quali).length);
      expect(first[first.length - 1]).toBe(q[0]?.id);
      const one = c.standings(1);
      const second = c.orders[2] as number[];
      expect(second.length).toBe(one.filter((r) => r.rank <= 30).length);
      expect(second[second.length - 1]).toBe(one[0]?.id);
      const final = c.finalStandings();
      expect(final).toHaveLength(first.length);
      expect(new Set(final.slice(0, second.length).map((r) => r.id))).toEqual(new Set(second));
      const winner = final[0]!;
      expect(winner.points).toBe(c.jumps[1]!.get(winner.id)!.total + c.jumps[2]!.get(winner.id)!.total);
    }
  });
});

describe('determinism', () => {
  it('gives the same competition for the same seed and another one for another seed', () => {
    const run = (seed: number) => {
      const c = comp('k90', seed);
      c.simulateRest();
      return JSON.stringify([c.entrants, c.jumps.map((m) => [...m.values()])]);
    };
    expect(run(5)).toBe(run(5));
    expect(run(5)).not.toBe(run(6));
  });

  it('generates unique names with a limit per country', () => {
    const a = generateAthletes(74, 3);
    expect(a).toEqual(generateAthletes(74, 3));
    expect(new Set(a.map((x) => x.name)).size).toBe(74);
    for (const n of new Set(a.map((x) => x.country))) expect(a.filter((x) => x.country === n).length).toBeLessThanOrEqual(NATION_LIMIT);
  });
});

describe('CPU', () => {
  it('has exactly the SJ3 skill, reflex and flop at the base difficulty', () => {
    for (let p = 1; p <= 74; p++) {
      const a = new Rng(p * 77);
      const b = a.clone();
      // docs/01 §9, written out
      const r = b.rand(80) - b.rand(24 * p) - b.rand(12 * p) - b.rand(10 * p);
      const t = 63 - r;
      let skill = Math.min(16, 17 - Math.round((Math.sign(t) * Math.sqrt(Math.abs(t))) / 4));
      const reflex = Math.round((34 + p + b.rand(10)) / 5);
      const flop = b.rand(300 - p) === 0;
      if (flop) skill = 17 + b.rand(3 + Math.floor(p / 25));
      expect(cpuSkill(p, BASE_DIFFICULTY, a)).toEqual({ skill, reflex, flop });
    }
  });

  it('prepares its landing', () => {
    const f = hill('k120');
    let unprepared = 0;
    for (let p = 1; p <= 74; p++) {
      const brain = createCpuBrain(p, BASE_DIFFICULTY, 900 + p);
      let j = createModernState(f.profile, f.track, { gate: f.track.defaultGate, seed: 900 + p, wind: { mean: 0, sigma: 0, gustRate: 0 } });
      while (j.phase !== 'finished') j = stepModernState(j, { ...NO_INPUT, ...cpuInput(j, brain) });
      expect(result(j).landing).toBeGreaterThan(0);
      if (j.modern.pose < 300) unprepared++;
    }
    expect(unprepared).toBeLessThanOrEqual(3);
  });
});

describe('calibration', () => {
  const mean = (id: string, d: Difficulty): number => {
    let sum = 0;
    let n = 0;
    for (const seed of [1, 2]) {
      const c = comp(id, seed, d);
      for (const e of c.entrants) {
        if (e.id === PLAYER_ID) continue;
        sum += c.simulate(e.id).distanceDm / 10;
        n++;
      }
    }
    return sum / n;
  };

  it('jumps further with more strength and at a higher level', () => {
    for (const id of ['k90', 'k120', 'k185']) {
      const at = (level: Difficulty['level'], strength: number) => mean(id, { level, strength });
      const [easy, base, hard] = [at('wc', 70), at('wc', 100), at('wc', 140)];
      expect(base).toBeGreaterThan(easy + 3);
      expect(hard).toBeGreaterThan(base + 3);
      expect(base).toBeGreaterThan(at('coc', 100) + 3);
      expect(at('coc', 100)).toBeGreaterThan(at('fis', 100) + 3);
    }
  });

  it('has the strong jumpers of the SJ3 list ahead of the weak ones', () => {
    const c = comp('k120', 4);
    const avg = (ids: number[]) => ids.reduce((s, id) => s + c.simulate(id).distanceDm / 10, 0) / ids.length;
    const top = avg([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect(top).toBeGreaterThan(avg([65, 66, 67, 68, 69, 70, 71, 72, 73, 74]) + 20);
    expect(top).toBeGreaterThan(105);
    expect(top).toBeLessThan(130);
  });
});

describe('wind and gate compensation', () => {
  it('measures bigger factors on bigger hills', () => {
    const f = ['k40', 'k90', 'k120', 'k185'].map((id) => measureFactors(hill(id).profile, hill(id).track));
    for (let i = 1; i < f.length; i++) {
      expect(f[i]!.headwind).toBeGreaterThan(f[i - 1]!.headwind);
      expect(f[i]!.tailwind).toBeGreaterThan(f[i - 1]!.tailwind);
      expect(f[i]!.gate).toBeGreaterThan(f[i - 1]!.gate);
    }
  });

  it('takes points for a headwind and a higher gate, adds them for a tailwind and a lower gate', () => {
    const f = { headwind: 5, tailwind: 6, gate: 2 };
    expect(windPoints(1, f, 120)).toBe(-75); // 5 m × 1.5 pts
    expect(windPoints(-1, f, 120)).toBe(90);
    expect(gatePoints(17, 15, f, 120)).toBe(-60);
    expect(gatePoints(13, 15, f, 120)).toBe(60);
    expect(windPoints(0, f, 120)).toBe(0);
  });

  it('evens out most of what wind and gate give', () => {
    const f = hill('k120');
    const c = new Competition({ profile: f.profile, track: f.track, hs: f.def.hs, juryGate: 15 }, { seed: 1 });
    const jump = (gate: number, wind: number) => {
      let dist = 0;
      let adjusted = 0;
      for (let p = 1; p <= 15; p++) {
        const brain = createCpuBrain(p, BASE_DIFFICULTY, 50 + p);
        let j = createModernState(f.profile, f.track, { gate, seed: 50 + p, wind: { mean: wind, sigma: 0, gustRate: 0 } });
        while (j.phase !== 'finished') j = stepModernState(j, { ...NO_INPUT, ...cpuInput(j, brain) });
        const rec = c.score(p, result(j), wind, gate);
        dist += rec.distancePoints;
        adjusted += rec.distancePoints + rec.windPoints + rec.gatePoints;
      }
      return [dist / 15, adjusted / 15] as const;
    };
    const base = jump(15, 0);
    // a lowered gate pays only from 95% of HS on (rules4b.test.ts)
    for (const [gate, wind] of [[19, 0], [15, 1.5], [15, -1.5]] as const) {
      const [d, a] = jump(gate, wind);
      expect(Math.abs(a - base[1])).toBeLessThan(Math.abs(d - base[0]) * 0.5);
    }
  });
});

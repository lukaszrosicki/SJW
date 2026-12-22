// F: the Modern ruleset inside the training session (bar → inrun → take-off → flight → landing → run-out), HUD in real
// units and replays of Modern jumps.
import { beforeAll, describe, expect, it } from 'vitest';
import { fixture, MODERN_HILLS } from '../sim/modern/fixtures';
import { DT, isModern } from '../sim/modern';
import { buildHud } from './hud';
import type { TickInput } from './input';
import { ReplayPlayer } from './replay';
import { TrainingSession, type TrainingHill } from './session';

let hills: TrainingHill[] = [];
beforeAll(() => {
  hills = MODERN_HILLS.map((h) => {
    const f = fixture(h.id, h.params);
    return { def: f.def, profile: f.profile, modernDeg: f.track.takeoffDeg };
  });
});

/** a player at the keyboard: start, take-off ~16 ticks before the edge, hold the sweet spot, telemark near the ground */
function play(s: TrainingSession, maxTicks = 6000): void {
  for (let i = 0; i < maxTicks && s.stage !== 'done'; i++) {
    const j = s.jump;
    const m = isModern(j) ? j.modern : null;
    let event: TickInput['event'] = null;
    let takeoffHeld = false;
    if (s.stage === 'bar') event = 'enter';
    else if (m && m.phase === 'inrun' && m.v > 0) takeoffHeld = (m.sEdge - m.s) / (m.v * DT) <= 16.5 || m.push > 0;
    else if (m && m.phase === 'flight' && m.flightTicks > 1) {
      if (m.landing === 0 && m.flightTicks > 60 && j.heightAboveGround < 10) event = 'telemark';
      else if (m.flightTicks % 3 === 0 && m.pose > 61) event = 'right';
      else if (m.flightTicks % 3 === 0 && m.pose < 50) event = 'left';
    } else if (s.stage === 'outrun' && i % 50 === 0) event = null;
    s.tick({ takeoffHeld, event });
  }
}

describe('F: Modern in the training session', () => {
  it('rejects hills that are not from the FIS generator', () => {
    const plain = { def: hills[0]!.def, profile: hills[0]!.profile };
    expect(() => new TrainingSession([plain], () => 1, null, { ruleset: 'modern' })).toThrow();
  });

  it('a whole jump on every Modern hill: lands near K–HS, run-out ends, HUD in km/h and FIS wind', () => {
    for (let i = 0; i < hills.length; i++) {
      const s = new TrainingSession(hills, () => 1234 + i, null, { ruleset: 'modern' });
      s.selectHill(i);
      expect(isModern(s.jump)).toBe(true);
      const hud0 = buildHud(s);
      expect(hud0.hillName).toBe(hills[i]!.def.name);
      play(s);
      const h = hills[i]!.def;
      const r = s.lastResult;
      expect(s.stage, h.id).toBe('done');
      expect(r?.finished, h.id).toBe(true);
      expect(r!.distanceDm / 10, h.id).toBeGreaterThan(0.75 * h.kr);
      expect(r!.distanceDm / 10, h.id).toBeLessThan(1.1 * h.hs);
      const hud = buildHud(s);
      expect(hud.distance).toBe((r!.distanceDm / 10).toFixed(1));
      // wind on the HUD = FIS m/s of the Modern wind
      expect(Number(hud.wind)).toBeCloseTo(s.jump.wind.value / -10, 5);
    }
  });

  it('HUD speed on the inrun is the REAL km/h (Modern physics v ÷ the hill speedScale × 3.6)', () => {
    const s = new TrainingSession(hills, () => 5, null, { ruleset: 'modern' });
    s.selectHill(2);
    s.tick({ takeoffHeld: false, event: 'enter' });
    for (let i = 0; i < 300 && s.stage !== 'inrun'; i++) s.tick({ takeoffHeld: false, event: null });
    for (let i = 0; i < 120; i++) s.tick({ takeoffHeld: false, event: null });
    const j = s.jump;
    if (!isModern(j)) throw new Error('not modern');
    expect(Number(buildHud(s).speed)).toBeCloseTo((j.modern.v / j.modern.hill.speedScale) * 3.6, 1);
  });

  it('HUD keeps the take-off speed, splits the points and clears them on the next jump', () => {
    const s = new TrainingSession(hills, () => 1234, null, { ruleset: 'modern' });
    expect(buildHud(s)).toMatchObject({ phase: 'bar', takeoffSpeed: '', stylePoints: '', athlete: null, toBeat: null, banner: '' });
    expect(buildHud(s).hillSize).toBe(s.hill.def.hs);
    expect(buildHud(s, { replay: true }).banner).toContain('POWTÓRKA');
    play(s);
    const m = buildHud(s);
    expect(Number(m.takeoffSpeed)).toBeGreaterThan(50);
    expect(Number(m.stylePoints) + Number(m.distancePoints)).toBeCloseTo(Number(m.points), 5);
    s.nextJump();
    expect(buildHud(s).takeoffSpeed).toBe('');
  });

  it('a Modern replay plays back to the same distance and keeps its ruleset', () => {
    const s = new TrainingSession(hills, () => 777, null, { ruleset: 'modern' });
    s.selectHill(3);
    play(s);
    const rep = s.lastReplay!;
    expect(rep.ruleset).toBe('modern');
    const p = new ReplayPlayer(hills, rep).runAll();
    expect(p.ruleset).toBe('modern');
    expect(p.lastResult?.distanceDm).toBe(s.lastResult?.distanceDm);
  });

  it('records of Modern jumps are stored apart from Classic', () => {
    const store = new Map<string, string>();
    const kv = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) };
    const s = new TrainingSession(hills, () => 31, kv, { ruleset: 'modern' });
    s.selectHill(2);
    play(s);
    const keys = [...store.keys()];
    if (s.lastResult?.fall === 0) expect(keys.some((k) => k.startsWith('sj2027.hr.modern.'))).toBe(true);
    expect(keys.some((k) => /^sj2027\.hr\.\d+$/.test(k))).toBe(false);
  });
});

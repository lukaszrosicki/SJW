import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { distanceDm, ground, profileFromMeters, TICKS_PER_SECOND, type HillDefinition } from '../sim';
import { InputQueue, mapKey, type KeyEvent, type TickInput } from './input';
import { MAX_TICKS_PER_FRAME, TICK_MS, TickClock } from './loop';
import { applyOutfit } from './outfit';
import { buildHud, formatNotes } from './hud';
import { lerpView } from './render/renderer';
import { GATE_MAX, GATE_MIN, TrainingSession, type KeyValueStore, type TrainingHill } from './session';

const hillIds = (JSON.parse(readFileSync('src/testdata/hills-v1/index.json', 'utf8')) as { hills: string[] }).hills;
const hills: TrainingHill[] = hillIds.map((id) => {
  const def = JSON.parse(readFileSync(`src/testdata/hills-v1/${id}.json`, 'utf8')) as HillDefinition;
  return { def, profile: profileFromMeters(def) };
});

/** Ticks a clock yields over `seconds` of wall time at a given display refresh rate. */
function ticksOver(hz: number, seconds: number): number {
  const c = new TickClock();
  const dt = 1000 / hz;
  let n = 0;
  for (let i = 0; i < Math.round(hz * seconds); i++) n += c.advance(dt);
  return n;
}

describe('TickClock (fixed 70 Hz, fixes P1)', () => {
  it('gives the same tick count at 60, 120 and 144 Hz', () => {
    for (const hz of [60, 75, 120, 144, 240]) {
      expect(Math.abs(ticksOver(hz, 10) - 10 * TICKS_PER_SECOND)).toBeLessThanOrEqual(1);
    }
  });
  it('drops the backlog after a stall instead of replaying it', () => {
    const c = new TickClock();
    expect(c.advance(60_000)).toBe(MAX_TICKS_PER_FRAME);
    expect(c.advance(TICK_MS)).toBe(1);
  });
  it('ignores non-positive deltas', () => {
    const c = new TickClock();
    expect(c.advance(0)).toBe(0);
    expect(c.advance(-5)).toBe(0);
  });
});

describe('input', () => {
  it('maps the SJ3 keys', () => {
    expect(mapKey('ArrowUp', 'ArrowUp')?.hold).toBe(true);
    expect(mapKey('Space', ' ')?.hold).toBe(true);
    expect(mapKey('ArrowRight', '')?.event).toBe('right');
    expect(mapKey('ArrowLeft', '')?.event).toBe('left');
    expect(mapKey('KeyT', 'T')?.event).toBe('telemark');
    expect(mapKey('KeyR', 'r')?.event).toBe('twoFeet');
    expect(mapKey('Enter', 'Enter')?.event).toBe('enter');
    expect(mapKey('Escape', 'Escape')?.event).toBe('escape');
    expect(mapKey('KeyP', 'p')?.command).toBe('pause');
    expect(mapKey('F5', 'F5')?.command).toBe('newWind');
    expect(mapKey('KeyZ', 'z')).toBeNull();
  });
  it('hands out one event per tick and keeps take-off as a held state', () => {
    const q = new InputQueue();
    q.down('ArrowRight', '');
    q.down('ArrowRight', '');
    q.down('Space', ' ');
    expect(q.take()).toEqual({ takeoffHeld: true, event: 'right' });
    expect(q.take()).toEqual({ takeoffHeld: true, event: 'right' });
    expect(q.take()).toEqual({ takeoffHeld: true, event: null });
    q.up('Space');
    expect(q.take().takeoffHeld).toBe(false);
  });
});

const NONE: TickInput = { takeoffHeld: false, event: null };
const ev = (event: KeyEvent): TickInput => ({ takeoffHeld: false, event });

function memStore(): KeyValueStore & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return { data, getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v) };
}

/** Plays one jump with a simple script; returns ticks used. */
function playJump(s: TrainingSession, opts: { takeoffBefore: number | null; land: 'telemark' | 'twoFeet' | null }): void {
  s.tick(ev('right')); // leave the bar
  let airTicks = 0;
  for (let i = 0; i < 3000 && (s.stage === 'inrun' || s.stage === 'flight'); i++) {
    const j = s.jump;
    let input: TickInput = NONE;
    if (s.stage === 'inrun' && opts.takeoffBefore !== null && j.takeoffTicks === 0 && -j.distX <= opts.takeoffBefore * j.speedX * 0.01) {
      input = { takeoffHeld: true, event: null };
    } else if (s.stage === 'flight') {
      airTicks++;
      if (j.bodyAngle > 61) input = ev('right');
      else if (j.bodyAngle < 50) input = ev('left');
      if (opts.land && j.heightAboveGround <= 20 && airTicks > 100) input = ev(opts.land === 'twoFeet' ? 'twoFeet' : 'telemark');
    }
    s.tick(input);
  }
}

function finish(s: TrainingSession): void {
  for (let i = 0; i < 1000 && s.stage === 'outrun'; i++) s.tick(NONE);
}

describe('TrainingSession', () => {
  const seeds = (() => {
    let n = 1;
    return () => n++ * 7919;
  })();

  it('loads all 20 hills and every one can be jumped to a result', () => {
    expect(hills.length).toBe(20);
    for (let i = 0; i < hills.length; i++) {
      const s = new TrainingSession(hills, seeds, null);
      s.selectHill(i);
      playJump(s, { takeoffBefore: 17, land: 'twoFeet' });
      expect(s.stage, hills[i]?.def.name).toBe('outrun');
      expect(s.lastResult?.finished).toBe(true);
      expect(s.lastResult?.distanceDm).toBeGreaterThan(0);
      finish(s);
      expect(s.stage).toBe('done');
    }
  });

  it('a perfect jump on Kuopio lands near K', () => {
    const i = hills.findIndex((h) => h.def.name.toLowerCase().includes('kuopio'));
    const kr = hills[i]?.def.kr ?? 0;
    const dists: number[] = [];
    for (let n = 0; n < 8; n++) {
      const s = new TrainingSession(hills, seeds, null);
      s.selectHill(i);
      playJump(s, { takeoffBefore: 17, land: 'twoFeet' });
      dists.push((s.lastResult?.distanceDm ?? 0) / 10);
    }
    const mean = dists.reduce((a, b) => a + b, 0) / dists.length;
    expect(mean).toBeGreaterThan(kr * 0.9);
    expect(mean).toBeLessThan(kr * 1.15);
  });

  it('the bar: idle animation plays, training has no time limit and the light never blinks', () => {
    const s = new TrainingSession(hills, seeds, null);
    s.tick(ev('up'));
    expect(s.view.jumperFrame).toBe(169); // bar sequence 1000
    for (let i = 0; i < 150; i++) s.tick(NONE);
    expect(s.stage).toBe('bar'); // the sequence ended by itself
    expect(s.view.jumperFrame).toBe(164);
    for (let i = 0; i < 1500; i++) s.tick(NONE);
    expect(s.stage).toBe('bar'); // SJ3: laskuri only counts if not treeni
    expect(s.jump.disqualified).toBe(false);
    expect(buildHud(s).light).toBe('red');
  });

  it('start is deferred until the idle animation is back at frame 164 (SJ3: until Out and JumperAnim=164)', () => {
    const s = new TrainingSession(hills, seeds, null);
    s.tick(ev('left')); // sequence 2000, frame 173 at once
    expect(s.view.jumperFrame).not.toBe(164);
    s.tick(ev('right'));
    expect(s.stage).toBe('bar');
    let ticks = 0;
    while (s.stage === 'bar' && ticks < 500) {
      s.tick(NONE);
      ticks++;
    }
    expect(s.stage).toBe('inrun');
    expect(ticks).toBeGreaterThan(50); // waited for the animation (about 83 ticks)
    expect(ticks).toBeLessThan(120);
    // without an animation the start is immediate
    const s2 = new TrainingSession(hills, seeds, null);
    s2.tick(ev('enter'));
    expect(s2.stage).toBe('inrun');
  });

  it('is deterministic: same seed and inputs give the same result', () => {
    const run = (): number | undefined => {
      const s = new TrainingSession(hills, () => 4242, null);
      playJump(s, { takeoffBefore: 14, land: 'telemark' });
      finish(s);
      return s.lastResult?.score?.total;
    };
    expect(run()).toBe(run());
  });

  it('gate is clamped to 1..30 and changes the inrun speed limit', () => {
    const s = new TrainingSession(hills, seeds, null);
    s.setGate(99);
    expect(s.gate).toBe(GATE_MAX);
    s.setGate(-3);
    expect(s.gate).toBe(GATE_MIN);
    expect(s.jump.maxSpeed).toBe(s.hill.profile.vxfinal + (GATE_MIN - 15));
  });

  it('config commands are ignored while airborne', () => {
    const s = new TrainingSession(hills, seeds, null);
    s.tick(ev('right'));
    expect(s.stage).toBe('inrun');
    s.setGate(5);
    s.selectHill(3);
    expect(s.gate).toBe(15);
    expect(s.hillIndex).toBe(0);
  });

  it('keeps the session best and stores the hill record (clean landings only)', () => {
    const store = memStore();
    const s = new TrainingSession(hills, seeds, store);
    expect(s.hillRecord).toBe(0);
    playJump(s, { takeoffBefore: 17, land: 'twoFeet' });
    const fell = (s.lastResult?.fall ?? 0) > 0;
    expect(s.sessionBest).not.toBeNull();
    if (fell) {
      expect(store.data.size).toBe(0);
    } else {
      expect(s.hillRecord).toBe(s.lastResult?.distanceDm);
      expect(store.data.get(`sj2027.hr.${s.hillIndex + 1}`)).toBe(String(s.hillRecord));
    }
    // a new session reads the record back
    const s2 = new TrainingSession(hills, seeds, store);
    expect(s2.hillRecord).toBe(s.hillRecord);
  });

  it('dev panel: a forced wind is constant, in FIS sign (+ = headwind, value = −m/s·10), and a jump in it sets no record', () => {
    const store = memStore();
    const s = new TrainingSession(hills, seeds, store);
    expect(s.testWind).toBe(false);
    s.setTestWind({ ms: 3, gusts: true });
    expect(s.testWind).toBe(true);
    expect(s.jump.wind.value).toBe(-30);
    expect(s.jump.wind).toMatchObject({ gustiness: 0, rangeMin: 180, rangeMax: 180 });
    s.setTestWind({ ms: -4.2, gusts: true });
    expect(s.jump.wind).toMatchObject({ value: 42, rangeMin: 0, rangeMax: 0 });
    s.setTestWind({ ms: 9, gusts: true }); // clamped to ±5 m/s
    expect(s.jump.wind.value).toBe(-50);
    s.setTestWind({ ms: 2, gusts: true });
    playJump(s, { takeoffBefore: 17, land: 'twoFeet' });
    expect(s.jump.wind.value).toBe(-20); // nothing drifted during the whole jump
    expect(s.lastResult?.finished).toBe(true);
    expect(s.sessionBest).toBeNull();
    expect(s.hillRecord).toBe(0);
    expect(store.data.size).toBe(0);
    s.restartJump(false);
    expect(s.jump.wind.value).toBe(-20); // same seed, same forced wind
    // random wind without gusts: the seed's own strength, a frozen angle
    s.setTestWind({ ms: null, gusts: false });
    expect(s.jump.wind.gustiness).toBe(0);
    expect(s.jump.wind.rangeMin).toBe(s.jump.wind.rangeMax);
    // back to the plain seeded wind: records count again
    s.setTestWind({ ms: null, gusts: true });
    expect(s.testWind).toBe(false);
    playJump(s, { takeoffBefore: 17, land: 'twoFeet' });
    expect(s.sessionBest).not.toBeNull();
  });

  it('shows the marks after a delay in the run-out, and at the end', () => {
    const s = new TrainingSession(hills, seeds, null);
    playJump(s, { takeoffBefore: 17, land: 'twoFeet' });
    expect(s.stage).toBe('outrun');
    expect(s.notesVisible).toBe(false);
    finish(s);
    expect(s.notesVisible).toBe(true);
  });

  it('Esc abandons the jump and returns to the bar', () => {
    const s = new TrainingSession(hills, seeds, null);
    s.tick(ev('right'));
    s.tick(ev('escape'));
    expect(s.stage).toBe('bar');
    expect(s.jump.phase).toBe('onBar');
  });
});

describe('HUD model', () => {
  it('greys out the lowest and highest mark', () => {
    const n = formatNotes([170, 185, 180, 190, 175]);
    expect(n.map((x) => x.dropped)).toEqual([true, false, false, true, false]);
    expect(n[3]?.text).toBe('19.0');
    expect(formatNotes([180, 180, 180, 180, 180]).filter((x) => x.dropped).length).toBe(2);
  });
  it('shows wind in FIS sign: sim value +20 (tailwind) is −2.0 m/s, value −20 (headwind) is +2.0', () => {
    const s = new TrainingSession(hills, seeds2, null);
    s.jump = { ...s.jump, wind: { ...s.jump.wind, value: 20 } };
    expect(buildHud(s).wind).toBe('-2.0');
    expect(buildHud(s).windValue).toBe(-2);
    s.jump = { ...s.jump, wind: { ...s.jump.wind, value: -20 } };
    expect(buildHud(s).wind).toBe('+2.0');
    s.jump = { ...s.jump, wind: { ...s.jump.wind, value: 0 } };
    expect(buildHud(s).wind).toBe('0.0');
  });
  it('shows wind, light and the final result', () => {
    const s = new TrainingSession(hills, seeds2, null);
    expect(buildHud(s).light).toBe('red');
    expect(buildHud(s).notes).toBeNull();
    playJump(s, { takeoffBefore: 17, land: 'twoFeet' });
    finish(s);
    const m = buildHud(s);
    expect(m.light).toBe('green');
    expect(m.notes?.length).toBe(5);
    expect(m.distance).not.toBe('');
    expect(m.points).not.toBe('');
  });
});

describe('render interpolation', () => {
  const v = (x: number, y: number, split = false) => ({ x, y, jumperFrame: 1, skiFrame: 1, split, bodyX: x, bodyY: y });
  it('mixes positions, keeps the current frame, and cuts on big jumps', () => {
    expect(lerpView(v(10, 20), v(12, 24), 0.5)).toMatchObject({ x: 11, y: 22, bodyX: 11 });
    expect(lerpView(v(10, 20), v(12, 24), 5).x).toBe(12);
    expect(lerpView(null, v(12, 24), 0.5).x).toBe(12);
    expect(lerpView(v(0, 0), v(100, 0), 0.5).x).toBe(100);
    expect(lerpView(v(10, 20), v(11, 20, true), 0.5).x).toBe(11);
  });
});

describe('outfit', () => {
  it('LoadSuit(0)/LoadSkis(0): violet suit shades, yellow skis', () => {
    const pal = applyOutfit(new Uint8Array(768));
    expect([...pal.slice(215 * 3, 215 * 3 + 3)]).toEqual([53, 17, 53]);
    expect([...pal.slice(218 * 3, 218 * 3 + 3)]).toEqual([33, 11, 33]);
    expect([...pal.slice(231 * 3, 231 * 3 + 3)]).toEqual([63, 63, 32]);
  });
});

const seeds2 = (() => {
  let n = 3;
  return () => n++ * 104729;
})();

describe('K3 fixes: skis on the bar, spit, record flag', () => {
  it('skis lie along the inrun on the bar (SuksiLaskussa(MakiKulma))', () => {
    for (const h of hills) {
      const s = new TrainingSession([h], seeds2, null);
      expect(s.view.skiFrame, h.def.name).toBeGreaterThan(71);
    }
  });
  it('key 3000 spits: a particle appears, flies right and ends at the ground', () => {
    const s = new TrainingSession(hills, seeds2, null);
    s.tick(ev('telemark'));
    let seen = 0;
    let lastX = 0;
    for (let i = 0; i < 400 && s.stage === 'bar'; i++) {
      s.tick(NONE);
      if (s.view.spit) {
        seen++;
        expect(s.view.spit.x).toBeGreaterThanOrEqual(lastX);
        lastX = s.view.spit.x;
      }
    }
    expect(seen).toBeGreaterThan(20);
    expect(s.view.spit).toBeNull();
    expect(s.view.jumperFrame).toBe(164);
  });
  it('the record flag stands where the record lands, and only once a record exists', () => {
    const store = memStore();
    const s = new TrainingSession(hills, seeds2, store);
    expect(s.recordFlag).toBeNull();
    store.setItem('sj2027.hr.1', '1200');
    const s2 = new TrainingSession(hills, seeds2, store);
    const f = s2.recordFlag!;
    const h = s2.hill.profile;
    expect(f).not.toBeNull();
    expect(f.y).toBe(ground(h, f.x) - 9);
    expect(distanceDm(h, f.x - h.takeoffEdgeX - 1, ground(h, f.x))).toBeGreaterThanOrEqual(1200);
    expect(distanceDm(h, f.x - 1 - h.takeoffEdgeX - 1, ground(h, f.x - 1))).toBeLessThan(1200);
  });
});

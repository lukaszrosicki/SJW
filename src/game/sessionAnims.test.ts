// Step D: render state of the HD-only animations kept by the session (knee slapping, far-landing crouch, braking, skis off,
// joy variant). None of it may change the result of a jump.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { hillWidth, profileFromMeters, type HillDefinition } from '../sim';
import type { KeyEvent, TickInput } from './input';
import { playScriptedJump } from './scripted';
import { BRAKE_MARGIN, DEEP_LANDING_TICKS, KNEES_PERIOD, KNEES_SLAPS, TrainingSession, joyReps, joyVariant, uphill, type TrainingHill } from './session';

const ids = (JSON.parse(readFileSync('src/testdata/hills-v1/index.json', 'utf8')) as { hills: string[] }).hills;
const hills: TrainingHill[] = ids.map((id) => {
  const def = JSON.parse(readFileSync(`src/testdata/hills-v1/${id}.json`, 'utf8')) as HillDefinition;
  return { def, profile: profileFromMeters(def) };
});
const NONE: TickInput = { takeoffHeld: false, event: null };
const ev = (event: KeyEvent): TickInput => ({ takeoffHeld: false, event });

describe('session: HD animation state (step D)', () => {
  it('knee slapping (R on the bar) plays its slaps and holds the start until it ends', () => {
    const s = new TrainingSession(hills, () => 11, null);
    s.tick(ev('twoFeet'));
    expect(s.view.extra?.knees).toBe(0);
    expect(s.view.jumperFrame).toBe(164); // the classic set keeps the seated frame
    s.tick(ev('right'));
    let ticks = 1;
    while (s.stage === 'bar' && ticks < 500) {
      s.tick(NONE);
      ticks++;
    }
    expect(s.stage).toBe('inrun');
    expect(ticks).toBeGreaterThanOrEqual(KNEES_PERIOD * KNEES_SLAPS - 1);
    expect(s.view.extra).toBeUndefined();
  });

  it('a clean landing brakes to a stop before the end of the hill, then the skis come off; the result is untouched', () => {
    const s = new TrainingSession(hills, () => 1954, null);
    playScriptedJump(s);
    const res = s.lastResult;
    let braked = 0;
    for (let i = 0; i < 2000 && s.stage === 'outrun'; i++) {
      s.tick(NONE);
      if (s.view.extra?.brake) braked++;
    }
    expect(s.stage).toBe('done');
    expect(braked).toBeGreaterThan(20);
    const x = s.view.x;
    expect(x).toBeLessThan(hillWidth(s.hill.profile) - 30 - BRAKE_MARGIN + 1);
    let off = -1;
    for (let i = 0; i < 400; i++) {
      s.tick(NONE);
      off = s.view.extra?.skisOff ?? -1;
    }
    expect(off).toBeGreaterThan(100);
    expect(s.view.x).toBe(x); // standing still
    expect(s.lastResult).toEqual(res);
    s.tick(ev('enter'));
    expect(s.stage).toBe('bar');
  });

  it('a long landing starts with the deep crouch; a short one does not', () => {
    const deepTicks = (takeoffBefore: number) => {
      const s = new TrainingSession(hills, () => 1954, null);
      playScriptedJump(s, { takeoffBefore, land: 'twoFeet' });
      let n = 0;
      for (let i = 0; i < 60; i++) {
        s.tick(NONE);
        if (s.view.extra?.deep !== undefined) n++;
      }
      return { n, fall: s.lastResult?.fall };
    };
    const far = deepTicks(17);
    expect(far.fall).toBe(0);
    expect(far.n).toBe(DEEP_LANDING_TICKS - 1);
    expect(deepTicks(6).n).toBe(0);
  });

  it('an ordinary landing brakes standing (no crouch) and still stops; the crouch is kept for far landings and uphill', () => {
    const s = new TrainingSession(hills, () => 1954, null);
    playScriptedJump(s, { takeoffBefore: 6, land: 'twoFeet' }); // short jump, not far
    let crouch = 0;
    for (let i = 0; i < 2000 && s.stage === 'outrun'; i++) {
      s.tick(NONE);
      if (s.view.extra?.brake) crouch++;
    }
    expect(s.lastResult?.fall).toBe(0);
    expect(s.stage).toBe('done');
    expect(crouch).toBe(0);
    const climb = { groundY: Int16Array.from({ length: 100 }, (_, x) => 300 - x) };
    const flat = { groundY: new Int16Array(100).fill(300) };
    expect(uphill(climb as never, 50)).toBe(true);
    expect(uphill(flat as never, 50)).toBe(false);
  });

  it('the joy variant comes from the seed (a replay looks the same) and all three occur', () => {
    expect(joyVariant(1234)).toBe(joyVariant(1234));
    const seen = new Set<number>();
    for (let seed = 1; seed < 40; seed++) seen.add(joyVariant(seed));
    expect([...seen].sort()).toEqual([0, 1, 2]);
    const reps = new Set<number>();
    for (let seed = 1; seed < 40; seed++) reps.add(joyReps(seed));
    expect([...reps].sort()).toEqual([1, 2]);
  });
});

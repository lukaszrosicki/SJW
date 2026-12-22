import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { profileFromMeters, type HillDefinition } from '../sim';
import { decodeInputs, encodeInputs, parseReplay, ReplayPlayer } from './replay';
import type { TickInput } from './input';
import { finishOutrun, playScriptedJump } from './scripted';
import { TrainingSession, type KeyValueStore, type TrainingHill } from './session';

const ids = (JSON.parse(readFileSync('src/testdata/hills-v1/index.json', 'utf8')) as { hills: string[] }).hills;
const hills: TrainingHill[] = ids.map((id) => {
  const def = JSON.parse(readFileSync(`src/testdata/hills-v1/${id}.json`, 'utf8')) as HillDefinition;
  return { def, profile: profileFromMeters(def) };
});
const NONE: TickInput = { takeoffHeld: false, event: null };

describe('replay input encoding', () => {
  it('RLE round-trips every event and the held flag', () => {
    const events = [null, 'right', 'left', 'up', 'telemark', 'twoFeet', 'enter', 'escape'] as const;
    const ticks: TickInput[] = [];
    for (const event of events) for (const takeoffHeld of [false, true]) for (let n = 0; n < 3; n++) ticks.push({ takeoffHeld, event });
    const runs = encodeInputs(ticks);
    expect(runs.length).toBe(16);
    expect(decodeInputs(runs)).toEqual(ticks);
  });
  it('rejects unknown files and hills', () => {
    expect(() => parseReplay({ version: 99 })).toThrow();
    expect(() => new ReplayPlayer(hills, { version: 1, seed: 1, hillId: 'nowhere', gate: 15, ticks: 0, inputs: [] })).toThrow();
  });
});

describe('replay reproduces the jump tick by tick (K4 "Gotowe gdy")', () => {
  it.each([
    ['kuopio', 15, 11],
    ['planica', 22, 12],
    ['otep', 5, 13],
    ['holmenkollen', 15, 14],
  ])('%s, gate %i, seed %i: same views, distance and marks as the live game', (id, gate, seed) => {
    const index = hills.findIndex((h) => h.def.id === id);
    const views: string[] = [];
    const live = new TrainingSession(hills, () => seed, null);
    live.selectHill(index);
    live.setGate(gate);
    // record the view after every tick
    const tick = live.tick.bind(live);
    live.tick = (i: TickInput): void => {
      tick(i);
      views.push(JSON.stringify(live.view));
    };
    playScriptedJump(live);
    finishOutrun(live);
    const replay = live.lastReplay!;
    expect(replay).not.toBeNull();
    expect(replay.hillId).toBe(id);

    const p = new ReplayPlayer(hills, JSON.parse(JSON.stringify(replay)) as typeof replay); // through JSON, like a file
    let n = 0;
    while (!p.finished) {
      p.tick();
      expect(JSON.stringify(p.session.view), `tick ${n}`).toBe(views[n]);
      n++;
    }
    expect(n).toBe(replay.ticks);
    expect(p.session.lastResult?.distanceDm).toBe(live.lastResult?.distanceDm);
    expect(p.session.lastResult?.score).toEqual(live.lastResult?.score);
    expect(p.session.lastResult?.fall).toBe(live.lastResult?.fall);
  });

  it('records the last landed jump only; an aborted jump (Esc) does not replace it', () => {
    const live = new TrainingSession(hills, () => 5, null);
    expect(live.lastReplay).toBeNull();
    playScriptedJump(live);
    finishOutrun(live);
    const first = JSON.stringify(live.lastReplay);
    live.tick({ takeoffHeld: false, event: 'enter' }); // next jump
    live.tick({ takeoffHeld: false, event: 'right' });
    for (let i = 0; i < 30; i++) live.tick(NONE);
    live.tick({ takeoffHeld: false, event: 'escape' });
    expect(JSON.stringify(live.lastReplay)).toBe(first);
  });

  it('a replay does not write hill records', () => {
    const data = new Map<string, string>();
    const store: KeyValueStore = { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v) };
    const live = new TrainingSession(hills, () => 21, null);
    playScriptedJump(live);
    finishOutrun(live);
    new ReplayPlayer(hills, live.lastReplay!, store).runAll();
    expect(data.size).toBe(0);
  });
});

describe('src/testdata/replays/reference-kuopio.json', () => {
  it('is a clean jump of about K on Kuopio (gate 15) and replays identically', () => {
    const r = parseReplay(JSON.parse(readFileSync('src/testdata/replays/reference-kuopio.json', 'utf8')));
    expect([r.hillId, r.gate]).toEqual(['kuopio', 15]);
    const s = new ReplayPlayer(hills, r).runAll();
    expect(s.lastResult?.fall).toBe(0);
    expect(Math.abs((s.lastResult?.distanceDm ?? 0) / 10 - 120)).toBeLessThanOrEqual(2);
    expect(s.lastResult?.distanceDm).toBe(1215); // record again (TrainingSession + playScriptedJump) if physics changes on purpose
    expect(s.stage).toBe('done');
  });
});

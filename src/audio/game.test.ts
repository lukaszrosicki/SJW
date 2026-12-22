// The sound of whole jumps (a real training session, no Web Audio) and the settings that decide what plays.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { profileFromMeters, type HillDefinition } from '../sim';
import { finishOutrun, playScriptedJump, type ScriptOptions } from '../game/scripted';
import { TrainingSession, type TrainingHill } from '../game/session';
import { SLOTS } from './catalogue';
import { SoundDirector, snapshotOf, type SoundFrame } from './director';
import { parseSoundPrefs } from './gameSound';
import {
  DEFAULT_SLOTS, choiceIn, normalizeAttendance, normalizeHillSound, parseSoundsFile, sceneSlots, slotSettings, soundScene, type SlotSettings,
} from './settings';

const ids = (JSON.parse(readFileSync('src/testdata/hills-v1/index.json', 'utf8')) as { hills: string[] }).hills;
const hills: TrainingHill[] = ids.map((id) => {
  const def = JSON.parse(readFileSync(`src/testdata/hills-v1/${id}.json`, 'utf8')) as HillDefinition;
  return { def, profile: profileFromMeters(def) };
});

/** plays a jump and lets the director look after every tick */
function listen(s: TrainingSession, director: SoundDirector, play: () => void): SoundFrame[] {
  const frames: SoundFrame[] = [];
  const tick = s.tick.bind(s);
  s.tick = (i) => {
    tick(i);
    frames.push(director.step(snapshotOf(s)));
  };
  play();
  s.tick = tick;
  return frames;
}
const shotsOf = (frames: SoundFrame[]): string[] => frames.flatMap((f) => f.shots.map((x) => x.role));

function jump(script?: ScriptOptions): { s: TrainingSession; director: SoundDirector; frames: SoundFrame[] } {
  let seed = 11;
  const s = new TrainingSession(hills, () => seed++, null);
  const director = new SoundDirector();
  director.step(snapshotOf(s));
  const frames = listen(s, director, () => {
    playScriptedJump(s, script);
    finishOutrun(s);
  });
  return { s, director, frames };
}

describe('the sound of a jump', () => {
  it('take-off, landing and the stands, once each and in that order', () => {
    const { s, frames } = jump();
    const shots = shotsOf(frames);
    const fell = s.lastResult!.fall !== 0;
    expect(shots).toEqual(['takeoff', fell ? 'fall' : 'landing', expect.stringMatching(/^cheer\./)]);
  });

  it('no landing choice means a fall: the fall and the groan, no run-out sound', () => {
    const { frames } = jump({ takeoffBefore: 17, land: null });
    expect(shotsOf(frames)).toEqual(['takeoff', 'fall', 'cheer.fall']);
    const landed = frames.findIndex((f) => f.shots.some((x) => x.role === 'fall'));
    expect(frames.slice(landed).every((f) => f.loops.outrun.gain === 0)).toBe(true);
  });

  it('the ride loops follow the stage and the speed (km/h like the HUD)', () => {
    let seed = 11;
    const s = new TrainingSession(hills, () => seed++, null);
    const director = new SoundDirector();
    director.step(snapshotOf(s));
    let fastest = 0;
    const tick = s.tick.bind(s);
    s.tick = (i) => {
      tick(i);
      const snap = snapshotOf(s);
      if (snap.stage === 'inrun') fastest = Math.max(fastest, snap.kmh);
      const f = director.step(snap);
      if (snap.stage !== 'inrun') expect(f.loops.inrun.gain).toBe(0);
      if (snap.stage !== 'flight') expect(f.loops.flight.gain).toBe(0);
    };
    playScriptedJump(s);
    expect(fastest).toBeGreaterThan(60);
    expect(fastest).toBeLessThan(120);
  });

  it('back on the bar: the signal, and what still rings is cut', () => {
    const { s, director } = jump();
    const frames = listen(s, director, () => {
      s.nextJump();
      for (let i = 0; i < 5; i++) s.tick({ takeoffHeld: false, event: null });
    });
    expect(shotsOf(frames)).toEqual(['signal']);
    expect(frames.filter((f) => f.cut)).toHaveLength(1);
  });

  it('the first look says nothing', () => {
    const s = new TrainingSession(hills, () => 1, null);
    expect(new SoundDirector().step(snapshotOf(s)).shots).toEqual([]);
  });
});

describe('sound settings', () => {
  it('every slot has a default, and the shared file in the repository reads', () => {
    expect(Object.keys(DEFAULT_SLOTS).sort()).toEqual(SLOTS.map((s) => s.id).sort());
    const file = parseSoundsFile(JSON.parse(readFileSync('public/sounds/sounds.json', 'utf8')));
    expect(file.version).toBe(1);
  });

  it('the hill beats the shared file, which beats the default', () => {
    const shared = { signal: { pick: 'a' as const, volume: 1 } };
    const hill = { signal: { pick: 'off' as const, volume: 1 } };
    expect(slotSettings('signal', {}).settings).toEqual(DEFAULT_SLOTS.signal);
    expect(slotSettings('signal', shared)).toEqual({ settings: shared.signal, source: 'shared' });
    expect(slotSettings('signal', shared, hill)).toEqual({ settings: hill.signal, source: 'hill' });
  });

  it('a variant for season and weather beats the season, which beats the weather', () => {
    const s: SlotSettings = {
      pick: 'a', volume: 1,
      variants: [
        { pick: 'b', volume: 0.1, weather: 'night' },
        { pick: 'b', volume: 0.2, season: 'summer' },
        { pick: 'b', volume: 0.3, season: 'summer', weather: 'night' },
      ],
    };
    expect(choiceIn(s, 'day').volume).toBe(1);
    expect(choiceIn(s, 'night').volume).toBe(0.1);
    expect(choiceIn(s, 'summer-day').volume).toBe(0.2);
    expect(choiceIn(s, 'summer-night').volume).toBe(0.3);
  });

  it('broken entries of a file are dropped, volumes clamped, odd file names refused', () => {
    const f = parseSoundsFile({
      slots: {
        signal: { pick: 'file', volume: 9, file: '../x.ogg', variants: [{ pick: 'a' }, { pick: 'zz', season: 'summer' }, { pick: 'b', season: 'summer' }] },
        flight: { pick: 'loud' },
        nonsense: { pick: 'a' },
      },
    });
    expect(f.slots).toEqual({ signal: { pick: 'file', volume: 2, variants: [{ pick: 'b', volume: 1, season: 'summer' }] } });
    expect(normalizeHillSound({ inrun: 'sand', precip: 'rain' })).toEqual({ precip: 'rain' });
    expect(normalizeAttendance('crowded')).toBe('empty');
  });

  it('the scene follows the season, the hill and what the game draws; the test jump forces it', () => {
    expect(soundScene(undefined, 'day', false)).toEqual({ attendance: 'empty', inrun: 'ice', landing: 'snow', precip: 'none' });
    expect(soundScene(undefined, 'summer-day', true)).toEqual({ attendance: 'empty', inrun: 'summer', landing: 'matting', precip: 'rain' });
    expect(soundScene({ attendance: 'full', sound: { inrun: 'snow' } }, 'night', true)).toEqual({ attendance: 'full', inrun: 'snow', landing: 'snow', precip: 'snow' });
    expect(soundScene({ attendance: 'full' }, 'day', false, { attendance: 'few', precip: 'rain' })).toMatchObject({ attendance: 'few', precip: 'rain' });
  });

  it('empty stands have no background and no reactions', () => {
    const empty = sceneSlots(soundScene(undefined, 'day', false));
    expect(empty.bed).toBeUndefined();
    expect(empty['cheer.good']).toBeUndefined();
    const full = sceneSlots(soundScene({ attendance: 'full' }, 'day', false));
    expect(full.bed).toBe('crowd.full');
    expect(full['cheer.record']).toBe('cheer.record');
    expect(full.precip).toBeUndefined();
  });

  it('the player preference survives nonsense', () => {
    expect(parseSoundPrefs(null)).toEqual({ muted: false, volume: 0.8 });
    expect(parseSoundPrefs('{"muted":true,"volume":0.3}')).toEqual({ muted: true, volume: 0.3 });
    expect(parseSoundPrefs('{"volume":7}')).toEqual({ muted: false, volume: 0.8 });
  });
});

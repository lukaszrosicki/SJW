import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { challengeIn, packChallenge, readChallenge, sameHere, verdict, type Challenge } from './challenge';
import { buildPackHill, parsePackConfig } from './pack';
import { DEFAULT_LOOK } from './render/jumper/wardrobe';
import { serializeLook } from './render/jumper/look';
import { finishOutrun, playScriptedJump } from './scripted';
import { TrainingSession, type TrainingHill } from './session';

const read = (p: string): string => readFileSync(p, 'utf8');
const hills: TrainingHill[] = ['engelberg', 'planica'].map((id) => {
  const c = parsePackConfig(JSON.parse(read(`public/hills/pack/${id}.json`)));
  return buildPackHill(c, read(c.profile)).hill;
});
const NONE = { takeoffHeld: false, event: null };

/** a jump after `wait` ticks on the bar */
function jump(hill: number, seed: number, wait: number): Challenge {
  const s = new TrainingSession(hills, () => seed, null, { ruleset: 'modern' });
  s.selectHill(hill);
  s.stillBar = true;
  for (let i = 0; i < wait; i++) s.tick(NONE);
  playScriptedJump(s);
  finishOutrun(s);
  const r = s.lastResult!;
  return {
    replay: s.lastReplay!, season: 'winter', time: 'day', precip: 1, name: 'Żaneta Łąka', country: 'POL', look: serializeLook(DEFAULT_LOOK),
    distanceDm: r.distanceDm, points: r.score!.total, tries: 2,
  };
}

it('a jump goes through a link and comes out the same', () => {
  for (const hill of [0, 1]) {
    const c = jump(hill, 77 + hill, 400);
    const text = packChallenge(c);
    expect(text).toMatch(/^[\w.-]+$/);
    expect(text.length).toBeLessThan(700);
    expect(challengeIn(`#w=${text}`)).toEqual(c);
    expect(sameHere(hills, c)).toBe(true);
    expect(sameHere(hills, { ...c, distanceDm: c.distanceDm + 5 })).toBe(false);
  }
});

it('the wind does not depend on how long one waits on the bar', () => {
  const [a, b] = [jump(0, 5, 0), jump(0, 5, 900)];
  expect([b.distanceDm, b.points]).toEqual([a.distanceDm, a.points]);
});

it('a damaged or foreign link is refused, never thrown', () => {
  const text = packChallenge(jump(0, 9, 0));
  for (const bad of ['', '.', 'abc', text.slice(5), `${text}.x`, text.split('.')[0]!, 'x'.repeat(20000)]) expect(readChallenge(bad), bad.slice(0, 20)).toBeNull();
  expect(challengeIn('#cos=1')).toBeNull();
  expect(challengeIn('#w=zzz')).toBe('bad');
});

it('says who won', () => {
  const c = jump(0, 9, 0);
  expect(verdict(c.points + 15, c)).toBe('Wygrana o 1,5 pkt!');
  expect(verdict(c.points - 32, c)).toBe('Zabrakło 3,2 pkt.');
});

// Failed take-off in the picture (SJ3: ssuunta/kulmas, PonnAnim): late = ski tips up (84–90), early = tips down (72–77),
// perfect / none = flat (71); a take-off pressed very early shows the flight pose 112 still on the table.
import { beforeAll, describe, expect, it } from 'vitest';
import { fixture, MODERN_HILLS } from '../sim/modern/fixtures';
import { isModern } from '../sim/modern';
import type { KeyEvent, TickInput } from './input';
import { TrainingSession, type TrainingHill } from './session';

let hills: TrainingHill[] = [];
beforeAll(() => {
  const f = MODERN_HILLS.filter((h) => h.id === 'k90').map((h) => fixture(h.id, h.params));
  hills = f.map((x) => ({ def: x.def, profile: x.profile, modernDeg: x.track.takeoffDeg }));
});

interface Trace {
  /** ski frames of the flight ticks (high above the ground) */
  skis: number[];
  /** body frames drawn on the inrun after the take-off press */
  rampBody: number[];
  /** Modern press count and continuous take-off ticks */
  push: number;
  k: number;
}

/** plays the jump up to `ticks` flight ticks; take-off `before` ticks before the edge (null = never) */
function play(before: number | null, ticks = 40): Trace {
  const s = new TrainingSession(hills, () => 7, null, { ruleset: 'modern' });
  s.setTestWind({ ms: 0, gusts: false });
  const ev = (event: KeyEvent | null, takeoffHeld = false): TickInput => ({ takeoffHeld, event });
  s.tick(ev('right'));
  const t: Trace = { skis: [], rampBody: [], push: 0, k: 0 };
  for (let i = 0; i < 3000 && t.skis.length < ticks && s.stage !== 'outrun'; i++) {
    const j = s.jump;
    const press = s.stage === 'inrun' && before !== null && j.takeoffTicks === 0 && -j.distX <= before * j.speedX * 0.01;
    s.tick(ev(null, press));
    if (s.stage === 'inrun' && s.jump.takeoffTicks > 0) t.rampBody.push(s.view.jumperFrame);
    if (s.stage === 'flight') t.skis.push(s.view.skiFrame);
  }
  const j = s.jump;
  if (isModern(j)) {
    t.push = j.modern.takeoffPush;
    t.k = j.modern.takeoffTicks;
  }
  return t;
}

const inRange = (lo: number, hi: number) => (n: number) => n >= lo && n <= hi;

describe('failed take-off visuals (SJ3 ski wobble, Modern)', () => {
  it('late take-off: ski tips up, then back to flat', () => {
    const { skis } = play(6, 200);
    expect(skis[0]).toBe(71);
    expect(skis.slice(1, 6).every(inRange(84, 90))).toBe(true);
    expect(skis.slice(6).filter((n) => n < 84)[0]).toBe(71); // back down to flat (before the slope frames near the ground)
  });

  it('early take-off: ski tips down', () => {
    const { skis } = play(22);
    expect(skis[0]).toBe(71);
    expect(skis.slice(1, 6).every(inRange(72, 77))).toBe(true);
  });

  it('perfect and missing take-off: flat skis', () => {
    const perfect = play(17); // the script presses ~1 tick later than asked: k ≈ 15.9
    expect(Math.abs(perfect.k - 16)).toBeLessThanOrEqual(1);
    expect(perfect.skis.every((n) => n === 71)).toBe(true);
    expect(play(null).skis.every((n) => n === 71)).toBe(true);
  });

  it('very early take-off: flight pose 112 already on the table', () => {
    const early = play(32).rampBody;
    expect(early.at(-1)).toBe(112);
    expect(early.slice(0, 4)).toEqual([117, 117, 117, 117]);
    expect(play(17).rampBody).not.toContain(112);
  });
});

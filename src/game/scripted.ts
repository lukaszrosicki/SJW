// A simple autopilot ("script idealny" of the sim tests): leaves the bar, takes off a fixed distance before the edge,
// holds the body angle in a band and lands. Used by the tests and the benchmark.
import type { KeyEvent, TickInput } from './input';
import type { TrainingSession } from './session';

const NONE: TickInput = { takeoffHeld: false, event: null };
const ev = (event: KeyEvent): TickInput => ({ takeoffHeld: false, event });

export interface ScriptOptions {
  /** take-off this many ticks before the edge (null = never) */
  takeoffBefore: number | null;
  land: 'telemark' | 'twoFeet' | null;
}

export const IDEAL_SCRIPT: ScriptOptions = { takeoffBefore: 17, land: 'twoFeet' };

/** Plays the jump from the bar until the landing (stage 'outrun'). */
export function playScriptedJump(s: TrainingSession, opts: ScriptOptions = IDEAL_SCRIPT): void {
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

/** Runs the run-out to its end. */
export function finishOutrun(s: TrainingSession): void {
  for (let i = 0; i < 1000 && s.stage === 'outrun'; i++) s.tick(NONE);
}

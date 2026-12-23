// Fixed-step clock: physics runs at exactly 70 ticks/s regardless of display refresh (fixes P1).
import { TICKS_PER_SECOND } from '../sim';

export const TICK_MS = 1000 / TICKS_PER_SECOND;

/** After a stall (background tab, debugger) never replay more than this many ticks in one frame. */
export const MAX_TICKS_PER_FRAME = 10;

/** Pure accumulator: feed it frame deltas, it says how many ticks to run. Testable without DOM. */
export class TickClock {
  private acc = 0;
  /** total ticks handed out so far */
  ticks = 0;

  /** @param dtMs time since the previous frame */
  advance(dtMs: number): number {
    if (!(dtMs > 0)) return 0;
    this.acc += dtMs;
    let n = Math.floor(this.acc / TICK_MS);
    this.acc -= n * TICK_MS;
    if (n > MAX_TICKS_PER_FRAME) n = MAX_TICKS_PER_FRAME; // drop the backlog instead of a death spiral
    this.ticks += n;
    return n;
  }

  /** Fraction of the next tick already elapsed, 0..1 (for render interpolation). */
  get alpha(): number {
    return this.acc / TICK_MS;
  }

  reset(): void {
    this.acc = 0;
  }
}

export interface LoopHandlers {
  /** one physics tick */
  tick(): void;
  /** draw; alpha = fraction of a tick elapsed */
  render(alpha: number): void;
  /**
   * The player looks elsewhere (another window or tab, a click outside the game's frame). The loop does not pause by itself:
   * whoever stops it has to show that it stands, or the game looks frozen (app/keys.ts).
   */
  away(): void;
}

export interface GameLoop {
  readonly paused: boolean;
  setPaused(p: boolean): void;
  togglePause(): void;
  stop(): void;
}

/** rAF-driven loop. Window blur and a hidden tab are told to `away`; `P` is wired by the caller. */
export function startLoop(h: LoopHandlers): GameLoop {
  const clock = new TickClock();
  let paused = false;
  let last: number | null = null;
  let raf = 0;
  let stopped = false;

  const frame = (now: number): void => {
    if (stopped) return;
    // asked for first: a tick or a picture that throws must not end the game for good
    raf = requestAnimationFrame(frame);
    if (last !== null && !paused) {
      const n = clock.advance(now - last);
      for (let i = 0; i < n; i++) h.tick();
    }
    last = now;
    h.render(clock.alpha);
  };

  const setPaused = (p: boolean): void => {
    paused = p;
    last = null; // do not count the pause as elapsed time
    clock.reset();
  };
  const onBlur = (): void => h.away();
  const onHidden = (): void => {
    if (document.hidden) h.away();
  };
  window.addEventListener('blur', onBlur);
  document.addEventListener('visibilitychange', onHidden);
  raf = requestAnimationFrame(frame);

  return {
    get paused() {
      return paused;
    },
    setPaused,
    togglePause: () => setPaused(!paused),
    stop() {
      stopped = true;
      cancelAnimationFrame(raf);
      window.removeEventListener('blur', onBlur);
      document.removeEventListener('visibilitychange', onHidden);
    },
  };
}

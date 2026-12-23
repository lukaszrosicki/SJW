import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MAX_TICKS_PER_FRAME, TICK_MS, TickClock, startLoop } from './loop';

/** the little of the browser the loop touches: frames are run by hand */
function fakeBrowser() {
  const win = new EventTarget();
  const doc = Object.assign(new EventTarget(), { hidden: false });
  let next: ((now: number) => void) | null = null;
  vi.stubGlobal('window', win);
  vi.stubGlobal('document', doc);
  vi.stubGlobal('requestAnimationFrame', (f: (now: number) => void) => ((next = f), 1));
  vi.stubGlobal('cancelAnimationFrame', () => (next = null));
  return {
    win,
    doc,
    frame(now: number): void {
      const f = next;
      next = null;
      f?.(now);
    },
  };
}

describe('TickClock', () => {
  it('drops the backlog of a long stall', () => {
    expect(new TickClock().advance(60_000)).toBe(MAX_TICKS_PER_FRAME);
  });
});

describe('startLoop', () => {
  let browser: ReturnType<typeof fakeBrowser>;
  beforeEach(() => (browser = fakeBrowser()));
  afterEach(() => vi.unstubAllGlobals());

  const start = () => {
    const h = { tick: vi.fn(), render: vi.fn(), away: vi.fn() };
    return { h, loop: startLoop(h) };
  };

  it('tells that the player looked away and does not pause by itself (the game looked frozen)', () => {
    const { h, loop } = start();
    browser.win.dispatchEvent(new Event('blur'));
    browser.doc.hidden = true;
    browser.doc.dispatchEvent(new Event('visibilitychange'));
    expect(h.away).toHaveBeenCalledTimes(2);
    expect(loop.paused).toBe(false);
    browser.frame(0);
    browser.frame(TICK_MS * 2.5);
    expect(h.tick).toHaveBeenCalledTimes(2);
    loop.stop();
  });

  it('says nothing when the tab comes back', () => {
    const { h, loop } = start();
    browser.doc.dispatchEvent(new Event('visibilitychange'));
    expect(h.away).not.toHaveBeenCalled();
    loop.stop();
  });

  it('goes on after a picture that threw', () => {
    const { h, loop } = start();
    h.render.mockImplementationOnce(() => {
      throw new Error('boom');
    });
    expect(() => browser.frame(0)).toThrow('boom');
    browser.frame(TICK_MS * 1.5);
    expect(h.render).toHaveBeenCalledTimes(2);
    expect(h.tick).toHaveBeenCalledTimes(1);
    loop.stop();
  });
});

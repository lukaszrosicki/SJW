// Keyboard input as in SJ3 (SDLPORT): the engine eats ONE key event per tick, so holding a key
// repeats at the OS autorepeat rate, not 70 times a second. Take-off (Up/Space) is a held state.

/** One discrete key event. */
export type KeyEvent = 'right' | 'left' | 'up' | 'telemark' | 'twoFeet' | 'enter' | 'escape';

/** What the game sees for one tick. */
export interface TickInput {
  /** Up / Space currently held */
  takeoffHeld: boolean;
  /** at most one discrete event */
  event: KeyEvent | null;
}

export type Command = 'snow' | 'pause' | 'gateUp' | 'gateDown' | 'newWind' | 'hillPrev' | 'hillNext' | 'replay' | 'sound' | 'skip';

export interface KeyMapping {
  event?: KeyEvent;
  /** held-state key (take-off) */
  hold?: boolean;
  command?: Command;
}

/** KeyboardEvent.code / key -> action. Returns null for keys the game ignores. */
export function mapKey(code: string, key: string): KeyMapping | null {
  switch (code) {
    case 'ArrowUp':
      return { event: 'up', hold: true };
    case 'Space':
      return { hold: true };
    case 'ArrowRight':
      return { event: 'right' };
    case 'ArrowLeft':
      return { event: 'left' };
    case 'Enter':
    case 'NumpadEnter':
      return { event: 'enter' };
    case 'Escape':
      return { event: 'escape' };
    case 'F5':
      return { command: 'newWind' };
    case 'Equal':
    case 'NumpadAdd':
      return { command: 'gateUp' };
    case 'Minus':
    case 'NumpadSubtract':
      return { command: 'gateDown' };
    case 'PageUp':
    case 'BracketLeft':
      return { command: 'hillPrev' };
    case 'PageDown':
    case 'BracketRight':
      return { command: 'hillNext' };
  }
  const k = key.toLowerCase();
  if (k === 't') return { event: 'telemark' };
  if (k === 'r') return { event: 'twoFeet' };
  if (k === 'p') return { command: 'pause' };
  if (k === 's') return { command: 'snow' };
  if (k === 'v') return { command: 'replay' };
  if (k === 'm') return { command: 'sound' };
  if (k === 'n') return { command: 'skip' };
  return null;
}

/** Codes whose browser default (scrolling, page reload) must be suppressed. */
export function isGameKey(code: string): boolean {
  return ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'F5', 'PageUp', 'PageDown'].includes(code);
}

const MAX_QUEUE = 16;

export class InputQueue {
  private queue: KeyEvent[] = [];
  private held = new Set<string>();

  /** keydown. `repeat` = browser autorepeat (each one counts as a fresh event, like the OS repeat in SJ3). */
  down(code: string, key: string): KeyMapping | null {
    const m = mapKey(code, key);
    if (!m) return null;
    if (m.hold) this.held.add(code);
    if (m.event && this.queue.length < MAX_QUEUE) this.queue.push(m.event);
    return m;
  }

  up(code: string): void {
    this.held.delete(code);
  }

  /** Called once per tick. */
  take(): TickInput {
    return { takeoffHeld: this.held.size > 0, event: this.queue.shift() ?? null };
  }

  clearEvents(): void {
    this.queue.length = 0;
  }

  clearAll(): void {
    this.queue.length = 0;
    this.held.clear();
  }
}

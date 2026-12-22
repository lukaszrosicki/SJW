// Step 4b (user note 5): the start bar stands where the jumper of this jump sat (Modern: the chosen gate), not at the
// classic start column, and it stays there for the whole jump.
import { beforeAll, describe, expect, it } from 'vitest';
import { fixture, MODERN_HILLS } from '../sim/modern/fixtures';
import { planJumper } from './render/jumper/stage';
import { BAR_DX, BAR_ID } from './render/jumper/bar';
import { TrainingSession, type TrainingHill } from './session';

let hills: TrainingHill[] = [];
beforeAll(() => {
  const f = MODERN_HILLS.filter((h) => h.id === 'k120').map((h) => fixture(h.id, h.params));
  hills = f.map((x) => ({ def: x.def, profile: x.profile, modernDeg: x.track.takeoffDeg }));
});

const barAt = (s: TrainingSession): number | undefined =>
  planJumper(s.view, { profile: s.hill.profile, has: () => true, bottoms: () => undefined, frame: () => undefined, memo: {} as never })
    .find((it) => it.num === BAR_ID)?.x;

describe('start bar', () => {
  it('follows the gate and stays put while the jumper rides away', () => {
    const s = new TrainingSession(hills, () => 1, null, { ruleset: 'modern' });
    s.setGate(10);
    const low = s.view.x;
    expect(barAt(s)).toBeCloseTo(low + BAR_DX, 6);
    s.setGate(25);
    const high = s.view.x;
    expect(high).not.toBeCloseTo(low, 1);
    expect(barAt(s)).toBeCloseTo(high + BAR_DX, 6);
    s.tick({ takeoffHeld: false, event: 'enter' });
    for (let i = 0; i < 200; i++) s.tick({ takeoffHeld: false, event: null });
    expect(s.view.x).toBeGreaterThan(high + 20);
    expect(barAt(s)).toBeCloseTo(high + BAR_DX, 6);
  });
});

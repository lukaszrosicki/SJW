// Step 4b (user note 6): the TV lines of the jumper on the bar — to lead, to go through, to beat the knockout opponent.
import { beforeAll, describe, expect, it } from 'vitest';
import { fixture, MODERN_HILLS } from '../sim/modern/fixtures';
import { CompetitionGame } from './competitionGame';
import { TrainingSession, type TrainingHill } from './session';

let hills: TrainingHill[] = [];
beforeAll(() => {
  const f = MODERN_HILLS.filter((h) => h.id === 'k120').map((h) => fixture(h.id, h.params));
  hills = f.map((x) => ({ def: x.def, profile: x.profile, modernDeg: x.track.takeoffDeg }));
});

const game = (ko = false) => {
  const session = new TrainingSession(hills, () => 1, null, { ruleset: 'modern' });
  const g = new CompetitionGame(session, { seed: 3, watch: 'all', ko });
  g.advance();
  return g;
};
/** simulates up to `n` jumps of the current round, then puts the next jumper on the bar */
const upTo = (g: CompetitionGame, n: number): void => {
  const c = g.comp;
  while (c.cursor < n && c.current !== null) c.submit(c.simulate(c.current));
  (g as unknown as { putOnBar(id: number): void }).putOnBar(c.current as number);
};

describe('TV lines', () => {
  it('no lines before anybody jumped, the lead after one jump, the cut once the cut is full', () => {
    const g = game();
    expect(g.lines()).toEqual({ lead: null, advance: null, ko: null });
    upTo(g, 1);
    const one = g.lines();
    expect(one.lead).toBeGreaterThan(0);
    expect(one.advance).toBeNull();
    upTo(g, 60);
    const l = g.lines();
    expect(l.advance).toBeGreaterThan(0);
    expect(l.advance as number).toBeLessThanOrEqual(l.lead as number);
    // the lead line is a distance about the leader's
    const leader = g.comp.standings()[0]!;
    const best = g.comp.jumps[0]!.get(leader.id)!;
    expect(Math.abs((l.lead as number) - best.distanceDm / 10)).toBeLessThan(15);
    expect(g.hud()?.toAdvance).toMatch(/m$/);
  });

  it('knockout round 1: the opponent who jumped first gives the line', () => {
    const g = game(true);
    const c = g.comp;
    while (c.current !== null) c.submit(c.simulate(c.current));
    c.nextRound();
    upTo(g, 1);
    const l = g.lines();
    expect(l.ko).toBeGreaterThan(0);
    expect(l.advance).toBeNull();
    expect(g.hud()?.advanceLabel).toBe('do wygr. pary');
  });
});

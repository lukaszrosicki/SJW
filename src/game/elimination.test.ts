// Step 4b (docs/19, user note 1): a human out of the qualification does not jump round 1, out of round 1 does not jump
// round 2. Played through the game layer the way the keyboard does it.
import { beforeAll, describe, expect, it } from 'vitest';
import { fixture, MODERN_HILLS } from '../sim/modern/fixtures';
import { isHuman, type Athlete } from '../sim/competition';
import { CompetitionGame, type CompetitionGameOptions } from './competitionGame';
import { resultsView } from './results';
import type { TickInput } from './input';
import { TrainingSession, type TrainingHill } from './session';

let hills: TrainingHill[] = [];
beforeAll(() => {
  const f = MODERN_HILLS.filter((h) => h.id === 'k90').map((h) => fixture(h.id, h.params));
  hills = f.map((x) => ({ def: x.def, profile: x.profile, modernDeg: x.track.takeoffDeg }));
});

const idle: TickInput = { takeoffHeld: false, event: null };
const press = (event: TickInput['event']): TickInput => ({ takeoffHeld: false, event });

/** plays the competition with the keyboard: the humans never take off (a short jump); returns who stood on the bar per round */
function play(o: CompetitionGameOptions): { game: CompetitionGame; onBar: Set<number>[] } {
  const session = new TrainingSession(hills, () => 1, null, { ruleset: 'modern' });
  const game = new CompetitionGame(session, { watch: 'none', ...o });
  const onBar: Set<number>[] = [new Set(), new Set(), new Set()];
  for (let n = 0; n < 400 && !game.closed; n++) {
    if (game.view) {
      game.advance();
      continue;
    }
    const id = game.comp.current as number;
    onBar[game.comp.roundIndex]!.add(id);
    expect(isHuman(id)).toBe(true);
    game.tick(press('enter'));
    for (let i = 0; i < 8000 && session.stage !== 'done'; i++) game.tick(idle);
    game.tick(press('enter'));
  }
  expect(game.closed).toBe(true);
  return { game, onBar };
}

const twoHumans: Athlete[] = [{ name: 'A', country: 'POL' }, { name: 'B', country: 'POL' }];

describe('a human out of the competition does not jump again', () => {
  for (const [label, o] of [
    ['one human', { seed: 5 }],
    ['hot-seat', { seed: 6, players: twoHumans }],
    ['knockout', { seed: 7, ko: true }],
    ['prequalified human out in round 1', { seed: 8, players: twoHumans, prequalified: [0, 1, 2] }],
  ] as [string, CompetitionGameOptions][]) {
    it(label, () => {
      const { game, onBar } = play(o);
      const c = game.comp;
      for (const h of c.humans) {
        for (const r of [1, 2]) {
          const was = c.orders[r]?.includes(h) ?? false;
          expect(onBar[r]!.has(h)).toBe(was);
          // in the order of a round only when through from the round before
          if (was && r === 1 && !c.prequalified.includes(h)) expect(c.jumps[0]!.has(h)).toBe(true);
          if (was && r === 2) expect(c.jumps[1]!.has(h)).toBe(true);
        }
      }
    });
  }
});

describe('knockout marks (user note 2)', () => {
  it('marks the lucky losers LL after round 1, in the final list and in the HUD, and the prequalified PŚ', () => {
    const session = new TrainingSession(hills, () => 1, null, { ruleset: 'modern' });
    const game = new CompetitionGame(session, { seed: 7, ko: true, watch: 'none', prequalified: [3, 4] });
    const c = game.comp;
    const round = (): void => {
      while (c.current !== null) c.submit(c.simulate(c.current));
    };
    round();
    const quali = resultsView(c);
    const mark = (v: ReturnType<typeof resultsView>, id: number): string | undefined =>
      v.rows.find((r) => r.cells[2] === c.entrant(id).name)?.cells.at(-1);
    expect(mark(quali, 3)).toBe('PŚ');
    c.nextRound();
    round();
    const lucky = c.luckyLosers();
    expect(lucky).toHaveLength(5);
    const r1 = resultsView(c);
    expect(r1.rows.filter((r) => r.cells.at(-1) === 'LL')).toHaveLength(5);
    c.nextRound();
    const ll = lucky.find((id) => c.order.includes(id)) as number;
    while (c.current !== ll) c.submit(c.simulate(c.current as number));
    session.beginCompetitionJump({ seed: 1, wind: { mean: 0, sigma: 0, gustRate: 0 }, gate: 15 });
    (game as unknown as { stage: string }).stage = 'jump';
    expect(game.hud()?.athlete.name).toMatch(/· LL$/);
    round();
    const fin = resultsView(c);
    expect(fin.columns).toHaveLength(fin.rows[0]!.cells.length);
    for (const id of lucky) expect(mark(fin, id)).toBe('LL');
    expect(fin.rows.filter((r) => r.cells.at(-1) === 'LL')).toHaveLength(5);
  });
});

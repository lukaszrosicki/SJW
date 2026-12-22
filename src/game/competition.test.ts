// The competition in the game: a watched CPU jump is the simulated one, the player's jump is protected and counted.
import { beforeAll, describe, expect, it } from 'vitest';
import { fixture, MODERN_HILLS } from '../sim/modern/fixtures';
import { PLAYER_ID, humanId, isHuman } from '../sim/competition';
import { CompetitionGame } from './competitionGame';
import { buildHud } from './hud';
import type { TickInput } from './input';
import { ReplayPlayer } from './replay';
import { TrainingSession, type TrainingHill } from './session';

let hills: TrainingHill[] = [];
beforeAll(() => {
  const f = MODERN_HILLS.filter((h) => h.id === 'k90').map((h) => fixture(h.id, h.params));
  hills = f.map((x) => ({ def: x.def, profile: x.profile, modernDeg: x.track.takeoffDeg }));
});

const idle: TickInput = { takeoffHeld: false, event: null };
const press = (event: TickInput['event']): TickInput => ({ takeoffHeld: false, event });
const make = (seed = 9) => {
  const session = new TrainingSession(hills, () => 1, null, { ruleset: 'modern' });
  return { session, game: new CompetitionGame(session, { seed }) };
};

describe('competition in the game', () => {
  it('keeps the longest jump of a simulated field as the hill record', () => {
    const { session, game } = make();
    game.advance();
    game.comp.simulateToHuman();
    const best = Math.max(...[...game.comp.jumps[0]!.values()].filter((r) => r.fall === 0).map((r) => r.distanceDm));
    expect(best).toBeGreaterThan(0);
    expect(session.hillRecord).toBe(best);
    expect(session.newRecord).toBe(false);
  });

  it('gives a watched CPU jump the result of the simulated one', () => {
    const { session, game } = make();
    game.advance();
    for (let n = 0; n < 8; n++) {
      const id = game.comp.current as number;
      const expected = game.comp.simulate(id);
      for (let i = 0; i < 4000 && !game.comp.jumps[0]!.has(id); i++) game.tick(idle);
      expect(game.comp.jumps[0]!.get(id)).toEqual(expected);
      if (n === 0) expect(new ReplayPlayer(hills, session.lastReplay!).runAll().lastResult!.distanceDm).toBe(expected.distanceDm);
      game.tick(press('enter'));
    }
  });

  it('skips to the player, locks the training controls and counts the player jump', () => {
    const { session, game } = make();
    game.advance();
    game.skip();
    expect(game.comp.current).toBe(PLAYER_ID);
    const seed = session.currentSeed;
    session.newWind();
    session.restartJump(true);
    session.setTestWind({ ms: 3, gusts: true });
    game.tick(press('escape'));
    expect(session.currentSeed).toBe(seed);
    expect(session.testWind).toBe(false);
    const gate = game.comp.juryGate + 1;
    session.setGate(gate);
    expect(session.gate).toBe(gate);
    expect(buildHud(session, { competition: game.hud() }).gatePoints!.startsWith('-')).toBe(true);
    game.tick(press('enter'));
    for (let i = 0; i < 6000 && session.stage !== 'done'; i++) game.tick(idle);
    const rec = game.comp.jumps[0]!.get(PLAYER_ID)!;
    expect(rec.gate).toBe(gate);
    expect(rec.gatePoints).toBeLessThan(0);
    expect(game.comp.current).not.toBe(PLAYER_ID);
  });

  it('plays a whole competition by skipping', () => {
    const { session, game } = make(3);
    game.setWatch('none');
    game.advance();
    for (let n = 0; n < 40 && !game.closed; n++) {
      if (game.view) {
        if (game.view.skip) game.skip();
        else game.advance();
        continue;
      }
      game.tick(press('enter'));
      for (let i = 0; i < 6000 && !game.view && session.stage !== 'done'; i++) game.tick(idle);
      if (!game.view) game.tick(press('enter'));
    }
    expect(game.closed).toBe(true);
    expect(game.comp.finished).toBe(true);
    session.endCompetition();
    expect(session.inCompetition).toBe(false);
  });

  it('hot-seat: N stops at every human, the tables before the start list come first', () => {
    const session = new TrainingSession(hills, () => 1, null, { ruleset: 'modern' });
    const before = [{ kind: 'table' as const, title: 'KALENDARZ', subtitle: '', columns: [], rows: [], next: 'Dalej', skip: null }];
    const game = new CompetitionGame(session, { seed: 5, players: [{ name: 'A', country: 'POL' }, { name: 'B', country: 'POL' }], before, watch: 'none' });
    expect(game.view?.title).toBe('KALENDARZ');
    game.advance();
    expect(game.view?.title).toBe('LISTA STARTOWA');
    game.advance();
    const seen: number[] = [];
    for (let n = 0; n < 2; n++) {
      expect(isHuman(game.comp.current as number)).toBe(true);
      expect(game.playerOnBar).toBe(true);
      expect(game.hud()?.cpu).toBe(false);
      seen.push(game.comp.current as number);
      game.tick(press('enter'));
      for (let i = 0; i < 6000 && session.stage !== 'done'; i++) game.tick(idle);
      game.tick(press('enter'));
      game.skip();
    }
    expect(seen.sort()).toEqual([humanId(1), PLAYER_ID].sort());
  });

  it('dev autojump: the CPU brain jumps for the humans', () => {
    const session = new TrainingSession(hills, () => 1, null, { ruleset: 'modern' });
    const game = new CompetitionGame(session, { seed: 5, autoHumans: true, watch: 'none' });
    game.advance();
    expect(game.comp.current).toBe(PLAYER_ID);
    expect(game.playerOnBar).toBe(false);
    for (let i = 0; i < 8000 && !game.comp.jumps[0]!.has(PLAYER_ID); i++) game.tick(idle);
    expect(game.comp.jumps[0]!.get(PLAYER_ID)!.distanceDm).toBeGreaterThan(0);
  });
});

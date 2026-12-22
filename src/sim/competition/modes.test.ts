// King of the Hill and the team competition on a real hill, every jump by the CPU brain.
import { describe, expect, it } from 'vitest';
import { MODERN_HILLS, fixture } from '../modern/fixtures';
import { KING_LEVELS, KingCompetition, TEAMS, TEAM_POINTS, TeamCompetition, createCompetition, cpuStyle, isHuman, type Competition } from '.';

const f = fixture('k120', MODERN_HILLS.find((h) => h.id === 'k120')!.params);
const hill = { profile: f.profile, track: f.track, hs: f.def.hs };
const difficulty = { level: 'wc', strength: 100 } as const;
const play = (c: Competition): void => {
  for (;;) {
    while (c.current !== null) c.submit(c.simulate(c.current));
    if (c.finished) return;
    c.nextRound();
  }
};

describe('King of the Hill (SJ3 startkoth)', () => {
  it('drops the worst of every round until one is left', () => {
    const c = createCompetition(hill, { seed: 7, difficulty, king: 0 }) as KingCompetition;
    expect(c).toBeInstanceOf(KingCompetition);
    const n = KING_LEVELS[0]!.cpus.length + 1;
    expect(c.entrants).toHaveLength(n);
    expect(c.series).toBe(n - 1);
    for (let r = 1; r < n; r++) {
      expect(c.order).toHaveLength(n + 1 - r);
      while (c.current !== null) c.submit(c.simulate(c.current));
      const out = c.dropped()!;
      expect(c.standings().at(-1)!.points).toBe(c.jumps[r]!.get(out)!.total);
      expect(c.advanced()).not.toContain(out);
      if (!c.finished) c.nextRound();
    }
    const list = c.finalStandings();
    expect(list.map((x) => x.rank)).toEqual(Array.from({ length: n }, (_, i) => i + 1));
    expect(new Set(list.map((x) => x.id)).size).toBe(n);
    expect(list[0]!.id).toBe(c.king);
  });
});

describe('team competition (SJ3 teamcup)', () => {
  const make = (seed = 11): TeamCompetition => createCompetition(hill, { seed, difficulty, team: { country: 'POL' }, players: [{ name: 'A', country: 'NOR' }, { name: 'B', country: 'POL' }] }) as TeamCompetition;
  it('has 15 teams of four different jumpers, the humans in the own one', () => {
    const c = make();
    expect(c.teams).toHaveLength(TEAMS);
    expect(new Set(c.teams.map((t) => t.country)).size).toBe(TEAMS);
    for (const t of c.teams) expect(new Set(t.ids.map((id) => c.entrant(id).name)).size).toBe(4);
    expect(c.teams[0]!.country).toBe('POL');
    expect(c.teams[0]!.ids.filter(isHuman)).toEqual([0, -1]);
    expect(c.order).toHaveLength(60);
    // one jumper of every team in a group
    for (let g = 0; g < 4; g++) expect(new Set(c.order.slice(g * 15, g * 15 + 15).map((id) => c.teamOf(id))).size).toBe(15);
  });
  it('takes the best eight to the second series and gives the points of SJ3', () => {
    const c = make();
    while (c.current !== null) c.submit(c.simulate(c.current));
    const top = c.teamStandings().filter((r) => r.rank <= 8).map((r) => r.id);
    c.nextRound();
    expect(c.order).toHaveLength(top.length * 4);
    play(c);
    // everybody of the second series jumped once, also after the last group was drawn anew
    expect(c.jumps[2]!.size).toBe(top.length * 4);
    const res = c.teamResult();
    expect(res).toHaveLength(TEAMS);
    expect(res.slice(0, 8).map((r) => r.wc)).toEqual(TEAM_POINTS);
    expect(res[8]!.wc).toBe(0);
    for (const r of res) expect(r.points).toBe(c.teams[r.id]!.ids.reduce((s, id) => s + (c.jumps[1]!.get(id)?.total ?? 0) + (c.jumps[2]!.get(id)?.total ?? 0), 0));
  });
  it('is the same again for the same seed', () => {
    const [a, b] = [make(), make()];
    play(a);
    play(b);
    expect(a.teamResult()).toEqual(b.teamResult());
  });
});

describe('style of the CPU jumpers', () => {
  it('the best of the World Cup lose nothing, the last juniors the most', () => {
    expect(cpuStyle(1, { level: 'wc', strength: 100 })).toBeUndefined();
    const junior = cpuStyle(74, { level: 'jun', strength: 100 })!;
    expect(junior.styleAir + junior.styleLand).toBeGreaterThanOrEqual(28);
    expect(cpuStyle(40, { level: 'coc', strength: 100 })!.styleLand).toBeLessThan(junior.styleLand);
  });
});

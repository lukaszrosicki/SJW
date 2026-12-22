// The team competition (SJ3: teamcup; the order of the groups as FIS has it today): four jumpers of a country, two series, the
// best eight teams jump the second one. In a series the teams jump in four groups, one jumper each. Pure and deterministic.
import { Rng } from '../core';
import { Competition, humanId, isHuman, type CompetitionHill, type CompetitionOptions, type Entrant } from './competition';
import { FIELD_SIZE, rank, type Ranked } from './format';
import { LANGUAGES, countryName, generateAthletes, namesOf, type Athlete } from './names';
import type { EventEntry } from './tournament';

/** SJ3: NumTeams */
export const TEAMS = 15;
export const TEAM_SIZE = 4;
export const TEAMS_ROUND2 = 8;
/** SJ3: Teampoints */
export const TEAM_POINTS: readonly number[] = [400, 350, 300, 250, 200, 150, 100, 50];

export interface TeamMember extends Athlete {
  /** the place on the strength list the CPU jumps like */
  position: number;
}
export interface Team {
  country: string;
  members: TeamMember[];
  /** the mean position, the smaller the stronger */
  strength: number;
}

/** the best four of every country among the CPU athletes of the season (index + 1 = position); a country with fewer gets weaker ones */
export function nationalTeams(athletes: readonly Athlete[], seed: number, own: string): Team[] {
  const codes = [...new Set([own, ...LANGUAGES.map((l) => l.code)])].slice(0, TEAMS);
  return codes.map((country) => {
    const known = athletes.flatMap((a, i) => (a.country === country ? [{ ...a, position: i + 1 }] : [])).slice(0, TEAM_SIZE);
    const rng = new Rng((seed ^ (country.charCodeAt(0) * 7919 + country.charCodeAt(2) * 131)) >>> 0);
    const more = namesOf(country, TEAM_SIZE * 2, seed).filter((a) => !known.some((k) => k.name === a.name)).slice(0, TEAM_SIZE - known.length)
      .map((a) => ({ ...a, position: 58 + rng.rand(17) }));
    const members = [...known, ...more];
    return { country, members, strength: members.reduce((s, m) => s + m.position, 0) / TEAM_SIZE };
  });
}

/** ids of the CPU jumpers of team t: 1000 + t·10 + slot */
const cpuId = (team: number, slot: number): number => 1000 + team * 10 + slot;

export interface TeamOptions {
  /** the country of the humans */
  country: string;
  /** what the names of the lesser teams come from (a cup: the seed of the season); default: the seed of the competition */
  seed?: number;
  /** team points so far by country (team cup): the leader of the cup jumps last */
  cup?: readonly string[];
}

export class TeamCompetition extends Competition {
  override readonly format = 'team' as const;
  /** team 0 is the humans' */
  readonly teams: { country: string; name: string; ids: number[] }[];
  private readonly at = new Map<number, number>();
  private readonly positions = new Map<number, number>();

  constructor(hill: CompetitionHill, o: CompetitionOptions & { team: TeamOptions }) {
    const names = o.athletes ?? generateAthletes(FIELD_SIZE - 1, o.seed, o.difficulty?.level);
    const country = o.team.country;
    const nations = nationalTeams(names, o.team.seed ?? o.seed, country);
    const humans = (o.players ?? (o.player ? [o.player] : [{ name: 'ZAWODNIK', country }])).slice(0, TEAM_SIZE);
    const positions = new Map<number, number>();
    const at = new Map<number, number>();
    const members: Entrant[][] = nations.map((n, t) => {
      // the humans take the last slots, the strongest jump last (FIS practice)
      const own = t === 0 ? humans.map((p, i): Entrant => ({ ...p, country, id: humanId(i), bib: 0 })) : [];
      const cpus = n.members.slice(0, TEAM_SIZE - own.length).sort((a, b) => b.position - a.position).map((m, i): Entrant => {
        positions.set(cpuId(t, i), m.position);
        return { name: m.name, country: n.country, id: cpuId(t, i), bib: 0 };
      });
      const team = [...cpus, ...own];
      for (const e of team) at.set(e.id, t);
      return team;
    });
    // the weakest team first; in a cup the leader of the cup last
    const cup = o.team.cup ?? [];
    const last = (t: number): number => {
      const i = cup.indexOf(nations[t]!.country);
      return i >= 0 ? 1000 - i : 0;
    };
    const start = nations.map((_, t) => t).sort((a, b) => last(a) - last(b) || nations[b]!.strength - nations[a]!.strength || a - b);
    const roster = Array.from({ length: TEAM_SIZE }, (_, g) => start.map((t) => members[t]![g]!)).flat().map((e) => ({ ...e, bib: start.indexOf(at.get(e.id)!) + 1 }));
    super(hill, { ...o, roster, series: 2 });
    this.teams = nations.map((n, t) => ({ country: n.country, name: countryName(n.country), ids: members[t]!.map((e) => e.id) }));
    this.at = at;
    this.positions = positions;
  }

  protected override get levelGates(): boolean {
    return true;
  }

  teamOf(id: number): number {
    return this.at.get(id)!;
  }

  override positionOf(id: number): number {
    return this.positions.get(id) ?? super.positionOf(id);
  }

  override get cutSize(): number | null {
    return this.roundIndex === 1 ? TEAMS_ROUND2 : null;
  }

  /** the group of the jump that is on: 1..4 */
  get group(): number {
    return Math.min(TEAM_SIZE, Math.floor(this.cursor / Math.max(1, this.order.length / TEAM_SIZE)) + 1);
  }

  override boardId(id: number): number {
    return this.teamOf(id);
  }

  override boardName(team: number): string {
    return this.teams[team]!.name;
  }

  /** every jump of the team so far */
  private points(team: number, round: number = this.roundIndex): number {
    return this.teams[team]!.ids.reduce((sum, id) => sum + this.jumps.slice(1, round + 1).reduce((s, m) => s + (m.get(id)?.total ?? 0), 0), 0);
  }

  override carried(id: number): number {
    return this.points(this.teamOf(id));
  }

  private made(team: number, round: number): number {
    return this.teams[team]!.ids.filter((id) => this.jumps[round]?.has(id)).length;
  }

  /** the teams after `round` series (those still in it first) */
  teamStandings(round: number = this.roundIndex): Ranked[] {
    const inRound = new Set((this.orders[round] ?? []).map((id) => this.teamOf(id)));
    const list = (keep: boolean): Ranked[] => rank(this.teams.map((_, t) => t).filter((t) => inRound.has(t) === keep).map((t) => ({ id: t, points: this.points(t, round) })));
    const top = list(true);
    return [...top, ...list(false).map((r) => ({ ...r, rank: r.rank + top.length }))];
  }

  /** the teams that have made the jump of this group already */
  override board(): Ranked[] {
    const now = this.current;
    const done = now === null ? TEAM_SIZE : this.made(this.teamOf(now), this.roundIndex) + 1;
    return this.teamStandings().filter((r) => this.made(r.id, this.roundIndex) >= done);
  }

  /** only the last group of the first series decides who goes on */
  override through(): number | null {
    return this.roundIndex === 1 && this.group === TEAM_SIZE ? (this.board()[TEAMS_ROUND2 - 1]?.points ?? null) : null;
  }

  override advanced(): number[] {
    const top = new Set(this.teamStandings(1).filter((r) => r.rank <= TEAMS_ROUND2).map((r) => r.id));
    return (this.orders[1] ?? []).filter((id) => top.has(this.teamOf(id)));
  }

  /** one group after another, the leading team last */
  private groups(slots: readonly number[]): number[] {
    const top = new Set(this.advanced().map((id) => this.teamOf(id)));
    const order = this.teamStandings().map((r) => r.id).filter((t) => top.has(t)).reverse();
    return slots.flatMap((g) => order.map((t) => this.teams[t]!.ids[g]!));
  }

  override nextRound(): void {
    if (this.current !== null || this.finished) return;
    const next = this.groups([0, 1, 2, 3]);
    this.roundIndex++;
    this.cursor = 0;
    this.order = next;
    this.orders.push(this.order);
  }

  override submit(rec: Parameters<Competition['submit']>[0]): void {
    super.submit(rec);
    // FIS: before the last group of the second series the order is set anew from the points so far
    const each = this.order.length / TEAM_SIZE;
    if (this.roundIndex === 2 && this.cursor === each * (TEAM_SIZE - 1)) {
      const last = this.groups([TEAM_SIZE - 1]);
      this.order.splice(this.cursor, each, ...last);
    }
  }

  /** the teams as the lines of a season: id 0 = the humans' team, the others 1.. */
  teamResult(): EventEntry[] {
    return this.teamStandings(this.series).map((r) => {
      const stood = this.teams[r.id]!.ids.flatMap((id) => this.jumps.slice(1).map((m) => m.get(id))).filter((j) => j && !j.fall).map((j) => j!.distanceDm);
      return { id: r.id, points: r.points, wc: TEAM_POINTS[r.rank - 1] ?? 0, ...(stood.length ? { best: Math.max(...stood) } : {}) };
    });
  }

  /** does the team of the humans still jump */
  override get humansOut(): boolean {
    return !this.order.some(isHuman);
  }
}

/** the teams of a team cup as its "athletes" (index = id − 1), the humans' own team is the player */
export const teamsAsAthletes = (athletes: readonly Athlete[], seed: number, own: string): Athlete[] =>
  nationalTeams(athletes, seed, own).slice(1).map((t) => ({ name: countryName(t.country), country: t.country }));

// King of the Hill (SJ3: startkoth, kothlista): everybody left jumps, the worst one drops out, until one is the king. No
// qualification; every round counts by itself. The six challenges are the opponents of SJ3 (getkoth); SJ3 gives half of them
// two jumps per round, here it is always one. Pure and deterministic.
import { Competition, humanId, type CompetitionHill, type CompetitionOptions, type Entrant } from './competition';
import { FIELD_SIZE, rank, type Ranked } from './format';
import { generateAthletes, type Athlete } from './names';

/** SJ3: kothpack 1..6, the positions of the opponents on the strength list; from the easiest to the hardest */
export const KING_LEVELS: readonly { name: string; cpus: readonly number[] }[] = [
  { name: 'Pierwsze śniegi', cpus: Array.from({ length: 6 }, (_, i) => (i + 1) * 7 + 15) },
  { name: 'Weterani', cpus: Array.from({ length: 7 }, (_, i) => (i + 1) * 6 + 13) },
  { name: 'Do ogrania', cpus: Array.from({ length: 8 }, (_, i) => (i + 1) * 5 + 1) },
  { name: 'Mieszane towarzystwo', cpus: Array.from({ length: 10 }, (_, i) => (i + 1) * 4 - 1) },
  { name: 'Twarde orzechy', cpus: Array.from({ length: 14 }, (_, i) => (i + 1) * 3 - 1) },
  { name: 'Ostateczne wyzwanie', cpus: Array.from({ length: 20 }, (_, i) => i + 1) },
];

export class KingCompetition extends Competition {
  override readonly format = 'king' as const;
  readonly level: number;

  constructor(hill: CompetitionHill, o: CompetitionOptions & { king: number }) {
    const level = Math.max(0, Math.min(KING_LEVELS.length - 1, o.king));
    const { cpus } = KING_LEVELS[level]!;
    const names = o.athletes ?? generateAthletes(FIELD_SIZE - 1, o.seed, o.difficulty?.level);
    const players = o.players ?? (o.player ? [o.player] : [{ name: 'ZAWODNIK', country: 'POL' }]);
    // SJ3: the strongest first, the humans last; here the weakest first, so that a round grows towards its end
    const roster: Entrant[] = [
      ...[...cpus].reverse().map((id) => ({ id, ...(names[id - 1] as Athlete) })),
      ...players.map((p, i) => ({ id: humanId(i), ...p })),
    ].map((e, i) => ({ ...e, bib: i + 1 }));
    super(hill, { ...o, roster, series: roster.length - 1 });
    this.level = level;
  }

  protected override get levelGates(): boolean {
    return true;
  }

  /** everybody but the worst of the round */
  override get cutSize(): number {
    return this.order.length - 1;
  }

  /** a round counts by itself */
  override carried(): number {
    return 0;
  }

  override standings(round: number = this.roundIndex): Ranked[] {
    return rank([...(this.jumps[round]?.values() ?? [])].map((j) => ({ id: j.id, points: j.total })));
  }

  override board(): Ranked[] {
    return this.standings();
  }

  /** SJ3 "Need to Beat": the worst jump so far */
  override through(): number | null {
    const now = this.standings();
    return now[now.length - 1]?.points ?? null;
  }

  /** who drops out of a finished round: the fewest points, then the shorter jump, then the one who jumped earlier */
  dropped(round: number = this.roundIndex): number | null {
    const jumps = this.jumps[round];
    const order = this.orders[round] ?? [];
    if (!jumps?.size || jumps.size < order.length) return null;
    return [...jumps.values()].reduce((worst, j) => (j.total < worst.total || (j.total === worst.total && j.distanceDm < worst.distanceDm) ? j : worst)).id;
  }

  override advanced(round: number = this.roundIndex): number[] {
    const out = this.dropped(round);
    return this.standings(round).map((r) => r.id).filter((id) => id !== out);
  }

  /** the king first, then those who held out longest */
  override finalStandings(): Ranked[] {
    const last = (round: number): number => this.jumps[round]?.get(this.dropped(round) ?? Infinity)?.total ?? 0;
    const out: Ranked[] = [];
    const king = this.finished ? this.advanced(this.series)[0] : undefined;
    if (king !== undefined) out.push({ id: king, points: this.jumps[this.series]!.get(king)!.total, rank: 1 });
    for (let r = this.series; r >= 1; r--) {
      const id = this.dropped(r);
      if (id !== null) out.push({ id, points: last(r), rank: this.series + 2 - r });
    }
    return out;
  }

  get king(): number | null {
    return this.finished ? (this.finalStandings()[0]?.id ?? null) : null;
  }

  override nextRound(): void {
    if (this.current !== null || this.finished) return;
    const left = new Set(this.advanced());
    this.order = this.standings().map((r) => r.id).filter((id) => left.has(id)).reverse();
    this.roundIndex++;
    this.cursor = 0;
    this.orders.push(this.order);
  }
}

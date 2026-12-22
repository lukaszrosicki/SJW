// One competition (docs/17): qualification → round 1 → round 2 on one hill, 74 CPU jumpers and the player. Pure and
// deterministic: the seed, the difficulty and the player's own jumps give the whole result.
import { Rng, roundHalfAway } from '../core';
import { NO_INPUT } from '../jump';
import { result, type JumpResult } from '../jump';
import type { HillProfile } from '../hill';
import { NEUTRAL_MODS, createModernState, stepModernState, type ModernJumpState, type ModernMods, type ModernTrack, type WindSetup } from '../modern';
import { factorsFor, gateLift, ownGatePoints, windPoints, type CompFactors } from './compensation';
import { juryGateFor } from './jury';
import { createCpuBrain, cpuInput, type CpuBrain } from './cpu';
import { BASE_DIFFICULTY, LEVEL_SHIFT, type Difficulty, type Level } from './difficulty';
import { FIELD_SIZE, KO_FIELD, ROUND2_SIZE, advancing, koAdvancing, koPairs, qualifiersFor, rank, reverseOrder, type KoPair, type Ranked } from './format';
import { generateAthletes, type Athlete } from './names';

/** the first human; more humans (hot-seat) get −1, −2 … (CPU jumpers are 1..) */
export const PLAYER_ID = 0;
/** at most this many humans in one competition (hot-seat) */
export const MAX_HUMANS = 4;
export const humanId = (i: number): number => 0 - i;
export const isHuman = (id: number): boolean => id <= 0;
/** a simulated human (tests, dev autojump) jumps like the middle of the strength list */
export const HUMAN_SIM_POSITION = 37;
/** the position on the strength list the CPU brain of a jumper is made from */
export const brainPosition = (id: number): number => (isHuman(id) ? HUMAN_SIM_POSITION : id);
/**
 * career: gates the jury adds below the World Cup. The gate is measured for the WC top; from it the reference bot "good"
 * with the skills of a junior lands at only 0.75 K, with these about 0.85 K (the CPU field starts from the same gate).
 */
export const CAREER_GATE_LIFT: Record<Level, number> = { jun: 8, fis: 6, coc: 5, wc: 0 };
const DEFAULT_PLAYER: Athlete = { name: 'ZAWODNIK', country: 'POL' };

export interface CompetitionHill {
  profile: HillProfile;
  track: ModernTrack;
  hs: number;
  factors?: Partial<CompFactors>;
  /** the jury gate set by hand (tests); default: measured for the CPU top (jury.ts) */
  juryGate?: number;
}

export interface Entrant extends Athlete {
  /** PLAYER_ID, or the SJ3 position on the strength list 1..74 (1 = strongest) */
  id: number;
  /** start number = start position in the qualification */
  bib: number;
}

export interface JumpRecord {
  id: number;
  distanceDm: number;
  /** all x10 */
  style: number;
  distancePoints: number;
  windPoints: number;
  gatePoints: number;
  total: number;
  /** mean wind of the flight, m/s FIS */
  wind: number;
  gate: number;
  fall: number;
}

export interface JumpSpec {
  id: number;
  seed: number;
  wind: WindSetup;
  /** the gate the jury gave the jumper */
  startGate: number;
  /** a human's career skills and equipment; a CPU jumper's only say what the judges take off (cpuStyle) */
  mods?: ModernMods;
}

/** mean wind of the flight ticks of a jump, collected tick by tick */
export class FlightWind {
  private sum = 0;
  private n = 0;
  add(j: ModernJumpState): void {
    if (j.modern.phase !== 'flight' && j.modern.phase !== 'landed') return;
    this.sum += j.modern.wind.value;
    this.n++;
  }
  get mean(): number {
    return this.n ? roundHalfAway((this.sum / this.n) * 100) / 100 : 0;
  }
}

/** a stable 32-bit mix of the competition seed, the round and the jumper */
export function jumpSeed(seed: number, round: number, id: number): number {
  let h = Math.imul((seed ^ 0x9e3779b9) >>> 0, 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13) ^ (round * 0x1000 + id), 0xc2b2ae35);
  return (h ^ (h >>> 16)) >>> 0;
}

/** the position on the strength list (with the shift of the level) from which the judges have nothing to add, and the one with the full cut */
const STYLE_FROM = 5;
const STYLE_FULL = 175;
/**
 * docs/17 §2a: a weaker CPU jumper flies the same physics but looks worse: up to −1 for the flight and −2 for the landing
 * with every judge, the same as a career athlete without any skill (career/skills.ts DEFICIT).
 */
export function cpuStyle(position: number, d: Difficulty): ModernMods | undefined {
  const weak = Math.max(0, Math.min(1, ((position + LEVEL_SHIFT[d.level] - STYLE_FROM) / (STYLE_FULL - STYLE_FROM)) * (100 / d.strength)));
  const air = Math.round(weak * 10);
  const land = Math.round(weak * 20);
  return air + land >= 3 ? { ...NEUTRAL_MODS, styleAir: air, styleLand: land } : undefined;
}

export interface CompetitionOptions {
  seed: number;
  difficulty?: Difficulty;
  player?: Athlete;
  /** hot-seat: the humans in order (ids 0, −1, −2 …); default [player]. The CPU field shrinks so that 75 start. */
  players?: readonly Athlete[];
  /** World Cup: ids with cup points, the leader first. The qualification starts with the others, the leader jumps last */
  cupOrder?: readonly number[];
  /**
   * World Cup: ids sure of round 1 (SJ3: qual=2, the top 10 of the cup). They skip the qualification, except in a
   * knockout competition, where everybody jumps it (the pairs need the order).
   */
  prequalified?: readonly number[];
  /** the CPU athletes (index = id − 1); a tournament keeps them from hill to hill. Default: generated from the seed */
  athletes?: readonly Athlete[];
  /** knockout pairs in round 1 (the Four Hills Tournament) */
  ko?: boolean;
  /**
   * step 4b (Planica): the qualification was jumped already for an earlier competition of the tour. Its start order, the
   * prequalified and the jumps are taken over, so the competition begins with round 1.
   */
  sharedQuali?: SharedQuali;
  /** series after the qualification: 2 (default) or 4 (ski flying worlds: the cut to 30 after two) */
  series?: number;
  /** formats without a qualification (king.ts, teams.ts): everybody who starts, in the order of round 1 */
  roster?: readonly Entrant[];
  /** career (docs/23 §5): the modifiers of a human's jumps; `round` 0 = qualification */
  humanMods?: (id: number, round: number) => ModernMods | undefined;
}

/** a qualification kept for the next competition of a tour (Planica: one qualification for both competitions) */
export interface SharedQuali {
  /** start order of the qualification (bibs) */
  order: number[];
  prequalified: number[];
  jumps: JumpRecord[];
}

export class Competition {
  /** single: docs/17; king: King of the Hill; team: four jumpers of a country */
  readonly format: 'single' | 'king' | 'team' = 'single';
  readonly seed: number;
  readonly difficulty: Difficulty;
  readonly ko: boolean;
  readonly entrants: Entrant[];
  /** human ids, the first player first */
  humans: number[];
  /** sure of round 1, best of the cup first */
  readonly prequalified: number[];
  readonly factors: CompFactors;
  /** conditions of the day: the mean wind every jump varies around, m/s FIS */
  readonly baseWind: number;
  /** the gate of the jury, the measure of the gate points; the best third of a round starts from it (startGate) */
  readonly juryGate: number;
  roundIndex = 0;
  /** start order of the current round */
  order: number[];
  /** next jumper in `order` */
  cursor = 0;
  /** series after the qualification (rounds 1..series) */
  readonly series: number;
  /** finished jumps per round, by jumper id */
  readonly jumps: Map<number, JumpRecord>[];
  /** start orders of the rounds begun so far */
  readonly orders: number[][] = [];

  constructor(
    readonly hill: CompetitionHill,
    o: CompetitionOptions,
  ) {
    this.seed = o.seed >>> 0;
    this.ko = o.ko ?? false;
    this.humanMods = o.humanMods;
    this.series = o.series ?? 2;
    this.jumps = Array.from({ length: this.series + 1 }, () => new Map<number, JumpRecord>());
    this.difficulty = o.difficulty ?? BASE_DIFFICULTY;
    this.factors = factorsFor(hill.profile, hill.track, hill.factors);
    const lift = o.humanMods ? CAREER_GATE_LIFT[this.difficulty.level] : 0;
    this.juryGate = hill.juryGate ?? Math.min(hill.track.gateH.length, juryGateFor(hill.profile, hill.track) + lift);
    const rng = new Rng((this.seed ^ 0x31415926) >>> 0);
    this.baseWind = roundHalfAway((rng.next() * 2 - 1) * 10) / 10;
    const names = o.athletes ?? generateAthletes(FIELD_SIZE - 1, this.seed, this.difficulty.level);
    const players = (o.players ?? [o.player ?? DEFAULT_PLAYER]).slice(0, MAX_HUMANS);
    this.humans = players.map((_, i) => humanId(i));
    const cpus = FIELD_SIZE - players.length;
    if (o.roster) {
      // no qualification: round 1 begins at once
      this.entrants = o.roster.map((e) => ({ ...e }));
      this.humans = this.entrants.filter((e) => isHuman(e.id)).map((e) => e.id).sort((a, b) => b - a);
      this.prequalified = [];
      this.order = this.entrants.map((e) => e.id);
      this.orders.push([], this.order);
      this.roundIndex = 1;
      return;
    }
    // qualification: from the weakest to the strongest, each human somewhere in the middle (bib 31..60)
    let order = Array.from({ length: cpus }, (_, i) => cpus - i);
    for (const h of this.humans) order.splice(30 + rng.rand(30), 0, h);
    // SJ3 (mcluett, downto): from the second competition on the cup order, the leader last; no points first
    const shared = o.sharedQuali;
    if (shared) order = shared.order.filter((id) => order.includes(id));
    else if (o.cupOrder?.length) {
      const cup = new Set(o.cupOrder);
      order = [...order.filter((id) => !cup.has(id)), ...[...o.cupOrder].reverse()];
    }
    this.entrants = order.map((id, i) => ({ id, bib: i + 1, ...(isHuman(id) ? (players[-id] as Athlete) : (names[id - 1] as Athlete)) }));
    this.prequalified = (shared?.prequalified ?? o.prequalified ?? []).filter((id) => order.includes(id));
    const skip = new Set(this.ko ? [] : this.prequalified);
    this.order = order.filter((id) => !skip.has(id));
    this.orders.push(this.order);
    if (shared) {
      // the qualification is over: its jumps are in, round 1 is next
      for (const j of shared.jumps) if (this.order.includes(j.id)) this.jumps[0]?.set(j.id, { ...j });
      this.cursor = this.order.length;
      this.qualiShared = true;
    }
  }

  /** the qualification was taken over from an earlier competition (SharedQuali) */
  qualiShared = false;

  private readonly humanMods: CompetitionOptions['humanMods'];

  /** the qualification of this competition, to be kept for the next one of the tour */
  sharedQuali(): SharedQuali {
    return { order: this.entrants.map((e) => e.id), prequalified: [...this.prequalified], jumps: [...(this.jumps[0]?.values() ?? [])].map((j) => ({ ...j })) };
  }

  entrant(id: number): Entrant {
    return this.entrants.find((e) => e.id === id) as Entrant;
  }

  /** the jumper on the bar, or null when the round is over */
  get current(): number | null {
    return this.order[this.cursor] ?? null;
  }

  get finished(): boolean {
    return this.roundIndex === this.series && this.current === null;
  }

  /** places in round 1 (qualifiers and the prequalified together) */
  get field(): number {
    return this.ko ? KO_FIELD : qualifiersFor(this.hill.hs);
  }

  /** how many go through from the current round (the prequalified not counted); null after the last one */
  get cutSize(): number | null {
    if (this.roundIndex === 0) return this.field - this.prequalified.length;
    return this.roundIndex === this.series / 2 ? ROUND2_SIZE : null;
  }

  /** every human is out (the rest can be simulated) */
  get humansOut(): boolean {
    return !this.order.some(isHuman);
  }

  /** one gate for everybody (a team competition, King of the Hill) */
  protected get levelGates(): boolean {
    return false;
  }

  /**
   * The gate the jury gives a jumper of the round that is on: the lower places start from a higher one, so the better ones get
   * gate points for theirs (docs/17 §5). The two of a knockout pair have the same.
   */
  startGate(id: number): number {
    const at = this.order.indexOf(id);
    if (this.levelGates || at < 0) return this.juryGate;
    const i = this.ko && this.roundIndex === 1 ? at - (at % 2) : at;
    return Math.min(this.hill.track.gateH.length, this.juryGate + gateLift(i, this.order.length, this.factors, this.hill.profile.kr || this.hill.track.K));
  }

  spec(id: number): JumpSpec {
    const seed = jumpSeed(this.seed, this.roundIndex, id);
    const r = new Rng((seed ^ 0x51ed27a3) >>> 0);
    const mean = roundHalfAway(Math.max(-1.5, Math.min(1.5, this.baseWind + (r.next() - 0.5))) * 10) / 10;
    const mods = isHuman(id) ? this.humanMods?.(id, this.roundIndex) : cpuStyle(this.positionOf(id), this.difficulty);
    return { id, seed, wind: { mean, sigma: 0.2, gustRate: 0.4 }, startGate: this.startGate(id), ...(mods ? { mods } : {}) };
  }

  /** the record of a finished jump: SJ3 judges and distance points plus the wind and gate compensation */
  score(id: number, res: JumpResult, wind: number, gate: number): JumpRecord {
    const s = res.score;
    const K = this.hill.track.K;
    const style = s?.style ?? 0;
    const distancePoints = s?.distancePoints ?? 0;
    const wp = windPoints(wind, this.factors, this.hill.profile.kr || K);
    const gp = ownGatePoints(gate, this.startGate(id), this.juryGate, res.distanceDm, this.hill.hs, this.factors, this.hill.profile.kr || K);
    return { id, distanceDm: res.distanceDm, style, distancePoints, windPoints: wp, gatePoints: gp, total: Math.max(0, style + distancePoints + wp + gp), wind, gate, fall: res.fall };
  }

  /**
   * The brain of a jumper. A simulated human is not shifted by the level of the event: how weak the athlete is comes with
   * the career mods of the jump, the shift on top of them would count it twice.
   */
  brain(id: number, seed: number): CpuBrain {
    const d = isHuman(id) ? { ...this.difficulty, level: BASE_DIFFICULTY.level } : this.difficulty;
    return createCpuBrain(this.positionOf(id), d, seed);
  }

  /** the place of a jumper on the strength list */
  positionOf(id: number): number {
    return brainPosition(id);
  }

  // ---- the running classification a jump is measured against (HUD, TV lines) ----

  /** who the classification lists for this jumper: the jumper, in a team competition the team */
  boardId(id: number): number {
    return id;
  }

  boardName(board: number): string {
    return this.entrant(board).name;
  }

  /** the points the jumper brings to this jump */
  carried(id: number): number {
    return this.jumps.slice(1, this.roundIndex).reduce((sum, m) => sum + (m.get(id)?.total ?? 0), 0);
  }

  /** those who have already made the jump that is on now (the others still have one less) */
  board(): Ranked[] {
    const r = this.roundIndex;
    return this.standings().filter((x) => r < 2 || this.jumps[r]?.has(x.id));
  }

  /** the points of the last place that goes on from this round so far; null: there is still room, or nothing to lose */
  through(id: number): number | null {
    const r = this.roundIndex;
    if (r >= this.series || this.prequalified.includes(id)) return null;
    const cut = this.cutSize;
    // the prequalified never take a place of the cut
    const rivals = (r < 2 ? this.standings() : this.board()).filter((x) => !(r === 0 && this.prequalified.includes(x.id)));
    return cut !== null ? (rivals[cut - 1]?.points ?? null) : null;
  }

  /** a CPU jump without a picture */
  simulate(id: number): JumpRecord {
    const spec = this.spec(id);
    const brain = this.brain(id, spec.seed);
    let j = createModernState(this.hill.profile, this.hill.track, { gate: spec.startGate, seed: spec.seed, wind: spec.wind, mods: spec.mods });
    const wind = new FlightWind();
    for (let guard = 0; guard < 70 * 120 && j.phase !== 'finished'; guard++) {
      j = stepModernState(j, { ...NO_INPUT, ...cpuInput(j, brain) });
      wind.add(j);
    }
    return this.score(id, result(j), wind.mean, spec.startGate);
  }

  /** told about every jump that counts, watched or simulated (the game keeps the hill record with it) */
  onJump: ((rec: JumpRecord) => void) | null = null;

  /** stores the jump of the jumper on the bar and moves on */
  submit(rec: JumpRecord): void {
    if (rec.id !== this.current) throw new Error(`competition: jumper ${rec.id} is not on the bar`);
    this.jumps[this.roundIndex]?.set(rec.id, rec);
    this.cursor++;
    this.onJump?.(rec);
  }

  /** simulates the CPU jumpers until a human's turn or the end of the round */
  simulateToHuman(): void {
    while (this.current !== null && !isHuman(this.current)) this.submit(this.simulate(this.current));
  }

  /**
   * Standings of a round: qualification by its own jump, then the sum of the series up to that one. Only the jumps made so
   * far count.
   */
  standings(round: number = this.roundIndex): Ranked[] {
    const jumps = this.jumps[round] as Map<number, JumpRecord>;
    if (round < 2) return rank([...jumps.values()].map((j) => ({ id: j.id, points: j.total })));
    // everybody of round 1 stays in the list; those who did not go on keep the jumps they have
    const first = this.jumps[1] as Map<number, JumpRecord>;
    const later = this.jumps.slice(2, round + 1);
    return rank([...first.values()].map((j) => ({ id: j.id, points: later.reduce((sum, m) => sum + (m.get(j.id)?.total ?? 0), j.total) })));
  }

  /** the final list: the finalists first (a finalist is never behind someone who jumped fewer series) */
  finalStandings(): Ranked[] {
    const all = this.standings(this.series);
    const finalists = new Set(this.orders[this.series] ?? []);
    const top = rank(all.filter((r) => finalists.has(r.id)));
    const rest = rank(all.filter((r) => !finalists.has(r.id))).map((r) => ({ ...r, rank: r.rank + top.length }));
    return [...top, ...rest];
  }

  /** the knockout pairs in jumping order (known when the qualification is over); empty without knockout */
  pairs(): KoPair[] {
    if (!this.ko) return [];
    const field = new Set(this.advanced(0));
    return koPairs(this.standings(0).filter((r) => field.has(r.id)));
  }

  /** the pair of a jumper */
  pairOf(id: number): KoPair | undefined {
    return this.pairs().find((p) => p.high === id || p.low === id);
  }

  /** the losers of a pair who go on after round 1 */
  luckyLosers(): number[] {
    return this.ko ? koAdvancing(this.pairs(), this.standings(1)).lucky : [];
  }

  /** ids that go through from a finished round (ties included; knockout: exactly 50, then 25 winners + 5) */
  advanced(round: number = this.roundIndex): number[] {
    const sure = new Set(this.prequalified);
    if (this.ko && round === 0) {
      // SJ3 dokosystem: exactly 50, the prequalified and the best of the others, in the order of the qualification
      const others = this.standings(0).filter((r) => !sure.has(r.id)).slice(0, KO_FIELD - sure.size).map((r) => r.id);
      const field = new Set([...others, ...sure]);
      return this.standings(0).filter((r) => field.has(r.id)).map((r) => r.id);
    }
    // SJ3: 50 − qual[0] from the qualification (ties on the last place through), then the prequalified
    if (round === 0) return [...advancing(this.standings(0), this.field - sure.size), ...this.prequalified];
    if (this.ko && round === 1) {
      const { winners, lucky } = koAdvancing(this.pairs(), this.standings(1));
      return [...winners, ...lucky];
    }
    if (round === this.series / 2) return advancing(this.standings(round), ROUND2_SIZE);
    // four series: no cut here, everybody who jumped this one goes on
    return round < this.series ? [...(this.orders[round] ?? [])] : advancing(this.standings(round), ROUND2_SIZE);
  }

  nextRound(): void {
    if (this.current !== null || this.finished) return;
    // knockout round 1 goes pair by pair, the better qualifier of a pair second
    // round 1 without knockout: the qualifiers in reverse order, then the prequalified in reverse cup order (leader last)
    if (this.ko && this.roundIndex === 0) this.order = this.pairs().flatMap((p) => [p.low, p.high]);
    else if (this.roundIndex === 0) this.order = [...reverseOrder(this.standings(), this.advanced()), ...[...this.prequalified].reverse()];
    else this.order = reverseOrder(this.standings(), this.advanced());
    this.roundIndex++;
    this.cursor = 0;
    this.orders.push(this.order);
  }

  /** everything that is left, the player's jumps included (the player is out, or tests) */
  simulateRest(): void {
    for (;;) {
      while (this.current !== null) this.submit(this.simulate(this.current));
      if (this.finished) return;
      this.nextRound();
    }
  }
}

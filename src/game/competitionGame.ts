// Drives a competition (src/sim/competition) with the training session as the stage: the player's jump and the watched CPU
// jumps are ordinary session jumps; skipped CPU jumps are simulated without a picture (same inputs, same result). No DOM.
import {
  KingCompetition, LEVEL_NAME, TeamCompetition, createCompetition, isHuman, cpuInput, gatePoints, ownGateMinDm, windPoints,
  type SeasonEvent, type AnyCompetitionOptions, type Competition, type CpuBrain, type JumpRecord,
} from '../sim/competition';
import { isModern } from '../sim/modern';
import { FALL_NONE, type JumpInput } from '../sim';
import { metrePoints, pointsAtK } from '../sim/scoring';
import { conditionsOf, type Conditions, type ConditionsSource } from './conditions';
import type { HudCompetition } from './hud';
import type { TickInput } from './input';
import { duelsView, pairsView, resultsView, startView, type ResultsView } from './results';
import { modernTrack, type TrainingSession } from './session';

/** which CPU jumps are shown: all of them, the last ten starters of a round, or none (the humans only) */
export type WatchMode = 'all' | 'top10' | 'none';

/** a watched CPU jump moves on by itself this many ticks after it is over */
const CPU_PAUSE_TICKS = 105;

const f1 = (x10: number): string => (x10 / 10).toFixed(1);

export interface CompetitionGameOptions extends AnyCompetitionOptions {
  watch?: WatchMode;
  /** tournament: put before the hill name / the round banner, and behind the banner */
  label?: string;
  banner?: string;
  bannerNote?: string;
  /** tables shown after the final results; called once, when the competition is over */
  after?: (c: Competition) => ResultsView[];
  /** tables shown before the start list (a season: the calendar and the classifications) */
  before?: ResultsView[];
  /** dev (?autojump=1): the CPU brain jumps for the humans too, to run through a season quickly */
  autoHumans?: boolean;
  /** a competition for medals (the welcome says so) */
  championship?: boolean;
  /** a season under way: there are leaders with points (the welcome says so) */
  cup?: boolean;
  /** season, time of day, weather and spectators; what is missing is drawn from the seed */
  conditions?: Omit<ConditionsSource, 'seed'>;
}

/** the key the CPU brain presses, as the player's keyboard would send it */
export function toTickInput(i: JumpInput): TickInput {
  const event = i.start ? 'enter' : i.landTelemark ? 'telemark' : i.landTwoFeet ? 'twoFeet' : i.rotateForward ? 'right' : i.rotateBack ? 'left' : null;
  return { takeoffHeld: i.takeoff, event };
}

export class CompetitionGame {
  readonly comp: Competition;
  watch: WatchMode = 'all';
  /** the table on screen; null while a jump is shown */
  view: ResultsView | null;
  /** the competition is over and the final table was closed */
  closed = false;
  private stage: 'before' | 'start' | 'jump' | 'table' = 'start';
  private readonly before: ResultsView[];
  private brain: CpuBrain | null = null;
  private record: JumpRecord | null = null;
  private waited = 0;
  private extra: ResultsView[] | null = null;
  private pairsShown = false;
  private listShown = false;

  constructor(
    readonly session: TrainingSession,
    private readonly options: CompetitionGameOptions,
  ) {
    const o = options;
    this.watch = o.watch ?? 'all';
    const h = session.hill;
    this.comp = createCompetition({ profile: h.profile, track: modernTrack(h), hs: h.def.hs, factors: h.def.modernComp }, o);
    // a jump computed off the screen can break the hill record too, else a poor watched one would be the "record"
    // (SJ3: no records in King of the Hill)
    if (this.comp.format !== 'king') this.comp.onJump = (r) => {
      if (r.fall === FALL_NONE) session.noteRecord(r.distanceDm);
    };
    // the first jumper waits on the bar behind the start list
    // (a competition with the qualification taken over begins with its table: nobody is on the bar yet)
    if (this.comp.current !== null) this.putOnBar(this.comp.current);
    this.before = [...(o.before ?? [])];
    const first = this.before.shift();
    if (first) this.stage = 'before';
    this.view = first ?? this.makeStartView();
  }

  private makeStartView(): ResultsView {
    const d = this.comp.difficulty;
    const level = d.level === 'wc' && d.strength === 100 ? '' : ` · ${LEVEL_NAME[d.level]} ${d.strength}%`;
    return startView(this.comp, `${this.options.label ?? ''}${this.session.hill.def.name}${level}`, this.watch);
  }

  /** the surroundings on the hill now: the qualification may be earlier in the day and before fewer people */
  get conditions(): Conditions {
    const o = this.options;
    return conditionsOf({ lower: this.comp.difficulty.level !== 'wc', ...o.conditions, seed: o.seed }, this.comp.roundIndex === 0);
  }

  setWatch(m: WatchMode): void {
    this.watch = m;
    if (this.stage === 'start') this.view = this.makeStartView();
  }

  /** a human's jump is on the bar (gate keys allowed) */
  get playerOnBar(): boolean {
    return this.stage === 'jump' && !this.brain && this.session.stage === 'bar';
  }

  private watched(id: number): boolean {
    if (this.watch === 'all') return true;
    if (this.watch === 'none') return false;
    return this.comp.order.indexOf(id) >= this.comp.order.length - 10;
  }

  private putOnBar(id: number): void {
    const spec = this.comp.spec(id);
    this.session.beginCompetitionJump({ seed: spec.seed, wind: spec.wind, gate: spec.startGate, mods: spec.mods });
    this.brain = !isHuman(id) || this.options.autoHumans ? this.comp.brain(id, spec.seed) : null;
    this.record = null;
    this.waited = 0;
  }

  /** goes to the next thing to show: a jump, or the table of the finished round */
  private toNext(): void {
    for (;;) {
      const id = this.comp.current;
      if (id === null) {
        this.showTable();
        return;
      }
      if (isHuman(id) || this.watched(id)) {
        this.putOnBar(id);
        this.stage = 'jump';
        this.view = null;
        return;
      }
      this.comp.submit(this.comp.simulate(id));
    }
  }

  private showTable(): void {
    this.stage = 'table';
    // knockout: round 1 is told pair by pair first
    if (this.comp.ko && this.comp.roundIndex === 1 && !this.listShown) {
      this.view = duelsView(this.comp);
      return;
    }
    this.view = resultsView(this.comp);
    if (!this.comp.finished || !this.options.after) return;
    this.extra ??= this.options.after(this.comp);
    if (this.extra.length) this.view = { ...this.view, next: 'Klasyfikacje' };
  }

  /** Enter on a table */
  advance(): void {
    if (this.stage === 'before') {
      const next = this.before.shift();
      if (next) this.view = next;
      else {
        this.stage = 'start';
        this.view = this.makeStartView();
      }
    } else if (this.stage === 'start') {
      this.toNext();
    } else if (this.stage === 'table') {
      if (this.comp.finished) {
        const next = this.extra?.shift();
        if (next) this.view = next;
        else this.closed = true;
        return;
      }
      // knockout: the pairs come between the qualification results and round 1
      if (this.comp.ko && this.comp.roundIndex === 0 && !this.pairsShown) {
        this.pairsShown = true;
        this.view = pairsView(this.comp);
        return;
      }
      if (this.comp.ko && this.comp.roundIndex === 1 && !this.listShown) {
        this.listShown = true;
        this.view = resultsView(this.comp);
        return;
      }
      this.comp.nextRound();
      this.toNext();
    }
  }

  /** N: simulate up to a human's turn (or to the end of the round; with every human out, to the end of the competition) */
  skip(): void {
    if (this.stage === 'table') {
      if (this.comp.humansOut && !this.comp.finished) {
        this.comp.simulateRest();
        this.showTable();
      }
      return;
    }
    if (this.stage !== 'jump' || (!this.brain && !this.record)) return; // never over a human's own jump
    if (this.record === null) this.comp.submit(this.comp.simulate(this.comp.current as number));
    if (this.comp.humansOut) {
      this.comp.simulateRest();
      this.showTable();
      return;
    }
    this.comp.simulateToHuman();
    this.toNext();
  }

  /** one 1/70 s tick */
  tick(input: TickInput): void {
    if (this.stage !== 'jump') return;
    const s = this.session;
    const cpu = this.brain;
    if (cpu) {
      if (input.event === 'enter') {
        if (this.record === null) this.comp.submit(this.comp.simulate(this.comp.current as number));
        this.toNext();
        return;
      }
      const j = s.jump;
      s.tick(isModern(j) && (s.stage === 'bar' || s.stage === 'inrun' || s.stage === 'flight') ? toTickInput(cpuInput(j, cpu)) : { takeoffHeld: false, event: null });
    } else {
      // Esc would repeat the jump: ignored. Enter on the finished jump moves on.
      if (input.event === 'escape') input = { ...input, event: null };
      if (s.stage === 'done' && input.event === 'enter') {
        this.toNext();
        return;
      }
      s.tick(input);
    }
    this.collect();
    if (cpu && s.stage === 'done' && ++this.waited >= CPU_PAUSE_TICKS) this.toNext();
  }

  /** the jump counts from the touchdown on */
  private collect(): void {
    const res = this.session.lastResult;
    const id = this.comp.current;
    if (this.record || !res || id === null) return;
    this.record = this.comp.score(id, res, this.session.flightWind.mean, this.session.gate);
    this.comp.submit(this.record);
  }

  /** the outfit of the jumper on screen: a human's own (profile), the CPU one otherwise; null while a table is up */
  shownLook(cpuLook: string): string | null {
    const id = this.shownId;
    if (this.stage !== 'jump' || id === null) return null;
    return isHuman(id) ? (this.comp.entrant(id).look ?? null) : cpuLook;
  }

  /** the jumper on screen (after the touchdown the competition already points at the next one) */
  private get shownId(): number | null {
    return this.record ? this.record.id : this.comp.current;
  }

  /**
   * The distance (m) the jumper on the bar needs for `target` points, with a typical style of 57.0, the gate points of the
   * current gate (a lowered one only from 95% of HS on) and the wind points known so far. null: nothing to beat.
   */
  private metresFor(id: number, target: number): number | null {
    const c = this.comp;
    const K = c.hill.profile.kr;
    const before = c.carried(id);
    const wind = this.session.stage === 'flight' ? windPoints(this.session.flightWind.mean, c.factors, K) : 0;
    const at = (gate: number): number => K + ((target - before - 570 - gate - wind) / 10 - pointsAtK(K)) / metrePoints(K);
    const start = c.startGate(id);
    let m = at(gatePoints(this.session.gate, c.juryGate, c.factors, K));
    if (this.session.gate < start && m * 10 < ownGateMinDm(c.hill.hs)) m = at(gatePoints(start, c.juryGate, c.factors, K));
    return m > 0 ? m : null;
  }

  /**
   * TV lines of the jumper on the bar or in the air (step 4b, docs/17): to lead, to go through from this round (the points
   * of the last place that goes on so far) and, in a knockout pair, to beat the opponent who has jumped. Metres; none after
   * the touchdown.
   */
  lines(): { lead: number | null; advance: number | null; ko: number | null } {
    const none = { lead: null, advance: null, ko: null };
    const id = this.comp.current;
    if (this.stage !== 'jump' || this.record || id === null) return none;
    const c = this.comp;
    const leader = c.board()[0];
    const lead = leader ? this.metresFor(id, leader.points) : null;
    let advance: number | null = null;
    let ko: number | null = null;
    const pair = c.ko && c.roundIndex === 1 ? c.pairOf(id) : undefined;
    if (pair) {
      const other = c.jumps[1]?.get(pair.high === id ? pair.low : pair.high);
      if (other) ko = this.metresFor(id, other.total + 1);
    } else {
      const last = c.through(id);
      if (last !== null) advance = this.metresFor(id, last);
    }
    return { lead, advance, ko };
  }

  hud(): HudCompetition | null {
    const id = this.shownId;
    if (this.stage !== 'jump' || id === null) return null;
    const c = this.comp;
    const r = c.roundIndex;
    const e = c.entrant(id);
    const K = c.hill.profile.kr;
    // from the second series on only those who have jumped it can lead (the others still have a jump less)
    const standings = c.board();
    const leader = standings[0];
    const own = c.boardId(id);
    const team = c instanceof TeamCompetition ? c : null;
    const all = team ? team.teamStandings() : c.standings();
    const humanLine = (x: number): boolean => (team ? x === 0 : isHuman(x));
    // hot-seat: the place of the human on the bar, while a CPU jumps the best placed human
    const mine = all.find((x) => x.id === own && isHuman(id)) ?? all.find((x) => humanLine(x.id));
    const shown = standings.find((x) => x.id === own);
    const gate = gatePoints(this.session.gate, c.juryGate, c.factors, K);
    const wind = this.record ? this.record.windPoints : this.session.stage === 'flight' ? windPoints(this.session.flightWind.mean, c.factors, K) : null;
    const done = Math.max(1, this.record ? c.cursor : c.cursor + 1);
    // the pair, the group of a team competition or the round of the king say more than the number of the jump
    const title = c instanceof KingCompetition ? `RUNDA ${r}/${c.series}`
      : team ? `SERIA ${r} · GRUPA ${Math.min(4, Math.ceil(done / (c.order.length / 4)))}`
        : r === 0 ? 'KWALIFIKACJE' : c.ko && r === 1 ? `SYSTEM KO · PARA ${Math.ceil(done / 2)}/${c.order.length / 2}` : `SERIA ${r}`;

    // the TV lines, as text: the distance that would take the lead / go through / beat the knockout opponent
    const lines = this.lines();
    const metres = (m: number | null): string | null => (m === null ? (this.record ? null : '—') : `≈ ${(Math.round(m * 2) / 2).toFixed(1)} m`);
    const toBeat = this.record || !leader ? null : metres(lines.lead);
    const toAdvance = this.record ? null : lines.ko !== null ? metres(lines.ko) : lines.advance !== null ? metres(lines.advance) : null;
    const place = this.record ? shown : mine;
    // knockout round 1: the direct opponent, with the result once the jump is made
    const pair = r === 1 ? c.pairOf(id) : undefined;
    let duel: HudCompetition['duel'] = null;
    if (pair) {
      const other = pair.high === id ? pair.low : pair.high;
      const o = c.entrant(other);
      const jump = c.jumps[1]?.get(other);
      duel = {
        name: `${o.bib}. ${o.name}`,
        result: jump ? `${f1(jump.distanceDm)} m · ${f1(jump.total)}` : 'skacze po nim',
        won: jump && this.record ? this.record.total > jump.total : null,
      };
    }
    return {
      duel,
      // knockout round 2: the lucky losers are marked LL
      athlete: { name: `${e.bib}. ${e.name}${c.ko && r === 2 && c.luckyLosers().includes(id) ? ' · LL' : ''}`, country: e.country },
      cpu: !isHuman(id),
      round: `${this.options.banner ?? ''}${title} · ${done}/${c.order.length}${this.options.bannerNote ?? ''}`,
      leader: leader ? `${c.boardName(leader.id)} ${f1(leader.points)}` : null,
      rank: place ? `${place.rank}.` : null,
      toBeat,
      toAdvance,
      advanceLabel: lines.ko !== null ? 'do wygr. pary' : c.format === 'king' ? 'by nie odpaść' : 'do awansu',
      windPoints: wind,
      gatePoints: this.record ? this.record.gatePoints : gate,
      // a lowered gate pays only from 95% of HS on (FIS)
      gateFrom: !this.record && this.session.gate < c.startGate(id) ? ownGateMinDm(c.hill.hs) / 10 : null,
      total: this.record ? this.record.total : null,
    };
  }
}

/** the surroundings drawn for a competition when its season started */
export const eventConditions = (ev: SeasonEvent): Omit<ConditionsSource, 'seed'> => ({ season: ev.summer ? 'summer' : 'winter', time: ev.time ?? 'day', precip: ev.precip ?? 0 });

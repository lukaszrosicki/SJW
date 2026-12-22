// The coach on the radio: a tip before the jump, a word after it. Everything comes from the jump itself (the moment of the
// take-off, the pose in the air, the landing) and from the same jump made again without a mistake, which says how many metres
// each mistake cost. Render side only: the simulation knows nothing about the coach.
import {
  BOTS, STEADY_HI, STEADY_LO, createModernJump, flightOff, isModern, jumpWithBot, styleCuts, ticksToEdge, ticksToGround, timingError,
  type Bot, type ModernJump,
} from '../sim/modern';
import type { JumpConditions, KeyValueStore, TrainingSession } from './session';

/** 3 = perfect, 0 = lost */
export type Grade = 0 | 1 | 2 | 3;
/** the mistake that cost the most; the next tip starts from it */
export type Fault = 'none' | 'noTakeoff' | 'late' | 'early' | 'high' | 'low' | 'fall' | 'noLanding' | 'telemark' | 'twoFeet';

export interface ReviewRow {
  label: string;
  grade: Grade;
  note: string;
}

export interface Review {
  rows: ReviewRow[];
  line: string;
  fault: Fault;
}

/** metres in half metres, never below zero */
const half = (m: number): number => Math.max(0, Math.round(m * 2) / 2);
const metres = (m: number): string => (m >= 0.5 ? `−${m.toFixed(1)} m` : '');
const joined = (...parts: string[]): string => parts.filter(Boolean).join(' · ');
/** ticks of 1/70 s as seconds */
const seconds = (ticks: number): string => `${(Math.abs(ticks) / 70).toFixed(2).replace('.', ',')} s`;

/** the same jump by a player without mistakes; `lead`: with the take-off of the player */
function again(o: JumpConditions, lead?: number): number {
  const bot: Bot = { ...(BOTS.ideal as Bot), ...(lead === undefined ? {} : { lead }) };
  return jumpWithBot(() => createModernJump(o.track, o), bot).distance;
}

/** the word after a landed jump; `o` null = nothing to compare with (forced test wind) */
export function reviewJump(m: ModernJump, o: JumpConditions | null): Review {
  const e = timingError(m.c, m.mods, m.takeoffTicks);
  const fell = m.fall !== 'none';
  const best = o ? again(o) : m.distance;
  const pushed = o ? again(o, m.takeoffPush) : m.distance;
  const lostPush = half(best - pushed);
  const lostAir = fell ? 0 : half(pushed - m.distance);
  const cuts = styleCuts(m);
  const off = flightOff(m);
  const high = m.offHigh * 2 >= m.offSum;

  const takeoff: ReviewRow = {
    label: 'Wybicie',
    grade: m.takeoffPush === 0 ? 0 : e === 0 ? 3 : Math.abs(e) <= 2 ? 2 : Math.abs(e) <= 6 ? 1 : 0,
    note: m.takeoffPush === 0 ? joined('nie było', metres(lostPush)) : e === 0 ? 'w punkt' : joined(`${seconds(e)} za ${e < 0 ? 'późno' : 'wcześnie'}`, metres(lostPush)),
  };
  const air: ReviewRow = {
    label: 'Lot',
    grade: cuts.air === 0 ? (lostAir >= 5 ? 2 : 3) : cuts.air === 5 ? 2 : cuts.air === 10 ? 1 : 0,
    note: cuts.air === 0 ? joined('spokojny', metres(lostAir)) : joined(high ? 'sylwetka za wysoko' : 'sylwetka za nisko', metres(lostAir)),
  };
  const landing: ReviewRow = {
    label: 'Lądowanie',
    grade: fell ? 0 : m.landing === 2 ? 1 : cuts.landing === 0 ? 3 : cuts.landing === 5 ? 2 : 1,
    note: fell ? 'upadek' : m.landing === 2 ? 'na dwie nogi, niższe noty' : cuts.landing === 0 ? 'czysty telemark' : m.pose < 285 ? 'telemark nieskończony' : 'twarde',
  };
  const rows = [takeoff, air, landing];

  let fault: Fault = 'none';
  if (m.fall === 'noLanding') fault = 'noLanding';
  else if (fell) fault = 'fall';
  else if (lostPush >= 2 && lostPush >= lostAir) fault = m.takeoffPush === 0 ? 'noTakeoff' : e < 0 ? 'late' : 'early';
  else if (lostAir >= 2 && off > 3) fault = high ? 'high' : 'low';
  else if (m.landing === 2) fault = 'twoFeet';
  else if (landing.grade < 3) fault = 'telemark';

  const possible = half(best);
  const could = possible - m.distance >= 2 ? ` W tych warunkach dało się skoczyć ${possible.toFixed(1)} m.` : '';
  const line = {
    none: could ? `Dobry, równy skok.${could}` : 'Świetny skok! Więcej się tu nie dało.',
    noTakeoff: `Zabrakło wybicia. Bez niego nie ma lotu.${could}`,
    late: `Wybicie za późno, próg uciekł.${could}`,
    early: `Za wcześnie! Siła poszła w stół.${could}`,
    high: `Za bardzo pionowo w locie, powietrze hamowało.${could}`,
    low: `Zbyt mocno na nartach, zabrakło poduszki.${could}`,
    noLanding: 'Zabrakło lądowania. Zacznij je, zanim narty dotkną śniegu.',
    fall: 'Szkoda, uciekło na lądowaniu. Najważniejsze, że nic się nie stało.',
    telemark: `Dobra odległość, ale telemark za krótki. Noty ucierpiały.`,
    twoFeet: `Dwie nogi to bezpieczny wybór, telemark dałby wyższe noty.`,
  }[fault];
  return { rows, line, fault };
}

/** how to do better than the last time */
const FIX: Partial<Record<Fault, string>> = {
  noTakeoff: 'Pamiętaj o wybiciu: ↑ tuż przed końcem progu.',
  late: 'Ostatnio wybicie było za późno. Naciśnij ↑ odrobinę wcześniej.',
  early: 'Ostatnio wybicie było za wcześnie. Poczekaj na sam próg.',
  high: 'Połóż się mocniej na narty: → zaraz po wybiciu.',
  low: 'Nie dociskaj tak nart. Gdy sylwetka jest za nisko, ← na chwilę.',
  noLanding: 'Ląduj wcześniej: T, gdy ziemia jest już blisko.',
  fall: 'Ląduj spokojnie i odrobinę wcześniej.',
  telemark: 'T nieco wcześniej, wtedy telemark zdąży się ułożyć.',
  twoFeet: 'Jeśli lot będzie spokojny, spróbuj telemarku (T).',
};
const FIRST = [
  'Pierwszy skok: → rusza z belki, ↑ to wybicie tuż przed progiem. Podpowiem na żywo.',
  'W locie krótkie → kładą Cię na narty. Nad ziemią T, czyli telemark.',
];

export interface TipContext {
  /** the fault of the last jump of this athlete */
  last: Fault | null;
  /** jumps the coach has seen in this browser */
  jumps: number;
  /** m/s, > 0 = headwind */
  wind: WindOf | null;
  /** the knockout opponent: his result, null = jumps later */
  duel?: { name: string; result: string | null } | null;
}
type WindOf = { mean: number; sigma: number; gustRate: number };

/** one or two short sentences for the bar */
export function tipFor(c: TipContext): string {
  const out: string[] = [];
  const first = FIRST[c.jumps];
  if (first) return first;
  const fix = c.last ? FIX[c.last] : undefined;
  if (fix) out.push(fix);
  if (c.duel) out.push(c.duel.result ? `To pojedynek: rywal ma ${c.duel.result.split(' · ')[0]}.` : 'To pojedynek KO: rywal skacze po Tobie.');
  if (c.wind && out.length < 2) {
    if (c.wind.mean >= 0.8) out.push('Wiatr pod narty, będzie niosło. Leć do końca.');
    else if (c.wind.mean <= -0.8) out.push('Wiatr w plecy. Wybicie musi być w punkt.');
    else if (c.wind.sigma > 0.5) out.push('Wiatr kręci. Poprawiaj sylwetkę krótko i spokojnie.');
  }
  if (!out.length) out.push(c.last === 'none' ? 'Ostatni skok był wzorowy. Zrób to samo.' : 'Warunki równe. Swoje i spokojnie.');
  return out.slice(0, 2).join(' ');
}

/** jumps with the live hints: the whole sequence of keys is shown at its moment */
export const LESSON_JUMPS = 3;
/** the hint comes this many ticks before the key should fall (about the reaction of a player) */
const REACTION = 14;

/** what to press right now, during the first jumps */
export function liveCue(m: ModernJump): { text: string; now: boolean } | null {
  if (m.phase === 'inrun') {
    if (m.push > 0) return null;
    const left = ticksToEdge(m);
    if (left <= m.c.pushTicks + REACTION) return { text: '↑ TERAZ!', now: true };
    return left <= 110 ? { text: 'uwaga na próg…', now: false } : null;
  }
  if (m.phase !== 'flight') return null;
  if (m.landing) return { text: 'pięknie, trzymaj!', now: false };
  if (ticksToGround(m) <= 32 + REACTION) return { text: 'T: TELEMARK!', now: true };
  if (m.pose > STEADY_HI) return { text: '→ połóż się na narty', now: true };
  if (m.pose < STEADY_LO) return { text: '← unieś się', now: true };
  return { text: 'dobrze, tak trzymaj', now: false };
}

// ---- the coach of the page: whose jump it is, what was said, the choice of the player ----
export const COACH_KEY = 'sj2027.coach';

export interface CoachCard {
  kind: 'tip' | 'review';
  line: string;
  rows: ReviewRow[];
}

export interface CoachWatch {
  /** the human on the bar; null = nobody to talk to (a CPU jump, a replay, tables) */
  athlete: string | null;
  duel?: TipContext['duel'];
}

export class Coach {
  on = true;
  private jumps = 0;
  private readonly last = new Map<string, Fault>();
  private shown: { jump: number; review: Review | null } | null = null;
  private tip: { key: string; line: string } | null = null;

  constructor(private readonly store: KeyValueStore | null) {
    try {
      const s = JSON.parse(store?.getItem(COACH_KEY) ?? '{}') as { off?: boolean; jumps?: number } | null;
      this.on = s?.off !== true;
      this.jumps = typeof s?.jumps === 'number' ? s.jumps : 0;
    } catch {
      /* a broken note: start fresh */
    }
  }

  set(on: boolean): void {
    this.on = on;
    this.save();
  }

  private save(): void {
    try {
      this.store?.setItem(COACH_KEY, JSON.stringify({ off: !this.on, jumps: this.jumps }));
    } catch {
      /* the choice lives for this visit only */
    }
  }

  /** the card of this moment; called every frame */
  card(s: TrainingSession, w: CoachWatch): CoachCard | null {
    const j = s.jump;
    if (!this.on || w.athlete === null || !isModern(j)) return null;
    if (s.stage === 'bar') {
      const o = s.conditions;
      const key = [w.athlete, s.hill.def.id, o?.seed, w.duel?.result].join('|');
      if (this.tip?.key !== key) this.tip = { key, line: tipFor({ last: this.last.get(w.athlete) ?? null, jumps: this.jumps, wind: o?.wind ?? null, duel: w.duel }) };
      return { kind: 'tip', line: this.tip.line, rows: [] };
    }
    if (!s.notesVisible) return null;
    if (this.shown?.jump !== s.jumpsMade) {
      const review = reviewJump(j.modern, s.conditions);
      this.shown = { jump: s.jumpsMade, review };
      this.last.set(w.athlete, review.fault);
      this.jumps++;
      this.save();
    }
    const r = this.shown.review;
    return r ? { kind: 'review', line: r.line, rows: r.rows } : null;
  }

  /** the live hint of the first jumps */
  cue(s: TrainingSession, w: CoachWatch): { text: string; now: boolean } | null {
    const j = s.jump;
    return this.on && w.athlete !== null && this.jumps < LESSON_JUMPS && isModern(j) ? liveCue(j.modern) : null;
  }
}

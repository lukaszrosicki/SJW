// HUD model: pure data derived from the session (the DOM binding lives in main.ts).
import { BAR_BLINK_TICKS, distanceDm } from '../sim';
import { FALL_BAD_LANDING, FALL_NO_LANDING, FALL_RISK } from '../sim';
import { jumpKmh, type Stage, type TrainingSession } from './session';
import { isModern, modernDistanceDm } from '../sim/modern';

export type LightState = 'red' | 'blink' | 'green';

export interface Note {
  text: string;
  /** the lowest and highest mark do not count (greyed out) */
  dropped: boolean;
}

export interface Athlete {
  name: string;
  country: string;
}

/** what the competition adds to the HUD (game/competitionGame.ts) */
export interface HudCompetition {
  athlete: Athlete;
  /** a CPU jumper is on screen */
  cpu: boolean;
  /** e.g. "SERIA 1 · 12/50" */
  round: string;
  leader: string | null;
  rank: string | null;
  toBeat: string | null;
  /** the distance to go through from this round (or to beat the knockout opponent); null = no such line */
  toAdvance?: string | null;
  advanceLabel?: string;
  /** x10; null = not known yet */
  windPoints: number | null;
  gatePoints: number;
  /** a lowered gate: the distance (m) from which its points count; null = none */
  gateFrom?: number | null;
  /** total of the finished jump, x10 */
  total: number | null;
  /** knockout round: the direct opponent; result null = has not jumped yet */
  duel: { name: string; result: string | null; won?: boolean | null } | null;
}

export interface HudModel {
  phase: Stage;
  hillName: string;
  /** the country the hill lies in ('' = not known) */
  hillCountry: string;
  kPoint: number;
  hillSize: number;
  gate: number;
  /** e.g. "+1.2" (headwind helps) */
  wind: string;
  /** m/s as a number; > 0 = headwind */
  windValue: number;
  /** 0..1, for the arrow length */
  windStrength: number;
  light: LightState;
  /** km/h (speedX · pk · 0.63), whole number; '' on the bar */
  speed: string;
  /** speed at the edge, km/h; '' before the take-off */
  takeoffSpeed: string;
  distance: string;
  notes: Note[] | null;
  points: string;
  stylePoints: string;
  distancePoints: string;
  sessionBest: string;
  hillRecord: string;
  newRecord: boolean;
  message: string;
  messageKind: 'info' | 'good' | 'bad';
  /** replay / forced test wind notice; '' = none */
  banner: string;
  // Placeholders until competitions exist (null = shown as "—")
  athlete: Athlete | null;
  leader: string | null;
  rank: string | null;
  toBeat: string | null;
  /** the TV line to go through / to win the pair; null = no such line (the row is hidden) */
  toAdvance: string | null;
  advanceLabel: string;
  windPoints: string | null;
  gatePoints: string | null;
  duel: HudCompetition['duel'];
}

const f1 = (x10: number): string => (x10 / 10).toFixed(1);

/** Marks x10 -> display list; the first lowest and first highest are dropped (SJ3 sums the 3 middle ones). */
export function formatNotes(judges: readonly number[]): Note[] {
  let lo = 0;
  let hi = 0;
  judges.forEach((v, i) => {
    if (v < (judges[lo] as number)) lo = i;
    if (v > (judges[hi] as number)) hi = i;
  });
  if (hi === lo && judges.length > 1) hi = lo === 0 ? 1 : 0; // all equal: drop two different ones
  return judges.map((v, i) => ({ text: f1(v), dropped: i === lo || i === hi }));
}

const FALL_TEXT: Record<number, string> = {
  [FALL_NO_LANDING]: 'UPADEK',
  [FALL_BAD_LANDING]: 'UPADEK',
  [FALL_RISK]: 'UPADEK',
};

export function buildHud(s: TrainingSession, opts: { replay?: boolean; competition?: HudCompetition | null; athlete?: Athlete | null; country?: string; cue?: { text: string; now: boolean } | null } = {}): HudModel {
  const j = s.jump;
  const res = s.lastResult;
  const h = j.hill;
  // FIS convention: positive = headwind (pod narty). The sim's wind.value has the opposite sign (> 0 = tailwind, hurts).
  const windValue = -j.wind.value / 10;

  let light: LightState = 'green';
  if (s.stage === 'bar') light = j.barLimit && j.barTicks >= BAR_BLINK_TICKS ? 'blink' : 'red';

  let distance = '';
  if (res && res.finished && !res.disqualified) distance = f1(res.distanceDm);
  else if (s.stage === 'flight') distance = f1(Math.max(0, isModern(j) ? modernDistanceDm(j) : distanceDm(h, j.distX, j.posY)));

  let message = '';
  let messageKind: HudModel['messageKind'] = 'info';
  if (s.stage === 'bar') message = '→ / Enter: start';
  else if (s.stage === 'inrun' && j.takeoffTicks === 0) message = '↑: wybicie';
  else if (s.stage === 'done' && res?.disqualified) {
    message = 'DYSKWALIFIKACJA — Enter: dalej';
    messageKind = 'bad';
  } else if (res && (s.stage === 'outrun' || s.stage === 'done')) {
    const fell = res.fall !== 0;
    message = fell ? (FALL_TEXT[res.fall] ?? 'UPADEK') : s.newRecord ? 'REKORD SKOCZNI!' : '';
    messageKind = fell ? 'bad' : 'good';
    if (s.stage === 'done') message += (message ? ' — ' : '') + 'Enter: kolejny skok';
  }

  // Modern speeds have one decimal, Classic whole km/h
  const kmh = (v: number): string => v.toFixed(isModern(j) ? 1 : 0);
  const score = s.notesVisible && res?.score ? res.score : null;

  const c = opts.competition ?? null;
  const signed = (x10: number): string => (x10 > 0 ? '+' : '') + f1(x10);
  if (c) {
    if (c.cpu) {
      message = `${res && res.fall !== 0 ? 'UPADEK — ' : ''}Enter: pomiń · N: do mojego skoku`;
      messageKind = 'info';
    } else if (s.stage === 'bar') message = '→ / Enter: start · +/−: belka';
    else message = message.replace('Enter: kolejny skok', 'Enter: dalej');
  }

  // the coach's live hint of the first jumps
  if (opts.cue && (s.stage === 'inrun' || s.stage === 'flight')) {
    message = opts.cue.text;
    messageKind = opts.cue.now ? 'good' : 'info';
  }

  return {
    phase: s.stage,
    hillName: s.hill.def.name,
    hillCountry: opts.country ?? '',
    kPoint: h.kr,
    hillSize: s.hill.def.hs,
    gate: s.gate,
    wind: (windValue > 0 ? '+' : '') + windValue.toFixed(1),
    windValue,
    windStrength: Math.min(1, Math.abs(windValue) / 4.9),
    light,
    speed: j.phase === 'onBar' ? '' : kmh(jumpKmh(j)),
    takeoffSpeed: s.takeoffKmh === null ? '' : kmh(s.takeoffKmh),
    distance,
    notes: score ? formatNotes(score.judges) : null,
    points: score ? f1(c?.total ?? score.total) : '',
    stylePoints: score ? f1(score.style) : '',
    distancePoints: score ? f1(score.distancePoints) : '',
    sessionBest: s.sessionBest === null ? '–' : f1(s.sessionBest),
    hillRecord: s.hillRecord > 0 ? f1(s.hillRecord) : '–',
    newRecord: s.newRecord,
    message,
    messageKind,
    banner: opts.replay ? 'POWTÓRKA  (V / Esc: koniec)' : c ? c.round : s.testWind ? 'TEST: wiatr wymuszony, bez rekordu' : '',
    athlete: c?.athlete ?? opts.athlete ?? null,
    leader: c?.leader ?? null,
    rank: c?.rank ?? null,
    toBeat: c?.toBeat ?? null,
    toAdvance: c?.toAdvance ?? null,
    advanceLabel: c?.advanceLabel ?? 'do awansu',
    windPoints: c && c.windPoints !== null ? signed(c.windPoints) : null,
    gatePoints: c ? signed(c.gatePoints) + (c.gateFrom ? ` od ${c.gateFrom.toFixed(1)} m` : '') : null,
    duel: c?.duel ?? null,
  };
}

// What is running on the hill: the training session, a competition that drives it (docs/17) or a replay of its last jump.
import { CompetitionGame, type CompetitionGameOptions } from '../game/competitionGame';
import type { InputQueue } from '../game/input';
import type { PackRenderer } from '../game/render/pack/renderer';
import type { ReplayPlayer } from '../game/replay';
import type { TrainingSession } from '../game/session';
import type { Conditions } from '../game/conditions';
import { TIME_LABEL } from '../game/results';
import { welcome } from '../game/welcome';
import { $ } from './dom';
import type { Intro } from './intro';

export interface PlayContext {
  session: TrainingSession;
  renderer: PackRenderer;
  input: InputQueue;
  /** competitions exist in Modern only */
  modern: boolean;
  /** the hill list of the page */
  select: HTMLSelectElement;
  intro: Intro;
  /** the single competition started without options */
  defaultCompetition(): CompetitionGameOptions;
  hideResults(): void;
}

export type Play = ReturnType<typeof createPlay>;

export function createPlay({ session, renderer, input, modern, select, defaultCompetition, hideResults, intro }: PlayContext) {
  let competition: CompetitionGame | null = null;
  /** replay in progress (the live session is frozen meanwhile) */
  let player: ReplayPlayer | null = null;

  /** the surroundings the picture was last asked for */
  let shown = '';
  const setConditions = (c: Conditions): void => {
    const key = JSON.stringify(c);
    if (key === shown) return;
    shown = key;
    void renderer.configure({ season: c.season, time: c.time, precip: c.precip, stands: c.crowd });
  };
  const open = (c: Conditions, event?: Parameters<typeof welcome>[0]['event'], cup = false): void => {
    const def = session.hill.def;
    const time = c.time in TIME_LABEL ? `, ${TIME_LABEL[c.time as keyof typeof TIME_LABEL]}` : '';
    intro.start(
      welcome({ hill: def, conditions: c, seed: session.currentSeed, training: !competition, event, cup }),
      `${def.name} · K${def.kr} · HS${def.hs}${competition?.comp.roundIndex === 0 ? ` · kwalifikacje${time}` : ''}`,
    );
  };

  const syncControls = (): void => {
    select.value = String(session.hillIndex);
    $('gate').textContent = String(session.gate);
  };

  return {
    get competition(): CompetitionGame | null {
      return competition;
    },
    get player(): ReplayPlayer | null {
      return player;
    },
    current: (): TrainingSession => player?.session ?? session,
    syncControls,
    startCompetition(options?: CompetitionGameOptions): void {
      if (!modern || competition || player) return;
      competition = new CompetitionGame(session, options ?? defaultCompetition());
      const c = competition.conditions;
      setConditions(c);
      const { comp } = competition;
      open(c, comp.format !== 'single' ? comp.format : comp.ko ? 'tcs' : options?.championship ? 'championship' : undefined, !!options?.cup);
      input.clearAll();
      document.body.classList.add('competition');
      $('compBtn').textContent = 'Przerwij konkurs';
      select.disabled = true;
      syncControls();
    },
    /** training on the hill that is chosen */
    startTraining(c: Conditions): void {
      setConditions(c);
      open(c);
    },
    /** once a frame: the competition may be later in the day and before more people than its qualification */
    sync(): void {
      if (competition) setConditions(competition.conditions);
    },
    endCompetition(): void {
      intro.end();
      if (!competition) return;
      competition = null;
      player = null;
      session.endCompetition();
      input.clearAll();
      hideResults();
      document.body.classList.remove('competition');
      $('compBtn').textContent = 'Konkurs';
      select.disabled = false;
      syncControls();
    },
    startReplay(r: ReplayPlayer): void {
      player = r;
      input.clearAll();
    },
    stopReplay(): void {
      player = null;
      input.clearAll();
    },
  };
}

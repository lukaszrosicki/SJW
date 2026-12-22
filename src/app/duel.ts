// The challenge on the hill (game/challenge.ts): a jump to be sent as a link, or an answer to one that was opened. It runs on the
// training session; after every landing a panel tells the result and what can be done with it.
import { challengeIn, jumpText, packChallenge, sameHere, verdict, CHALLENGE_KEY, type Challenge } from '../game/challenge';
import type { Conditions } from '../game/conditions';
import { TIME_LABEL } from '../game/results';
import { ReplayPlayer } from '../game/replay';
import type { TrainingHill, TrainingSession } from '../game/session';
import type { Athlete } from '../sim/competition';
import type { PauseItem, PausePanel } from '../ui/pauseMenu';
import type { Play } from './play';

export interface DuelContext {
  session: TrainingSession;
  hills: TrainingHill[];
  play: Play;
  /** the panel over the game, which stands still meanwhile; every item closes it */
  ask(items: PauseItem[], panel: PausePanel): void;
  me(): Athlete;
  /** the outfit of the player as drawn */
  myLook(): string;
  leave(): void;
}

/** the page whose address the player sees: the game may stand in a frame of the site */
function outer(): Window {
  try {
    return window.parent.location.href ? window.parent : window;
  } catch {
    return window;
  }
}

/** the challenge of the address, taken out of it at once: a reload starts the game as usual */
export function openedChallenge(): Challenge | 'bad' | null {
  let found: Challenge | 'bad' | null = null;
  for (const w of new Set([window as Window, outer()])) {
    const c = challengeIn(w.location.hash);
    if (!c) continue;
    w.history.replaceState(null, '', w.location.pathname + w.location.search);
    found ??= c;
  }
  return found;
}

export type Duel = ReturnType<typeof createDuel>;

export function createDuel({ session, hills, play, ask, me, myLook, leave }: DuelContext) {
  let rival: Challenge | null = null;
  let conditions: Conditions | null = null;
  let tries = 0;
  /** the landing was talked about */
  let told = false;
  let watching = false;

  const mine = (): Challenge | null => {
    const r = session.lastResult;
    const replay = session.lastReplay;
    if (!r?.score || !replay || r.fall || !conditions) return null;
    const p = me();
    return { replay, season: conditions.season, time: conditions.time, precip: conditions.precip, name: p.name, country: p.country, look: myLook(), distanceDm: r.distanceDm, points: r.score.total, tries };
  };
  const linkOf = (c: Challenge): string => {
    const { origin, pathname } = outer().location;
    return `${origin}${pathname}#${CHALLENGE_KEY}=${packChallenge(c)}`;
  };
  const watch = (c: Challenge): void => {
    watching = true;
    play.startReplay(new ReplayPlayer(hills, c.replay));
  };
  const share = async (c: Challenge): Promise<void> => {
    const link = linkOf(c);
    let copied = true;
    try {
      await navigator.clipboard.writeText(link);
    } catch {
      copied = false;
    }
    ask([
      { label: 'Jeszcze jeden skok', run: () => session.restartJump(!rival) },
      { label: 'Wyjdź do menu', run: leave },
    ], { title: copied ? 'Link skopiowany' : 'Skopiuj link', lines: [`${jumpText(c.distanceDm, c.points)}. Wyślij link znajomym: skoczą z tej samej belki i przy tym samym wietrze.`], field: link });
  };
  const tell = (): void => {
    const own = mine();
    const items: PauseItem[] = [];
    if (own) items.push({ label: rival ? 'Odeślij swój skok' : 'Skopiuj link z wyzwaniem', note: rival ? 'link z Twoim wynikiem' : 'znajomi skoczą w tych samych warunkach', run: () => void share(own) });
    items.push({ label: 'Jeszcze raz', note: rival ? 'ta sama belka i wiatr' : 'nowy wiatr', run: () => session.restartJump(!rival) });
    const r = rival;
    if (r) items.push({ label: 'Zobacz skok rywala', run: () => watch(r) });
    items.push({ label: 'Wyjdź do menu', run: leave });
    const lines = [own ? `Twój skok: ${jumpText(own.distanceDm, own.points)}${tries > 1 ? `, próba ${tries}` : ''}` : 'Upadek. Ten skok się nie liczy.'];
    if (r) lines.push(`${r.name}: ${jumpText(r.distanceDm, r.points)}${r.tries > 1 ? `, próba ${r.tries}` : ''}`);
    ask(items, { title: own ? (r ? verdict(own.points, r) : 'Twój skok') : 'Jeszcze raz?', lines });
  };

  const begin = (c: Conditions, against: Challenge | null): void => {
    [rival, conditions, tries, told, watching] = [against, c, 0, false, false];
    session.stillBar = true;
    play.startTraining(c);
  };

  return {
    get active(): boolean {
      return conditions !== null;
    },
    /** the gate, the hill and the wind belong to the rival's jump */
    get fixed(): boolean {
      return conditions !== null && rival !== null;
    },
    /** the seed every jump of an answer takes */
    get seed(): number | null {
      return conditions && rival ? rival.replay.seed : null;
    },
    /** who jumps in the replay being shown */
    get shown(): Athlete | null {
      return watching && rival ? { name: rival.name, country: rival.country, look: rival.look } : null;
    },
    /** a jump to be sent; the hill is chosen */
    create: (c: Conditions): void => begin(c, null),
    accept(c: Challenge): boolean {
      const at = hills.findIndex((h) => h.def.id === c.replay.hillId);
      if (at < 0) return false;
      session.selectHill(at);
      session.setGate(c.replay.gate);
      session.setSeed(c.replay.seed);
      begin({ season: c.season, time: c.time, precip: c.precip, crowd: 'few' }, c);
      return true;
    },
    end(): void {
      [rival, conditions, watching] = [null, null, false];
      session.stillBar = false;
    },
    /** what the menu says about an opened link; null = its hill is not in this game */
    describe(c: Challenge): { title: string; lines: string[] } | null {
      const h = hills.find((x) => x.def.id === c.replay.hillId);
      if (!h) return null;
      const lines = [`${h.def.name} · K${h.def.kr} · HS${h.def.hs}`, `belka ${c.replay.gate}, ${c.season === 'summer' ? 'lato' : 'zima'}, ${TIME_LABEL[c.time as keyof typeof TIME_LABEL] ?? 'dzień'}`, `do pobicia: ${jumpText(c.distanceDm, c.points)}`];
      if (!sameHere(hills, c)) lines.push('Ta gra liczy ten skok trochę inaczej niż gra rywala, więc wyniku nie da się potwierdzić.');
      return { title: `Wyzwanie: ${c.name}`, lines };
    },
    /** once a tick, before the game takes its input */
    tick(): void {
      if (!conditions) return;
      if (play.player) {
        if (play.player.finished) play.stopReplay();
        return;
      }
      if (watching) [watching, told] = [false, false];
      if (session.stage !== 'done') {
        if (told || !tries) tries++;
        told = false;
        return;
      }
      if (told) return;
      told = true;
      tell();
    },
  };
}

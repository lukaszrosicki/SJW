// The keyboard and the buttons around the picture: who gets a key (menu, panel, tables, jump) and the game commands.
import { DEV_TOOLS } from '../devMode';
import { isGameKey, mapKey, type InputQueue } from '../game/input';
import type { GameLoop } from '../game/loop';
import type { PackRenderer } from '../game/render/pack/renderer';
import { ReplayPlayer } from '../game/replay';
import type { KeyValueStore, TrainingHill, TrainingSession } from '../game/session';
import { MENU_FIELD_KEYS } from '../ui/menu';
import type { DevPack } from './devPack';
import { $ } from './dom';
import type { Duel } from './duel';
import { installFullscreen } from './fullscreen';
import type { Intro } from './intro';
import type { PauseItem, PauseMenu, PausePanel } from '../ui/pauseMenu';
import type { Menus } from './menus';
import type { Play } from './play';
import type { Screen } from './screen';
import type { SoundControls } from './sound';

export interface KeysContext {
  intro: Intro;
  pause: PauseMenu;
  session: TrainingSession;
  hills: TrainingHill[];
  store: KeyValueStore | null;
  renderer: PackRenderer;
  input: InputQueue;
  loop: GameLoop;
  play: Play;
  duel: Duel;
  menus: Menus;
  screen: Screen;
  sound: SoundControls;
  devPack: DevPack;
  /** the hill list of the page */
  select: HTMLSelectElement;
}

export function installKeys({ intro, pause, session, hills, store, renderer, input, loop, play, duel, menus, screen, sound, devPack, select }: KeysContext): { runCommand(c: string): void; ask(items: PauseItem[], panel: PausePanel): void; resume(): void } {
  const { menu, results } = menus;
  const { syncControls } = play;

  /** the pause asks what next: go on, jump again, leave */
  const setPaused = (p: boolean): void => {
    if (p && (menu.open || menus.browsing)) return;
    loop.setPaused(p);
    input.clearAll();
    if (!p) return pause.hide();
    const then = (run: () => void) => (): void => {
      setPaused(false);
      run();
    };
    const items: PauseItem[] = [{ label: 'Graj dalej', run: then(() => {}) }];
    if (!play.competition && !play.player) {
      if (session.stage !== 'bar') items.push({ label: 'Powtórz skok', note: 'ten skok się nie liczy', run: then(() => session.restartJump(false)) });
      if (!duel.fixed) items.push({ label: 'Inna skocznia lub pogoda', run: then(menus.changeTraining) });
    }
    items.push({ label: 'Wyjdź do menu', note: menus.leaveNote(), run: then(menus.leaveToMenu) });
    pause.show(items);
  };
  /** a panel of its own in place of the pause */
  const ask = (list: PauseItem[], panel: PausePanel): void => {
    loop.setPaused(true);
    input.clearAll();
    pause.show(list.map((i) => ({ ...i, run: () => (setPaused(false), i.run()) })), panel);
  };
  menus.askToLeave = () => setPaused(true);
  $('menuKey').addEventListener('click', () => ($('menuKey').blur(), setPaused(true)));
  window.addEventListener('blur', () => input.clearAll());
  $('pauseBtn').addEventListener('click', () => setPaused(!loop.paused));

  const full = installFullscreen(() => !loop.paused && setPaused(true));

  const runCommand = (c: string): void => {
    const { player, competition } = play;
    if (duel.fixed && ['gateUp', 'gateDown', 'newWind', 'hillPrev', 'hillNext'].includes(c)) return; // the rival's gate and wind
    if (player && c !== 'pause' && c !== 'snow' && c !== 'replay' && c !== 'sound') return; // gate, hill and wind belong to the live session
    // in a competition the gate keys only work for the player's own jump; hill and wind belong to the competition
    if (competition && (c === 'newWind' || c === 'hillPrev' || c === 'hillNext' || ((c === 'gateUp' || c === 'gateDown') && !competition.playerOnBar))) return;
    switch (c) {
      case 'pause':
        setPaused(!loop.paused);
        break;
      case 'sound':
        sound.toggleMute();
        break;
      case 'snow':
        renderer.toggleSnow();
        devPack.pullFromGame();
        devPack.writeUrl();
        break;
      case 'replay':
        if (player) play.stopReplay();
        else if (session.lastReplay && (session.stage === 'bar' || session.stage === 'done')) {
          play.startReplay(new ReplayPlayer(hills, session.lastReplay, store));
        }
        break;
      case 'gateUp':
        session.setGate(session.gate + 1);
        break;
      case 'gateDown':
        session.setGate(session.gate - 1);
        break;
      case 'newWind':
        session.newWind();
        break;
      case 'skip':
        competition?.skip();
        break;
      case 'hillPrev':
        session.selectHill(session.hillIndex - 1);
        break;
      case 'hillNext':
        session.selectHill(session.hillIndex + 1);
        break;
    }
    syncControls();
  };

  window.addEventListener('keydown', (e) => {
    if (e.code === 'F1' && DEV_TOOLS) {
      e.preventDefault();
      devPack.togglePanel();
      return;
    }
    if (e.code === 'KeyF' && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey && !(e.target instanceof HTMLInputElement)) {
      e.preventDefault();
      full.toggle();
      return;
    }
    // the start menu takes the keys
    if (menu.open) {
      // a text field of the menu (a player's name) types everything but the menu keys
      if (e.target instanceof HTMLInputElement && e.target.closest('#menu') && !MENU_FIELD_KEYS.includes(e.code)) return;
      if (!e.ctrlKey && !e.metaKey && !e.altKey && !(e.target instanceof HTMLElement && e.target.closest('#dev')) && !e.code.startsWith('F')) {
        e.preventDefault();
        if (e.code === 'KeyM') sound.toggleMute();
        else if (!e.repeat || e.code.startsWith('Arrow')) menu.key(e.code);
      }
      return;
    }
    if (pause.open) {
      if ((e.ctrlKey || e.metaKey) && e.target instanceof HTMLInputElement) return; // the link is copied by hand
      e.preventDefault();
      if (e.code === 'Escape' || e.code === 'KeyP') setPaused(false);
      else if (!e.repeat) pause.key(e.code);
      return;
    }
    // any key ends the welcome; it does nothing else
    if (intro.active && !e.ctrlKey && !e.metaKey && !e.altKey) {
      e.preventDefault();
      if (e.code === 'KeyM') sound.toggleMute();
      else if (!e.repeat) intro.end();
      return;
    }
    // the panel owns the keys while it has the focus; the game gets them back as soon as the focus leaves it
    if (e.target instanceof HTMLElement && e.target.closest('#dev')) {
      if (e.code === 'Escape') e.target.blur();
      return;
    }
    // step 4b: the season tables from the menu: Esc back, the rest like any table
    if (menus.browsing) {
      e.preventDefault();
      if (e.code === 'Escape') menus.closeBrowse();
      else if (!e.repeat || !e.code.endsWith('Enter')) results.key(e.code);
      return;
    }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.shiftKey && (e.code === 'Minus' || e.code === 'Equal')) {
      // Shift+- / Shift+=: screen scale N; plain -/= stay the start gate
      e.preventDefault();
      void renderer.stepRes(e.code === 'Equal' ? 1 : -1).then(() => {
        screen.fit();
        devPack.resolutionStepped();
      });
      return;
    }
    if (e.target instanceof HTMLSelectElement && mapKey(e.code, e.key)) {
      // The hill list keeps focus after the mouse closes it without a change; it must not eat the game's keys
      // (arrows would change the hill instead of steering the jumper). Hills: [ ] / PgUp / PgDn.
      e.target.blur();
      e.preventDefault();
    }
    if (isGameKey(e.code)) e.preventDefault();
    const { player, competition } = play;
    // Esc stops the game and asks (it ends a replay at once)
    if (e.code === 'Escape' && !player) {
      e.preventDefault();
      if (!e.repeat) setPaused(true);
      return;
    }
    // a results table is up: it takes the keys (scroll, Enter, N)
    // (a held Enter must not run through the tables)
    if (competition?.view && !loop.paused && ((e.repeat && e.code.endsWith('Enter')) || results.key(e.code))) {
      e.preventDefault();
      return;
    }
    if (loop.paused && e.code !== 'KeyP') return;
    const m = input.down(e.code, e.key);
    if (m?.command) runCommand(m.command);
    if (m?.event === 'enter' || m?.event === 'escape') (document.activeElement as HTMLElement | null)?.blur?.();
  });
  window.addEventListener('keyup', (e) => input.up(e.code));

  select.addEventListener('change', () => {
    session.selectHill(Number(select.value));
    syncControls();
    select.blur();
  });
  $('gateUp').addEventListener('click', () => runCommand('gateUp'));
  $('gateDown').addEventListener('click', () => runCommand('gateDown'));
  $('wind').addEventListener('click', () => runCommand('newWind'));
  $('soundBtn').addEventListener('click', () => runCommand('sound'));
  $('speaker').addEventListener('click', () => ($('speaker').blur(), sound.toggleMute()));
  $('soundVol').addEventListener('input', () => sound.set({ volume: Number($<HTMLInputElement>('soundVol').value) / 100, muted: false }));
  // the slider gives the keys back to the jump
  $('soundVol').addEventListener('change', () => $('soundVol').blur());
  for (const id of ['gateUp', 'gateDown', 'wind', 'pauseBtn', 'soundBtn']) $(id).addEventListener('mouseup', () => $(id).blur());

  return { runCommand, ask, resume: () => setPaused(false) };
}

// Ski Jump World: the game page. Wiring only: the parts are in src/app/.
import { startAliveClient } from './aliveClient';
import { createDevPack } from './app/devPack';
import { $, randomSeed } from './app/dom';
import { createDuel, openedChallenge } from './app/duel';
import { installKeys } from './app/keys';
import { Intro } from './app/intro';
import { createLook } from './app/look';
import { createMenus, type Menus } from './app/menus';
import { createPlay } from './app/play';
import { createScreen } from './app/screen';
import { createSound, soundTestFrom } from './app/sound';
import { createOverlays, installDebugHook, installEditorSetters, installTestHooks } from './app/testHooks';
import { snapshotOf } from './audio/director';
import { devSearch } from './devMode';
import { loadAssets } from './game/assets';
import { loadAthletePack } from './game/athletePackStore';
import { hillLines } from './game/hillLines';
import { Coach, type CoachWatch } from './game/coach';
import { buildHud } from './game/hud';
import { InputQueue } from './game/input';
import { startLoop } from './game/loop';
import { PackRenderer } from './game/render/pack/renderer';
import { lerpView } from './game/render/renderer';
import { TrainingSession, type KeyValueStore, type Ruleset } from './game/session';
import { setActiveAthletePack } from './sim/competition';
import { createPauseMenu } from './ui/pauseMenu';
import { createCoachPanel } from './ui/coachPanel';
import { parseDevState } from './ui/devState';
import { setJumperFrames } from './ui/jumperArt';
import { userStore } from './userStore';
import { setDraftTexts } from './vector/svgLayers';

/** The game ships as Modern (user, 2026-11-26); Classic is a developer switch, ?physics=classic. */
function rulesetFrom(search: string): Ruleset {
  return new URLSearchParams(search).get('physics') === 'classic' ? 'classic' : 'modern';
}

function safeStore(): KeyValueStore | null {
  try {
    const s = window.localStorage;
    s.getItem('sj2027.probe');
    return s;
  } catch {
    return null; // private mode / blocked storage: records live for this session only
  }
}

const esc = (s: string): string => s.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c] as string);

async function main(): Promise<void> {
  /** the switches of the address bar: none in the release build (devMode.ts) */
  const SEARCH = devSearch();
  const query = new URLSearchParams(SEARCH);
  void startAliveClient();
  const dev = parseDevState(SEARCH);
  /** an answer to a challenge jumps in the rival's wind every time (set below, with the duel) */
  let duelSeed = (): number | null => null;
  /** `?seed=` is the seed of the first jump only */
  let linkSeed = dev.seed;
  const seedSource = (): number => {
    if (duelSeed() !== null) return duelSeed()!;
    if (linkSeed === null) return randomSeed();
    const v = linkSeed;
    linkSeed = null;
    return v;
  };
  const wanted = rulesetFrom(SEARCH);
  TrainingSession.smoothTrack = dev.pack.smooth; // H2: smooth drawing track (render only)
  const draft = query.get('draft') === '1';
  if (draft && window.parent !== window) {
    // the style editor's test jump: its drawings are not on disk
    const host = window.parent as Window & { styleEditor?: { svg: { texts: Map<string, string> } } };
    setDraftTexts((f) => host.styleEditor?.svg.texts.get(f));
  }
  await userStore(); // the player's own hills and styles (saved by the editors in this browser)
  const assets = await loadAssets(import.meta.env.BASE_URL, { draft });
  const store = safeStore();
  setActiveAthletePack(loadAthletePack(store)); // the player's own CPU jumpers, if any (none = fictional generator)
  // Modern plays only the classic-generator hills (step A, docs/10 §2). A hill asked for by link that Modern cannot play
  // (a hand-drawn or FIS draft from the editor) opens in Classic unless ?physics=modern is explicit.
  const modernHills = assets.hills.filter((h) => h.modernDeg !== undefined);
  const askedOther = dev.hill !== null && assets.hills.some((h) => h.def.id === dev.hill) && !modernHills.some((h) => h.def.id === dev.hill);
  const modern = wanted === 'modern' && modernHills.length > 0 && !(askedOther && !query.has('physics'));
  const hills = modern ? modernHills : assets.hills;
  const session = new TrainingSession(hills, seedSource, store, { ruleset: modern ? 'modern' : 'classic' });
  const hillAt = dev.hill ? hills.findIndex((h) => h.def.id === dev.hill) : -1;
  if (hillAt >= 0) session.selectHill(hillAt);
  if (dev.gate !== null) session.setGate(dev.gate);
  if (dev.wind !== null || !dev.gusts) session.setTestWind({ ms: dev.wind, gusts: dev.gusts });
  const input = new InputQueue();
  const renderer = new PackRenderer($<HTMLCanvasElement>('view'), assets);
  // the closures look at parts made further down; nothing calls them before the game is up
  const devPack = createDevPack({
    dev, assets, renderer, session, hills,
    competing: () => play.competition !== null,
    replaying: () => play.player !== null,
    syncControls: () => play.syncControls(),
    fit: () => screen.fit(),
    replay: () => keys.runCommand('replay'),
  });
  devPack.ensureOffset();
  document.body.classList.add('pack-full');
  renderer.cfgTransform = devPack.effectiveCfg;
  renderer.setView(devPack.packView());
  // ?stands= forces how full the stands are, in the picture and in the sound
  await renderer.configure({ overlay: { profile: dev.pack.lines, zone: dev.pack.zone }, precip: dev.snow, light: dev.light, stands: soundTestFrom(query).attendance ?? null });
  const look = await createLook(renderer, store, SEARCH);
  setJumperFrames(await renderer.jumperFrames()); // the athlete in the menus is the one of the game
  const overlays = createOverlays({ dev, renderer, look, query });
  const sound = createSound(renderer, store, query);
  installEditorSetters({ dev, renderer, look, sound });

  let loadedFor = session.hill.profile;
  await renderer.load(session.hill.def, loadedFor);

  const select = $<HTMLSelectElement>('hill');
  hills.forEach((h, i) => select.add(new Option(`${i + 1}. ${h.def.name} (K${h.def.kr})`, String(i))));
  const screen = createScreen(renderer, store, SEARCH);

  // ---- single competition (docs/17): Modern only; it drives the training session while it runs ----
  const intro = new Intro();
  const pause = createPauseMenu($('pause'));
  const play = createPlay({
    intro, session, renderer, input, modern, select,
    defaultCompetition: () => menus.singleCompetition(),
    hideResults: () => menus.results.show(null),
  });
  play.syncControls();
  const duel = createDuel({
    session, hills, play,
    ask: (items, panel) => keys.ask(items, panel),
    me: () => menus.player,
    myLook: () => look.shown,
    leave: () => menus.leaveToMenu(),
  });
  duelSeed = () => duel.seed;
  const countryOf = (id: string): string | undefined => assets.pack.get(id)?.config.vector?.build?.country;
  const coach = new Coach(store);
  const menus: Menus = createMenus({
    coach, search: SEARCH, dev, store, hills, session, input, modern, play, duel, screen, sound,
    countryOf,
  });

  const coachPanel = createCoachPanel($('coach'));

  const loop = startLoop({
    tick: () => {
      const ti = input.take();
      if (!menus.menu.open && !intro.active) duel.tick();
      const { player, competition } = play;
      if (menus.menu.open || menus.browsing || intro.active) {
        // the jump behind the menu (and the season tables) stands still
      } else if (player) {
        if (ti.event === 'enter' || ti.event === 'escape') play.stopReplay();
        else player.tick();
      } else if (competition) {
        competition.tick(ti);
        if (competition.closed) menus.competitionClosed();
        else play.syncControls();
      } else {
        session.tick(ti);
      }
      const s = play.current();
      renderer.tick(renderer.camera(s.view), s.jump.wind.value);
    },
    render: (alpha) => {
      const s = play.current();
      const { player, competition } = play;
      const live = player ? null : competition;
      if (!player && !competition) devPack.ensureOffset();
      if (s.hill.profile !== loadedFor) {
        loadedFor = s.hill.profile;
        void renderer.load(s.hill.def, loadedFor);
      }
      play.sync();
      const zoom = intro.frame(renderer.ready && loadedFor === renderer.loadedProfile);
      const view = lerpView(s.prevView, s.view, alpha);
      const t0 = performance.now();
      // step 4b: the TV lines of the jumper on the bar and the hill record, painted on the landing slope
      const lines = live ? live.lines() : null;
      look.sync(live, (duel.shown ?? menus.player).look ?? null);
      // the picture of the menu covers the whole window: nothing of the hill would be seen
      if (!menus.menu.open) renderer.draw(view, renderer.camera(view), alpha, { recordFlag: s.recordFlag, zoom, slopeMarks: hillLines(lines, s.hillRecord > 0 ? s.hillRecord / 10 : null) });
      overlays.perfTick(performance.now() - t0);
      overlays.contrastTick();
      sound.game.update(snapshotOf(s, !!player), {
        hill: assets.pack.get(s.hill.def.id)?.config,
        attendance: renderer.attendance,
        style: renderer.shownStyle,
        falling: renderer.precip > 0,
        paused: loop.paused,
      });
      const comp = live?.hud() ?? null;
      // the coach talks to a human only, and not over a menu or a table
      const quiet = intro.active || !!player || menus.menu.open || menus.browsing || !!live?.view || (live !== null && (!comp || comp.cpu));
      const watch: CoachWatch = { athlete: quiet ? null : (comp?.athlete ?? menus.player).name, duel: comp?.duel ?? null };
      screen.renderHud(buildHud(s, { replay: !!player, competition: comp, athlete: duel.shown ?? menus.player, country: countryOf(s.hill.def.id), cue: coach.cue(s, watch) }));
      coachPanel(coach.card(s, watch), menus.coachFace);
      menus.results.show(intro.active ? null : (competition?.view ?? menus.browseView()));
      $('hud').style.visibility = intro.active ? 'hidden' : '';
    },
  });

  installTestHooks({ assets, renderer, session, loop, watching: overlays.watching });
  devPack.mountPanel();
  const keys = installKeys({ intro, pause, session, hills, store, renderer, input, loop, play, duel, menus, screen, sound, devPack, select });

  const opened = modern ? openedChallenge() : null;
  window.addEventListener('hashchange', () => {
    const c = modern ? openedChallenge() : null;
    if (c) (keys.resume(), menus.leaveToMenu(), menus.challengeOpened(c));
  });
  // developer links (a mode, a hill, the editor's draft) go straight into the game
  if (opened) menus.challengeOpened(opened);
  else if (query.get('mode') === 'comp') play.startCompetition();
  else if (!query.has('mode') && !query.has('hill') && !query.has('draft')) menus.mainMenu();

  installDebugHook({ session, loop, renderer, sound, play, menus });
}

main().catch((e: unknown) => {
  document.body.innerHTML = `<div id="err">Błąd ładowania: ${esc(String(e))}</div>`;
  console.error(e);
});

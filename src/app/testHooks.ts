// What the editors and tools/shot.mjs reach for on `window`, and the two developer overlays (contrast, frame counter).
// The names and the behaviour of the hooks are a contract with src/editor/ and tools/shot.mjs.
import type { SoundTest, SoundsFile } from '../audio/settings';
import { DEV_TOOLS } from '../devMode';
import type { Assets } from '../game/assets';
import { runBenchmark, runContrastTest } from '../game/bench';
import type { GameLoop } from '../game/loop';
import { contrastText } from '../game/render/jumper/contrast';
import { coverText } from '../game/render/jumper/coverage';
import type { LookPrefs } from '../game/render/jumper/look';
import type { PackRenderer } from '../game/render/pack/renderer';
import type { TrainingSession } from '../game/session';
import { takeShot, type ShotCam } from '../game/shot';
import type { DevState } from '../ui/devState';
import type { LightStyleId } from '../vector/light/styles';
import { $ } from './dom';
import type { Look } from './look';
import type { Menus } from './menus';
import type { Play } from './play';
import type { SoundControls } from './sound';

/** the editor's test jump bar calls these in its iframe */
export function installEditorSetters({ dev, renderer, look, sound }: { dev: DevState; renderer: PackRenderer; look: Look; sound: SoundControls }): void {
  Object.assign(window, {
    sjSetLook: (p: LookPrefs): void => look.apply(p),
    /** the lighting style (null = the hill's own) */
    sjSetLight: (v: DevState['light']): void => {
      dev.light = v;
      void renderer.configure({ light: v });
    },
    /** the sounds of the running test jump */
    sjSetSound: (test: SoundTest, shared: SoundsFile): void => {
      void renderer.configure({ stands: test.attendance ?? null });
      sound.game.setTest(test);
      sound.game.setShared(shared);
    },
  });
}

export type Overlays = ReturnType<typeof createOverlays>;

export function createOverlays({ dev, renderer, look, query }: { dev: DevState; renderer: PackRenderer; look: Look; query: URLSearchParams }) {
  // contrast warning: in the editor's test jump (?draft=1) or with ?contrast=1
  const watching = query.get('contrast') === '1' || (query.get('draft') === '1' && query.get('contrast') !== '0');
  renderer.watchContrast(watching);
  let contrastEl: HTMLDivElement | null = null;
  const contrastTick = (): void => {
    const s = renderer.contrastSummary();
    const cover = renderer.coverSummary();
    if (!s) return;
    if (!contrastEl) {
      contrastEl = document.createElement('div');
      contrastEl.id = 'contrast';
      contrastEl.style.cssText = 'position:fixed;left:6px;bottom:6px;z-index:25;max-width:70vw;padding:3px 8px;border-radius:4px;border:1px solid transparent;background:rgba(0,0,0,.72);font:12px ui-monospace,Consolas,monospace;white-space:pre-line;pointer-events:none';
      document.body.append(contrastEl);
    }
    // what the layers in front hide is a report of its own, shown only when there are such layers
    const text = contrastText(s, look.prefs.outline > 0) + (cover?.layers ? `\n${coverText(cover)}` : '');
    if (contrastEl.textContent === text) return;
    contrastEl.textContent = text;
    const warn = s.warning === true || !!cover?.warning;
    contrastEl.style.color = warn ? '#ffd23f' : s.warning === null ? '#cfd8e8' : '#8fe89a';
    contrastEl.style.borderColor = warn ? '#ffd23f' : 'transparent';
  };

  // ---- H2: live counter (fps, ms per frame, layer memory) in the corner: F1 panel or ?perf=1 ----
  let perfEl: HTMLDivElement | null = null;
  const perfAcc = { frames: 0, draw: 0, t0: performance.now() };
  const perfTick = (drawMs: number): void => {
    if (!dev.pack.perf) {
      perfEl?.remove();
      perfEl = null;
      return;
    }
    if (!perfEl) {
      perfEl = document.createElement('div');
      perfEl.style.cssText = 'position:fixed;top:4px;right:4px;z-index:30;padding:2px 6px;background:rgba(0,0,0,.65);color:#9f9;font:12px ui-monospace,Consolas,monospace;pointer-events:none';
      document.body.append(perfEl);
    }
    perfAcc.frames++;
    perfAcc.draw += drawMs;
    const now = performance.now();
    if (now - perfAcc.t0 >= 500) {
      const fps = (perfAcc.frames * 1000) / (now - perfAcc.t0);
      const est = renderer.info()?.estimate;
      perfEl.textContent = `${fps.toFixed(0)} fps · ${(1000 / fps).toFixed(1)} ms/klatkę · rysowanie ${(perfAcc.draw / perfAcc.frames).toFixed(2)} ms${est ? ` · warstwy ${est.mb.toFixed(0)} MB` : ''}`;
      perfEl.style.color = fps >= 58 ? '#9f9' : fps >= 30 ? '#fd3' : '#f66';
      perfAcc.frames = 0;
      perfAcc.draw = 0;
      perfAcc.t0 = now;
    }
  };

  return { watching, contrastTick, perfTick };
}

export interface TestHooksContext {
  assets: Assets;
  renderer: PackRenderer;
  session: TrainingSession;
  loop: GameLoop;
  /** the contrast watch as the address bar asked for it (restored after a measurement) */
  watching: boolean;
}

export function installTestHooks({ assets, renderer, session, loop, watching }: TestHooksContext): void {
  /** H2: benchmark for the editor / the panel: the ideal jump of the current hill, played back and drawn 600 times */
  const bench = async (frames?: number): Promise<unknown> => {
    const was = loop.paused;
    loop.setPaused(true);
    renderer.watchContrast(false); // its pixel read-backs must not count into the frame times
    try {
      const r = await runBenchmark({ assets, renderer, hillId: session.hill.def.id, frames });
      const info = renderer.info();
      return { ...r, fov: info?.fov.w ?? 320, fovH: info?.fov.h ?? 200, n: info?.n ?? 1, layers: info?.layers.length ?? 0, memMB: info?.estimate.mb ?? 0, vector: info?.vector ?? null };
    } finally {
      renderer.watchContrast(watching);
      loop.setPaused(was);
    }
  };
  (window as unknown as { sjBench: typeof bench }).sjBench = bench;
  /** G0: reference pictures for `npm run shot` (developer builds only) */
  if (DEV_TOOLS) {
    (window as unknown as { sjShot: unknown }).sjShot = (cam: ShotCam, light: LightStyleId): Promise<string> => {
      loop.setPaused(true);
      return takeShot({ assets, renderer, canvas: $<HTMLCanvasElement>('view'), hillId: session.hill.def.id, cam, light });
    };
  }
  /** the editor's "Skok testowy": the contrast of the jump flying now / last flown, and a contrast test on the ideal jump */
  const contrastNow = (): unknown => renderer.contrastSummary();
  const coverNow = (): unknown => renderer.coverSummary();
  /** what the last contrast test saw of the layers in front of the jumper */
  let testedCover: unknown = null;
  const contrastTest = async (): Promise<unknown> => {
    const was = loop.paused;
    loop.setPaused(true);
    try {
      const r = await runContrastTest({ assets, renderer, hillId: session.hill.def.id, gate: session.gate });
      testedCover = renderer.coverSummary();
      return r;
    } finally {
      renderer.watchContrast(false);
      renderer.watchContrast(watching);
      loop.setPaused(was);
    }
  };
  Object.assign(window, { sjContrast: contrastNow, sjContrastTest: contrastTest, sjCover: coverNow, sjTestedCover: (): unknown => testedCover });
}

/** debug / verification hook (read-only snapshot) */
export function installDebugHook({ session, loop, renderer, sound, play, menus }: { session: TrainingSession; loop: GameLoop; renderer: PackRenderer; sound: SoundControls; play: Play; menus: Menus }): void {
  (window as unknown as { __sj: unknown }).__sj = {
    session,
    loop,
    renderer,
    sound: sound.game,
    get player() {
      return play.player;
    },
    get competition() {
      return play.competition;
    },
    get season() {
      return menus.season;
    },
    menu: menus.menu,
  };
}

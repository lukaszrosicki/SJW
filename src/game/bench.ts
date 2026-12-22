// H2: benchmark of the pack renderer on the current settings: the scripted ideal jump of the hill, played back tick by tick,
// 600 frames drawn one after another (not paced by the display), each timed including a 1-pixel read-back so that the GPU work
// is inside the measurement. Returns the frame time statistics and how long loading the layers took.
import type { Assets } from './assets';
import { lerpView } from './render/renderer';
import { makeReplay, ReplayPlayer } from './replay';
import { finishOutrun, playScriptedJump } from './scripted';
import { TrainingSession } from './session';
import type { TickInput } from './input';
import type { PackRenderer } from './render/pack/renderer';
import { PERF, frameStats, type FrameStats } from './render/pack/perf';
import type { ContrastSummary } from './render/jumper/contrast';

export interface BenchResult {
  stats: FrameStats;
  /** loading every layer from scratch (files + brightness / mirror + tiles + sprites), ms */
  loadMs: number;
  /** the raw frame times, ms */
  times: number[];
}

/** lets the page breathe without a timer (timers are throttled to 1 s in a background tab) */
const yieldToPage = (): Promise<void> =>
  new Promise((res) => {
    const ch = new MessageChannel();
    ch.port1.onmessage = () => {
      ch.port1.close();
      res();
    };
    ch.port2.postMessage(0);
  });

export function recordIdealJump(assets: Assets, hillId: string, gate = 15, seed = 7) {
  const s = new TrainingSession(assets.hills, () => seed, null);
  const at = assets.hills.findIndex((h) => h.def.id === hillId);
  if (at < 0) throw new Error(`unknown hill ${hillId}`);
  s.selectHill(at);
  s.setGate(gate);
  const rec: TickInput[] = [];
  const orig = s.tick.bind(s);
  s.tick = (i: TickInput): void => {
    rec.push(i);
    orig(i);
  };
  playScriptedJump(s);
  finishOutrun(s);
  return makeReplay(seed, hillId, gate, rec);
}

/**
 * The contrast test of the editor's "Skok testowy": the scripted ideal jump of the hill drawn tick by tick from the bar to
 * the end of the run-out with the contrast measurement on (contrast.ts), so the verdict covers the whole flight of the jumper
 * in the outfit chosen now. Returns the summary of that one jump.
 */
export async function runContrastTest(o: { assets: Assets; renderer: PackRenderer; hillId: string; gate?: number; seed?: number }): Promise<ContrastSummary | null> {
  const replay = recordIdealJump(o.assets, o.hillId, o.gate ?? 15, o.seed ?? 7);
  const player = new ReplayPlayer(o.assets.hills, replay, null);
  o.renderer.watchContrast(false);
  o.renderer.watchContrast(true); // fresh trackers for this jump (contrast and cover)
  for (let i = 0; i < 5000 && !player.finished; i++) {
    player.tick();
    const s = player.session;
    o.renderer.tick(o.renderer.camera(s.view), s.jump.wind.value);
    o.renderer.draw(s.view, o.renderer.camera(s.view), 1, { recordFlag: s.recordFlag });
    if (i % 40 === 39) await yieldToPage();
  }
  return o.renderer.contrastSummary();
}

export async function runBenchmark(o: { assets: Assets; renderer: PackRenderer; hillId: string; frames?: number; onProgress?: (done: number, total: number) => void }): Promise<BenchResult> {
  const frames = o.frames ?? PERF.benchFrames;
  const t0 = performance.now();
  await o.renderer.configure({ reloadFiles: true });
  const loadMs = performance.now() - t0;
  const replay = recordIdealJump(o.assets, o.hillId);
  let player = new ReplayPlayer(o.assets.hills, replay, null);
  const times: number[] = [];
  for (let i = 0; i < frames; i++) {
    if (player.finished) player = new ReplayPlayer(o.assets.hills, replay, null);
    player.tick();
    const s = player.session;
    o.renderer.tick(o.renderer.camera(s.view), s.jump.wind.value);
    const view = lerpView(s.prevView, s.view, 0.5);
    const t = performance.now();
    o.renderer.draw(view, o.renderer.camera(view), 0.5, { recordFlag: s.recordFlag });
    o.renderer.flush();
    times.push(performance.now() - t);
    if (i % 20 === 19) {
      o.onProgress?.(i + 1, frames);
      await yieldToPage();
    }
  }
  return { stats: frameStats(times), loadMs, times };
}

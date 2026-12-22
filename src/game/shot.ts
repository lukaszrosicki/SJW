// G0 (docs/22): fixed reference views of a hill for `npm run shot` (tools/shot.mjs). The camera follows the jumper of one
// scripted jump, so "before" and "after" pictures are taken from the same place. Developer builds only; render only.
import type { Assets } from './assets';
import { playScriptedJump, finishOutrun } from './scripted';
import { TrainingSession, type JumperView } from './session';
import type { PackRenderer } from './render/pack/renderer';
import type { LightStyleId } from '../vector/light/styles';

export const SHOT_CAMS = ['start', 'k', 'outrun'] as const;
export type ShotCam = (typeof SHOT_CAMS)[number];

/** the "k" view is taken when the jumper is at this part of the way from the edge to the K point */
const K_AT = 0.9;
const SEED = 7;

/** the jumper at the three places, from one scripted jump on the game's physics */
function shotViews(assets: Assets, hillId: string): Record<ShotCam, JumperView> {
  const modern = assets.hills.filter((h) => h.modernDeg !== undefined);
  const isModern = modern.some((h) => h.def.id === hillId);
  const hills = isModern ? modern : assets.hills;
  const s = new TrainingSession(hills, () => SEED, null, { ruleset: isModern ? 'modern' : 'classic' });
  s.selectHill(hills.findIndex((h) => h.def.id === hillId));
  const start: JumperView = { ...s.view };
  const seen: JumperView[] = [];
  const tick = s.tick.bind(s);
  s.tick = (i): void => {
    tick(i);
    seen.push({ ...s.view });
  };
  playScriptedJump(s);
  finishOutrun(s);
  const pack = assets.pack.get(hillId);
  const profile = s.hill.profile;
  const kx = pack?.imp.report.K ? profile.takeoffEdgeX + pack.imp.report.K.x / (profile.pk / 4) : profile.takeoffEdgeX;
  const at = profile.takeoffEdgeX + (kx - profile.takeoffEdgeX) * K_AT;
  const outrun = seen[seen.length - 1] ?? start;
  return { start, k: seen.find((v) => v.x >= at) ?? outrun, outrun };
}

/** draws one view in the given light and returns the game's canvas as a PNG data URL (no HUD) */
export async function takeShot(o: { assets: Assets; renderer: PackRenderer; canvas: HTMLCanvasElement; hillId: string; cam: ShotCam; light: LightStyleId }): Promise<string> {
  await o.renderer.configure({ light: o.light, precip: 0 });
  const view = shotViews(o.assets, o.hillId)[o.cam];
  // the clock of the animations (clouds, flags, crowd) stands still: the same scene gives the same picture
  const now = performance.now;
  performance.now = () => 0;
  try {
    o.renderer.draw(view, o.renderer.camera(view), 1, { recordFlag: null });
    return o.canvas.toDataURL('image/png');
  } finally {
    performance.now = now;
  }
}

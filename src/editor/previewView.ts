// The view the editor previews show: the FOV preset (16:10) played in a given game window. The game fills the window at the
// same N (viewOptions.ts resolveView), so the previews are worked out with the same rule for a few common windows (at a device
// pixel ratio of 1); "stałe 16:10" is the old fixed view. Editor state only: it is not saved with the hill.
import { fovOf, resolveView, type Fov } from '../game/render/pack/viewOptions';

export type PreviewWindow = 'fixed' | '1920x1080' | '1920x1200' | '2560x1080' | '1366x768' | '1024x768';
export const PREVIEW_WINDOWS: readonly [PreviewWindow, string][] = [
  ['1920x1080', '1920×1080 (16:9)'],
  ['1920x1200', '1920×1200 (16:10)'],
  ['2560x1080', '2560×1080 (21:9)'],
  ['1366x768', '1366×768 (laptop)'],
  ['1024x768', '1024×768 (4:3)'],
  ['fixed', 'stałe 16:10 (jak dawniej)'],
];

export const previewView: { base: number; window: PreviewWindow } = { base: 320, window: '1920x1080' };

/** the 16:10 preset: N is chosen from it and the far layers are drawn for it */
export const previewBase = (): Fov => fovOf(previewView.base);

/** the view of the previews: the preset in the chosen window, by the game's own rule (a PNG hill, dpr 1) */
export function previewFov(): Fov {
  const base = previewBase();
  if (previewView.window === 'fixed') return base;
  const [w, h] = previewView.window.split('x').map(Number) as [number, number];
  return resolveView({ base, box: { w: Math.min(w, 2800), h: Math.min(h, 1200) }, nCap: { w: 1920, h: 1200 }, wantN: null, mode: 'fill', aspect: w / h }).fov;
}

/** the URL key of the game for the same view (the test jump) */
export const previewArParam = (): string => (previewView.window === 'fixed' ? '&ar=fixed' : '');

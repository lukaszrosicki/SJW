// The size of the picture in the window and the skin of the HUD laid over it.
import type { PackRenderer } from '../game/render/pack/renderer';
import type { KeyValueStore } from '../game/session';
import { createHud, hudUnit } from '../ui/hud';
import { SMOOTH_SKIN } from '../ui/hudSmooth';
import { $ } from './dom';

const HUD_KEY = 'sj2027.hud';

export type Screen = ReturnType<typeof createScreen>;

export function createScreen(renderer: PackRenderer, store: KeyValueStore | null, search: string) {
  const fit = (): void => {
    const { width, height, hudScale } = renderer.fit(window.innerWidth, window.innerHeight);
    // the HUD is sized by the 16:10 picture at the same scale (as before the wide FOV): a larger view moves its corners apart
    const hudW = Math.min(width, hudScale * 320);
    $('stage').style.setProperty('--u', `${hudUnit(hudW, window.devicePixelRatio || 1)}px`);
    $('stage').classList.toggle('narrow', hudW < 720);
    $('stage').style.setProperty('--s', `${hudW / 960}px`);
    $('stage').style.width = `${width}px`;
    $('stage').style.height = `${height}px`;
  };
  fit();
  window.addEventListener('resize', fit);

  // the smooth skin is the default; the retro (pixel) one is chosen in the menu or with ?hud=pixel
  const askedHud = new URLSearchParams(search).get('hud');
  let smooth = (askedHud ?? store?.getItem(HUD_KEY) ?? 'smooth') !== 'pixel';
  let hud: ReturnType<typeof createHud>;
  const applySkin = (): void => {
    $('stage').classList.toggle('smooth', smooth);
    document.body.classList.toggle('hud-smooth', smooth);
    document.body.classList.toggle('hud-pixel', !smooth);
    hud = createHud($('hud'), smooth ? SMOOTH_SKIN : undefined);
  };
  applySkin();

  return {
    fit,
    get smooth(): boolean {
      return smooth;
    },
    setSkin(next: boolean): void {
      smooth = next;
      try {
        store?.setItem(HUD_KEY, next ? 'smooth' : 'pixel');
      } catch {
        /* the choice lives for this visit only */
      }
      applySkin();
    },
    renderHud: (model: Parameters<ReturnType<typeof createHud>>[0]): void => hud(model),
  };
}

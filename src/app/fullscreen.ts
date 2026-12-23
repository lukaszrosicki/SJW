// The whole screen for the game: a button and the F key. The game asks for it itself, so it works in a frame of the site too.
import { $ } from './dom';

/** `left`: the player left the whole screen with the browser's own Esc */
export function installFullscreen(left: () => void): { toggle(): void } {
  const b = $('fullKey');
  const root = document.documentElement;
  b.hidden = !document.fullscreenEnabled;
  let own = false;
  const toggle = (): void => {
    own = true;
    if (document.fullscreenElement) void document.exitFullscreen();
    // (some browsers let the game keep Esc for its pause; the others leave the whole screen with it)
    else void root.requestFullscreen().then(() => (navigator as { keyboard?: { lock?(keys: string[]): Promise<void> } }).keyboard?.lock?.(['Escape']))
      // a refused request must not make the next leaving look like the game's own
      .catch(() => void (own = false));
  };
  b.addEventListener('click', () => (b.blur(), toggle()));
  document.addEventListener('fullscreenchange', () => {
    const on = !!document.fullscreenElement;
    b.classList.toggle('on', on);
    if (!on && !own) left();
    own = false;
  });
  // the page around the frame has a button too
  window.addEventListener('sj-fullscreen', toggle);
  return { toggle };
}

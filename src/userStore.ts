// SPDX-License-Identifier: GPL-3.0-or-later
// Turns on the player's own store (public/sw.js) where there is no dev server to write the files.

export const USER_CACHE = 'sjw-user-v1';

/** true when saves stay in this browser */
export async function userStore(): Promise<boolean> {
  if (import.meta.env.DEV || !('serviceWorker' in navigator)) return false;
  try {
    await navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`);
    await navigator.serviceWorker.ready;
    // the very first visit: wait until the worker takes the page, so that a save cannot slip past it
    if (!navigator.serviceWorker.controller) await new Promise<void>((done) => {
      navigator.serviceWorker.addEventListener('controllerchange', () => done(), { once: true });
      setTimeout(done, 3000);
    });
    void navigator.storage?.persist?.();
    return !!navigator.serviceWorker.controller;
  } catch {
    return false;
  }
}

/** the release has no editors: a worker left by an older version of the page goes away (the files saved with it stay in the cache) */
export async function dropUserStore(): Promise<void> {
  try {
    const at = new URL('./', window.location.href).href;
    for (const r of (await navigator.serviceWorker?.getRegistrations()) ?? []) if (r.scope === at) await r.unregister();
  } catch {
    /* no worker, nothing to do */
  }
}

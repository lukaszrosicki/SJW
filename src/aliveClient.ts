// H2: the page's side of the one-click launcher (tools/launch.mjs). Without the launcher's server the first ping fails and nothing is shown.
const BASE = import.meta.env.BASE_URL;
const PING_MS = 5000;

export async function startAliveClient(): Promise<void> {
  if (window.self !== window.top) return; // the game inside the editor does not ping on its own
  if (!['localhost', '127.0.0.1'].includes(window.location.hostname)) return; // on the internet there is no launcher
  try {
    const r = await fetch(`${BASE}__alive`, { cache: 'no-store' });
    if (!r.ok || (await r.text()) !== 'ok') return;
  } catch {
    return;
  }
  setInterval(() => void fetch(`${BASE}__alive`, { cache: 'no-store' }).catch(() => undefined), PING_MS);
  window.addEventListener('pagehide', () => navigator.sendBeacon?.(`${BASE}__bye`));
  const b = document.createElement('button');
  b.id = 'quitBtn';
  b.textContent = 'Zakończ serwer';
  b.title = 'Wyłącza lokalny serwer (kartę możesz potem zamknąć)';
  b.style.cssText = 'position:fixed;right:8px;top:34px;z-index:50;opacity:.55;font:12px system-ui,sans-serif;padding:3px 8px;border-radius:4px;border:1px solid #556;background:#1b2231;color:#dde6f5;cursor:pointer';
  b.addEventListener('mouseenter', () => (b.style.opacity = '1'));
  b.addEventListener('mouseleave', () => (b.style.opacity = '.55'));
  b.addEventListener('click', async () => {
    if (!window.confirm('Wyłączyć serwer? Gra i edytor przestaną działać.')) return;
    await fetch(`${BASE}__quit`, { cache: 'no-store' }).catch(() => undefined);
    document.body.innerHTML = '<p style="font:16px system-ui;color:#dde6f5;padding:24px">Serwer zatrzymany. Możesz zamknąć tę kartę.</p>';
    window.close();
  });
  document.body.append(b);
}

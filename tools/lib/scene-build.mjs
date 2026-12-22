// Step 3: "Zbuduj scenę ze stylu" without clicking. Starts the dev server (it has the save endpoints), runs a headless Chrome or
// Edge with the DevTools protocol (Node's own WebSocket, no npm packages) and opens hill-editor.html?hill=<id>&buildStyle=1 for each
// hill: the editor builds the scene from the hill's style and saves it (src/editor/main.ts, sceneStyle.ts buildAll).
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createServer } from 'vite';

export const BROWSERS = [
  process.env.SJ_BROWSER,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
].filter(Boolean);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** a minimal DevTools protocol client over one WebSocket */
export function cdp(url) {
  const ws = new WebSocket(url);
  let id = 0;
  const waiting = new Map();
  ws.onmessage = (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.id && waiting.has(msg.id)) {
      const { ok, fail } = waiting.get(msg.id);
      waiting.delete(msg.id);
      if (msg.error) fail(new Error(msg.error.message));
      else ok(msg.result);
    }
  };
  const opened = new Promise((ok, fail) => {
    ws.onopen = ok;
    ws.onerror = () => fail(new Error('DevTools: brak połączenia'));
  });
  return {
    opened,
    send: (method, params = {}) =>
      new Promise((ok, fail) => {
        const n = ++id;
        waiting.set(n, { ok, fail });
        ws.send(JSON.stringify({ id: n, method, params }));
      }),
    close: () => ws.close(),
  };
}

/**
 * Builds the scenes of the hills (their pack files must already have vector.style). `port`: the dev server's port.
 * Answers ok = every hill was built and saved.
 */
export async function buildScenes(ids, { port = 5195, timeoutMs = 240000 } = {}) {
  const exe = BROWSERS.find((p) => existsSync(p));
  if (!exe) {
    console.log('Scena: nie znalazłem Chrome ani Edge (ścieżkę można podać w SJ_BROWSER). Zbuduj scenę w edytorze przyciskiem „Zbuduj scenę ze stylu”.');
    return { ok: false };
  }
  const server = await createServer({ server: { port, strictPort: true }, logLevel: 'error' });
  await server.listen();
  const profile = mkdtempSync(join(tmpdir(), 'sj4-scene-'));
  const browser = spawn(exe, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--window-size=1600,1000', '--no-first-run', '--no-default-browser-check', '--disable-extensions', 'about:blank'], { stdio: 'ignore' });
  let ok = true;
  try {
    // the browser writes its DevTools port into the profile folder
    let devPort = 0;
    for (let i = 0; i < 100 && !devPort; i++) {
      await sleep(100);
      const f = join(profile, 'DevToolsActivePort');
      if (existsSync(f)) devPort = Number(readFileSync(f, 'utf8').split('\n')[0]);
    }
    if (!devPort) throw new Error('przeglądarka nie wystartowała');
    const pages = await (await fetch(`http://127.0.0.1:${devPort}/json/list`)).json();
    const page = pages.find((p) => p.type === 'page');
    const c = cdp(page.webSocketDebuggerUrl);
    await c.opened;
    await c.send('Page.enable');
    await c.send('Runtime.enable');
    for (const id of ids) {
      const t0 = Date.now();
      await c.send('Page.navigate', { url: `http://localhost:${port}/hill-editor.html?hill=${encodeURIComponent(id)}&buildStyle=1` });
      let res = null;
      while (Date.now() - t0 < timeoutMs) {
        await sleep(500);
        const r = await c.send('Runtime.evaluate', { expression: 'JSON.stringify(window.__sceneBuild ?? null)', returnByValue: true }).catch(() => null);
        const v = r?.result?.value ? JSON.parse(r.result.value) : null;
        if (v?.done) {
          res = v;
          break;
        }
      }
      const s = ((Date.now() - t0) / 1000).toFixed(0);
      if (!res) {
        ok = false;
        console.log(`scena ${id}: nie skończyła się w ${timeoutMs / 1000} s`);
      } else {
        if (!res.ok) ok = false;
        console.log(`scena ${id} (${s} s): ${res.ok ? '' : 'BŁĄD '}${res.text}`);
      }
    }
    c.close();
  } finally {
    browser.kill();
    await server.close();
    await sleep(300);
    try {
      rmSync(profile, { recursive: true, force: true });
    } catch {
      /* the browser may still hold a file */
    }
  }
  return { ok };
}

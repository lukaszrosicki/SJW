// G0 (docs/22): reference screenshots of a hill from the game itself, in a headless Chrome / Edge.
//   npm run shot                                       Zakopane, winter: start, k, outrun × day, dusk + contact sheet 3×2
//   npm run shot -- --hill oslo --season summer
//   npm run shot -- --cam k --time dusk                one picture only
//   npm run shot -- --tag przed                        writes to shots/<hill>-przed/ (keep "before" next to "after")
// --cam / --time / --season take a list (comma separated). Output: shots/<hill>[-tag]/<season>-<time>-<cam>.png
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createServer } from 'vite';
import { BROWSERS, cdp } from './lib/scene-build.mjs';

const CAMS = ['start', 'k', 'outrun'];
const TIMES = ['morning', 'day', 'dusk', 'night', 'overcast', 'fog'];
const SEASONS = ['winter', 'summer'];

const args = process.argv.slice(2);
const KNOWN = ['--hill', '--cam', '--time', '--season', '--tag'];
for (let i = 0; i < args.length; i += 2) {
  if (!KNOWN.includes(args[i]) || args[i + 1] === undefined) {
    console.error(`nieznany argument ${args[i]}; dostępne: ${KNOWN.join(' ')} (każdy z wartością)`);
    process.exit(1);
  }
}
const opt = (name, def) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : def;
};
const list = (name, def, allowed) => {
  const v = opt(name, def).split(',').map((s) => s.trim()).filter(Boolean);
  for (const x of v) {
    if (!allowed.includes(x)) {
      console.error(`${name} ${x}: dostępne ${allowed.join(', ')}`);
      process.exit(1);
    }
  }
  return v;
};

const hill = opt('--hill', 'zakopane');
const hills = JSON.parse(readFileSync('public/hills/pack/index.json', 'utf8')).hills;
if (!hills.includes(hill)) {
  console.error(`brak skoczni ${hill}; dostępne: ${hills.join(', ')}`);
  process.exit(1);
}
const cams = list('--cam', CAMS.join(','), CAMS);
const times = list('--time', 'day,dusk', TIMES);
const seasons = list('--season', 'winter', SEASONS);
const tag = opt('--tag', '');
if (tag && !/^[\w-]+$/.test(tag)) {
  console.error('--tag: tylko litery, cyfry, _ i -');
  process.exit(1);
}
const outDir = join('shots', tag ? `${hill}-${tag}` : hill);

const exe = BROWSERS.find((p) => existsSync(p));
if (!exe) {
  console.error('nie znalazłem Chrome ani Edge (ścieżkę można podać w SJ_BROWSER)');
  process.exit(1);
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// no watching: a file saved by someone meanwhile must not reload the page in the middle of a shot
const server = await createServer({ server: { port: 5196, hmr: false, watch: null }, logLevel: 'error' });
await server.listen();
const port = server.httpServer.address().port;
const profile = mkdtempSync(join(tmpdir(), 'sj4-shot-'));
const browser = spawn(exe, ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--no-first-run', '--no-default-browser-check', '--disable-extensions', 'about:blank'], { stdio: 'ignore' });
let failed = false;
try {
  let devPort = 0;
  for (let i = 0; i < 100 && !devPort; i++) {
    await sleep(100);
    const f = join(profile, 'DevToolsActivePort');
    if (existsSync(f)) devPort = Number(readFileSync(f, 'utf8').split('\n')[0]);
  }
  if (!devPort) throw new Error('przeglądarka nie wystartowała');
  const pages = await (await fetch(`http://127.0.0.1:${devPort}/json/list`)).json();
  const c = cdp(pages.find((p) => p.type === 'page').webSocketDebuggerUrl);
  await c.opened;
  await c.send('Page.enable');
  await c.send('Runtime.enable');
  // a fixed window: the same field of view and scale on every machine
  await c.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
  const run = async (expression) => {
    const r = await c.send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
    return r.result.value;
  };

  await c.send('Page.navigate', { url: `http://localhost:${port}/?hill=pack-${hill}` });
  const t0 = Date.now();
  while (!(await run('!!(window.sjShot && window.__sj)').catch(() => false))) {
    if (Date.now() - t0 > 90000) throw new Error('gra nie wczytała się w 90 s');
    await sleep(300);
  }

  // the game falls back to the first hill when it cannot open the one asked for: never take pictures of another hill
  const open = await run('window.__sj.session.hill.def.id');
  if (open !== `pack-${hill}`) throw new Error(`gra otworzyła ${open} zamiast pack-${hill}`);

  mkdirSync(outDir, { recursive: true });
  const save = (name, dataUrl) => {
    const file = join(outDir, name);
    writeFileSync(file, Buffer.from(dataUrl.slice(dataUrl.indexOf(',') + 1), 'base64'));
    console.log(file);
  };
  for (const season of seasons) {
    const rows = [];
    for (const time of times) {
      const light = season === 'summer' ? `summer-${time}` : time;
      const row = [];
      for (const cam of cams) {
        const png = await run(`window.sjShot('${cam}', '${light}')`);
        save(`${season}-${time}-${cam}.png`, png);
        row.push({ png, label: `${hill} · ${season} · ${time} · ${cam}` });
      }
      rows.push(row);
    }
    if (rows.length * cams.length < 2) continue;
    // contact sheet: a column per camera, a row per time of day, each picture at half size
    const sheet = await run(`(async (rows) => {
      const imgs = await Promise.all(rows.map((r) => Promise.all(r.map(async (s) => { const i = new Image(); i.src = s.png; await i.decode(); return i; }))));
      const w = Math.round(imgs[0][0].width / 2), h = Math.round(imgs[0][0].height / 2), gap = 4;
      const cv = document.createElement('canvas');
      cv.width = imgs[0].length * (w + gap) - gap;
      cv.height = imgs.length * (h + gap) - gap;
      const g = cv.getContext('2d');
      g.fillStyle = '#000';
      g.fillRect(0, 0, cv.width, cv.height);
      g.font = '14px system-ui, sans-serif';
      g.textBaseline = 'top';
      imgs.forEach((r, y) => r.forEach((img, x) => {
        const px = x * (w + gap), py = y * (h + gap);
        g.drawImage(img, px, py, w, h);
        const label = rows[y][x].label;
        g.fillStyle = 'rgba(0,0,0,.6)';
        g.fillRect(px, py, g.measureText(label).width + 10, 20);
        g.fillStyle = '#fff';
        g.fillText(label, px + 5, py + 3);
      }));
      return cv.toDataURL('image/png');
    })(${JSON.stringify(rows)})`);
    save(`${season}-sheet.png`, sheet);
  }
  c.close();
} catch (e) {
  failed = true;
  console.error(`shot: ${e.message ?? e}`);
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
process.exit(failed ? 1 : 0);

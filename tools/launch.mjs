// H2: one-click launcher.  node tools/launch.mjs dev    -> dev server, opens the hill editor (saving, hot reload)
//                          node tools/launch.mjs play   -> builds the game and serves the build (no writes to the repository)
// Picks a free port, opens the browser and stops the server when the page is closed: the pages ping /__alive (vite.config.ts),
// tell /__bye when they go away and have a "Zakończ serwer" button (/__quit).
import { exec } from 'node:child_process';
import { createServer as netServer } from 'node:net';
import { build, createServer, preview } from 'vite';

const mode = process.argv[2] === 'play' ? 'play' : 'dev';
const START_PORT = 5190;
/** page closed (a /__bye arrived and no ping since) */
const BYE_GRACE_MS = 8000;
/** no ping at all for this long (a crashed browser; a long hidden tab pings once a minute at worst) */
const STALE_MS = 180000;
/** the browser never connected */
const NEVER_MS = 120000;

const free = (port) =>
  new Promise((ok) => {
    const s = netServer();
    s.once('error', () => ok(false));
    s.once('listening', () => s.close(() => ok(true)));
    s.listen(port, '127.0.0.1');
  });

async function pickPort() {
  for (let p = START_PORT; p < START_PORT + 100; p++) if (await free(p)) return p;
  throw new Error('no free port');
}

function openBrowser(url) {
  const cmd = process.platform === 'win32' ? `start "" "${url}"` : process.platform === 'darwin' ? `open "${url}"` : `xdg-open "${url}"`;
  exec(cmd, () => undefined);
}

const port = await pickPort();
let server;
let url;
if (mode === 'play') {
  console.log('Ski Jump World: buduję grę (kilka sekund)...');
  await build({ logLevel: 'warn' });
  server = await preview({ preview: { port, strictPort: true, host: '127.0.0.1', open: false } });
  url = `http://127.0.0.1:${port}/index.html`;
} else {
  server = await createServer({ server: { port, strictPort: true, host: '127.0.0.1', open: false } });
  await server.listen();
  url = `http://127.0.0.1:${port}/hill-editor.html`;
}
console.log(`\nSki Jump World (${mode === 'play' ? 'tryb gry' : 'tryb deweloperski z edytorem'}) działa na ${url}`);
if (mode === 'dev') console.log(`Gra (deweloperska): http://127.0.0.1:${port}/index.html`);
console.log('Zamknij kartę, a serwer sam się wyłączy (albo przycisk „Zakończ serwer” w prawym dolnym rogu).\n');
if (!process.env.SJ4_NO_OPEN) openBrowser(url);

const alive = (globalThis.__sjAlive ??= { seen: false, last: Date.now(), bye: 0, quit: false });
const started = Date.now();
const stop = async (why) => {
  console.log(`Zatrzymuję serwer (${why}).`);
  try {
    await (server.close?.() ?? server.httpServer?.close());
  } catch {
    /* already closed */
  }
  process.exit(0);
};
setInterval(() => {
  const now = Date.now();
  if (alive.quit) void stop('przycisk Zakończ serwer');
  else if (alive.seen && alive.bye && now - alive.bye > BYE_GRACE_MS) void stop('karta zamknięta');
  else if (alive.seen && now - alive.last > STALE_MS) void stop('brak sygnału z przeglądarki');
  else if (!alive.seen && now - started > NEVER_MS) void stop('przeglądarka się nie połączyła');
}, 1500);
process.on('SIGINT', () => void stop('Ctrl+C'));

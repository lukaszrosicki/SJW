// The whole site with the game, on this computer, exactly as it will stand on GitHub Pages: built files only, under
// /<name of the repository>/, with its 404 page.   node tools/serve-site.mjs [--no-build] [--no-open]
// Start strona.bat runs it. Another place: SITE_BASE=/other or SITE_BASE=/ (a domain of its own).
import { exec, spawn } from 'node:child_process';
import { createReadStream, existsSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { dirname, extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dist = join(root, 'site', 'dist');
const base = `/${(process.env.SITE_BASE ?? '/SJW').replace(/^\/+|\/+$/g, '')}`.replace(/\/$/, '');
const args = process.argv.slice(2);

if (!args.includes('--no-build')) {
  console.log('Ski Jump World: buduję grę i stronę (ok. 15 sekund)...');
  await new Promise((ok, fail) => {
    const p = spawn('npm run build:all', { cwd: join(root, 'site'), shell: true, env: { ...process.env, SITE_BASE: base || '/' }, stdio: ['ignore', 'pipe', 'pipe'] });
    // what the tools say matters only when something went wrong
    let said = '';
    for (const s of [p.stdout, p.stderr]) s.on('data', (d) => (said += d));
    p.on('exit', (code) => (code ? (console.error(said), fail(new Error(`Budowanie nie wyszło (kod ${code}).`))) : ok()));
  });
}

const TYPE = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.webp': 'image/webp',
  '.png': 'image/png', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.wav': 'audio/wav',
};
const server = createServer((req, res) => {
  const send = (code, file) => {
    res.writeHead(code, { 'content-type': TYPE[extname(file).toLowerCase()] ?? 'application/octet-stream', 'cache-control': 'no-cache' });
    createReadStream(file).pipe(res);
  };
  const go = (to) => (res.writeHead(302, { location: to }), res.end());
  let path;
  try {
    path = decodeURIComponent(new URL(req.url ?? '/', 'http://x').pathname);
  } catch {
    return res.writeHead(400).end();
  }
  if (path === '/' && base) return go(`${base}/`);
  if (path === base) return go(`${base}/`);
  const file = normalize(join(dist, path.startsWith(`${base}/`) ? path.slice(base.length) : '/none'));
  if (file.startsWith(dist + sep) && existsSync(file)) {
    if (!statSync(file).isDirectory()) return send(200, file);
    if (!path.endsWith('/')) return go(`${path}/`);
    const index = join(file, 'index.html');
    if (existsSync(index)) return send(200, index);
  }
  const lost = join(dist, '404.html');
  if (existsSync(lost)) return send(404, lost);
  return res.writeHead(404).end('404');
});
const listen = (port) => new Promise((ok, fail) => server.once('error', fail).listen(port, '127.0.0.1', ok));
// (not 8080: another project's service worker may still sit on it in the browser; the saves are kept for this port)
let port = Number(process.env.PORT ?? 5310);
for (;; port++) {
  try {
    await listen(port);
    break;
  } catch (e) {
    if (!['EADDRINUSE', 'EACCES'].includes(e.code) || port > 5410) throw e;
    server.removeAllListeners('error');
  }
}
const url = `http://localhost:${port}${base}/`;
console.log(`\nStrona: ${url}\nGra:    ${url}graj/\n\nTak samo będzie wyglądać w internecie. Zamknij to okno, żeby wyłączyć.`);
if (!args.includes('--no-open')) exec(process.platform === 'win32' ? `start "" "${url}"` : process.platform === 'darwin' ? `open "${url}"` : `xdg-open "${url}"`, () => undefined);

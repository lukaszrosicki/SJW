// SPDX-License-Identifier: GPL-3.0-or-later
// The player's own hills and styles in the browser. Without a dev server the editors' saves (POST __pack/...) land in the
// Cache API here, and every later request for that file gets the saved one: the editors and the game need no other code.
const CACHE = 'sjw-user-v1';
const TYPES = { json: 'application/json', svg: 'image/svg+xml', png: 'image/png', wav: 'audio/wav', ogg: 'audio/ogg', mp3: 'audio/mpeg' };
const root = () => self.registration.scope;

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  const clean = url.origin + url.pathname;
  if (!clean.startsWith(root())) return;
  const path = clean.slice(root().length);
  if (path.startsWith('__pack/')) e.respondWith(api(path.slice(7), url.searchParams, e.request));
  else if (e.request.method === 'GET') e.respondWith(read(path, e.request));
});

const json = (v) => new Response(JSON.stringify(v), { headers: { 'content-type': TYPES.json } });
const bad = (why) => new Response(why, { status: 400 });

async function put(path, body) {
  const ext = path.slice(path.lastIndexOf('.') + 1).toLowerCase();
  await (await caches.open(CACHE)).put(root() + path, new Response(body, { headers: { 'content-type': TYPES[ext] || 'application/octet-stream' } }));
}

/** the names of the player's files in a folder */
async function mine(dir, ext) {
  const keys = await (await caches.open(CACHE)).keys();
  const at = root() + dir;
  return keys.map((r) => r.url).filter((u) => u.startsWith(at) && u.endsWith(ext) && !u.slice(at.length).includes('/')).map((u) => u.slice(at.length));
}

/** a list the game ships, with the player's names added */
async function listed(request, key, dir) {
  let list = { [key]: [] };
  try {
    const r = await fetch(request);
    if (r.ok) list = await r.json();
  } catch (e) { /* offline: the player's own only */ }
  const own = (await mine(dir, '.json')).map((n) => n.slice(0, -5)).filter((n) => n !== 'index' && !list[key].includes(n));
  return json({ ...list, [key]: [...list[key], ...own] });
}

async function read(path, request) {
  if (path === 'hills/pack/index.json') return listed(request, 'hills', 'hills/pack/');
  if (path === 'styles/index.json') return listed(request, 'styles', 'styles/');
  if (path === 'profiles/index.json') {
    const r = await fetch(request);
    const list = r.ok ? await r.json() : { profiles: [] };
    const own = (await mine('profiles/', '.svg')).map((n) => n.slice(0, -4)).filter((n) => !list.profiles.includes(n));
    return json({ profiles: [...list.profiles, ...own] });
  }
  const saved = await (await caches.open(CACHE)).match(root() + path);
  return saved || fetch(request);
}

async function api(op, q, request) {
  const name = q.get('name') || '';
  const id = q.get('id') || '';
  if (op === 'ping') return new Response('ok');
  if (op === 'sprites' && request.method === 'GET') return json(await mine('assets/sprites/', '.svg'));
  if (op === 'sound-files') return json({ files: await mine('sounds/files/', '') });
  if (request.method !== 'POST' || /[^\w@.-]/.test(name + id) || (name + id).includes('..')) return bad('bad request');
  if (op === 'delete') {
    const cache = await caches.open(CACHE);
    const gone = await cache.delete(`${root()}hills/pack/${id}.json`);
    return gone ? json({ removed: `${id} (z przeglądarki)`, profile: '' }) : bad('skoczni z gry nie da się usunąć');
  }
  const body = await request.arrayBuffer();
  const paths = {
    save: `hills/pack/${id}.json`, style: `styles/${id}.json`, 'style-palette': `palettes/${id}.json`, palette: 'palettes/light.json',
    sounds: 'sounds/sounds.json', profile: `profiles/${name}.svg`, svg: name.startsWith('sprite.') ? `assets/sprites/${name.slice(7)}` : `assets/svg/hills/${name}`,
    sprites: `assets/sprites/${name}`, png: `assets/png/${name}`, 'sound-file': `sounds/files/${name}`,
  };
  if (!paths[op]) return bad('unknown');
  await put(paths[op], body);
  return new Response(op === 'sound-file' ? name : 'ok');
}

import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { defineConfig } from 'vitest/config';
import { checkSvgLayer, svgPath } from './src/vector/svgLayers';
import { isSvgFileName } from './src/vector/recipe';
import { isSoundFileName } from './src/audio/settings';

type Mw = { use(path: string, fn: (req: any, res: any, next: () => void) => void): void };

const bodyOf = (req: any, done: (b: Buffer) => void): void => {
  const chunks: Buffer[] = [];
  req.on('data', (c: Buffer) => chunks.push(c));
  req.on('end', () => done(Buffer.concat(chunks)));
};
const bad = (res: any, why: string): void => {
  res.statusCode = 400;
  res.end(why);
};

/** the first bytes of the three sound formats the editor takes */
const looksLikeSound = (name: string, b: Buffer): boolean => {
  const head = b.subarray(0, 12).toString('latin1');
  if (/\.wav$/i.test(name)) return head.startsWith('RIFF') && head.slice(8) === 'WAVE';
  if (/\.ogg$/i.test(name)) return head.startsWith('OggS');
  return head.startsWith('ID3') || (b.length > 2 && b[0] === 0xff && (b[1]! & 0xe0) === 0xe0);
};

/**
 * H2 launcher (tools/launch.mjs): the pages ping /__alive, say /__bye when they close and can ask /__quit; the launcher watches this
 * object (a process-wide global, so the config and the launcher share it) and stops the server when nobody is left.
 */
type Alive = { seen: boolean; last: number; bye: number; quit: boolean };
const alive: Alive = ((globalThis as { __sjAlive?: Alive }).__sjAlive ??= { seen: false, last: Date.now(), bye: 0, quit: false });
const aliveHooks = (server: { middlewares: Mw }): void => {
  server.middlewares.use('/__alive', (_req, res) => {
    alive.seen = true;
    alive.last = Date.now();
    alive.bye = 0;
    res.end('ok');
  });
  server.middlewares.use('/__bye', (_req, res) => {
    alive.bye = Date.now();
    res.statusCode = 204;
    res.end();
  });
  server.middlewares.use('/__quit', (_req, res) => {
    alive.quit = true;
    res.end('ok');
  });
};
const aliveServer = { name: 'sj2027-alive', configureServer: aliveHooks, configurePreviewServer: aliveHooks };

/** H1 (dev server only): the panel's "save hill settings" writes public/hills/pack/<id>.json through this endpoint.
 *  H2: a hill that is not in public/hills/pack/index.json yet is added to it, so the game sees it at once. */
const packSave = {
  name: 'sj2027-pack-save',
  configureServer(server: { middlewares: Mw }) {
    server.middlewares.use('/__pack/save', (req, res) => {
      const id = new URL(req.url ?? '', 'http://x').searchParams.get('id') ?? '';
      if (req.method !== 'POST' || !/^[\w-]+$/.test(id)) return bad(res, 'bad request');
      bodyOf(req, (b) => {
        try {
          const cfg = JSON.parse(b.toString('utf8')) as { id?: string };
          if (cfg.id !== id) throw new Error('id mismatch');
          writeFileSync(`public/hills/pack/${id}.json`, `${JSON.stringify(cfg, null, 2)}\n`);
          const listPath = 'public/hills/pack/index.json';
          const list = JSON.parse(readFileSync(listPath, 'utf8')) as { schemaVersion: number; hills: string[] };
          if (!list.hills.includes(id)) {
            list.hills.push(id);
            writeFileSync(listPath, `${JSON.stringify(list)}\n`);
          }
          res.end('ok');
        } catch (e) {
          bad(res, String(e));
        }
      });
    });
  },
};

/** H2 (dev server only): what the hill editor writes besides the JSON: the profile SVG (profiles/<name>.svg) and an own PNG (public/assets/png/<name>.png) */
const editorSave = {
  name: 'sj2027-editor-save',
  configureServer(server: { middlewares: Mw }) {
    server.middlewares.use('/__pack/profile', (req, res) => {
      const name = new URL(req.url ?? '', 'http://x').searchParams.get('name') ?? '';
      if (req.method !== 'POST' || !/^[\w-]+$/.test(name)) return bad(res, 'bad request');
      bodyOf(req, (b) => {
        const text = b.toString('utf8');
        if (!/<svg\b/i.test(text)) return bad(res, 'not an SVG');
        writeFileSync(`profiles/${name}.svg`, text);
        res.end('ok');
      });
    });
    server.middlewares.use('/__pack/png', (req, res) => {
      const name = new URL(req.url ?? '', 'http://x').searchParams.get('name') ?? '';
      if (req.method !== 'POST' || !/^[\w@.-]+\.png$/i.test(name) || name.includes('..')) return bad(res, 'bad request');
      bodyOf(req, (b) => {
        if (b.length < 8 || b.readUInt32BE(0) !== 0x89504e47) return bad(res, 'not a PNG');
        writeFileSync(`public/assets/png/${name}`, b);
        res.end('ok');
      });
    });
    // Wektor → ręcznie: an SVG file of one layer (public/assets/svg/hills/<name>.svg), checked like the game checks it
    server.middlewares.use('/__pack/svg', (req, res) => {
      const name = new URL(req.url ?? '', 'http://x').searchParams.get('name') ?? '';
      if (req.method !== 'POST' || !isSvgFileName(name)) return bad(res, 'bad request');
      bodyOf(req, (b) => {
        const check = checkSvgLayer(b.toString('utf8'));
        if (!check.ok) return bad(res, check.errors.join(', '));
        const path = `public/${svgPath(name)}`;
        mkdirSync(path.slice(0, path.lastIndexOf('/')), { recursive: true });
        writeFileSync(path, b);
        res.end('ok');
      });
    });
    // Kolory: the shared lighting palette (rules of the styles and the generator colours)
    server.middlewares.use('/__pack/palette', (req, res) => {
      if (req.method !== 'POST') return bad(res, 'bad request');
      bodyOf(req, (b) => {
        try {
          const file = JSON.parse(b.toString('utf8')) as { version?: number; rules?: unknown; colours?: unknown };
          if (file.version !== 1 || typeof file.rules !== 'object' || typeof file.colours !== 'object') throw new Error('not a palette');
          mkdirSync('public/palettes', { recursive: true });
          writeFileSync('public/palettes/light.json', `${JSON.stringify(file, null, 2)}\n`);
          res.end('ok');
        } catch (e) {
          bad(res, String(e));
        }
      });
    });
    // the style editor: one style file, listed in the index; the sprites the user brought (public/assets/sprites)
    server.middlewares.use('/__pack/style', (req, res) => {
      const id = new URL(req.url ?? '', 'http://x').searchParams.get('id') ?? '';
      if (req.method !== 'POST' || !/^[a-z0-9-]+$/.test(id) || id === 'index') return bad(res, 'bad request');
      bodyOf(req, (b) => {
        try {
          const file = JSON.parse(b.toString('utf8')) as { version?: number; id?: string };
          if (file.version !== 2 && file.version !== 1) throw new Error('not a style');
          if (file.id !== id) throw new Error('wrong style id');
          writeFileSync(`public/styles/${id}.json`, `${JSON.stringify(file, null, 2)}\n`);
          const index = JSON.parse(readFileSync('public/styles/index.json', 'utf8')) as { styles: string[] };
          if (!index.styles.includes(id)) writeFileSync('public/styles/index.json', `${JSON.stringify({ ...index, styles: [...index.styles, id] }, null, 2)}\n`);
          res.end('ok');
        } catch (e) {
          bad(res, String(e));
        }
      });
    });
    // the style editor's palette view: one palette file of the styles
    server.middlewares.use('/__pack/style-palette', (req, res) => {
      const id = new URL(req.url ?? '', 'http://x').searchParams.get('id') ?? '';
      if (req.method !== 'POST' || !/^[a-z0-9-]+$/.test(id) || id === 'light') return bad(res, 'bad request');
      bodyOf(req, (b) => {
        try {
          const file = JSON.parse(b.toString('utf8')) as { version?: number; id?: string; name?: string; ramps?: Record<string, string[]> };
          if (file.version !== 1 || file.id !== id || !file.ramps) throw new Error('not a palette');
          const ramps = Object.entries(file.ramps).map(([k, v]) => `    ${JSON.stringify(k)}: [${v.map((c) => JSON.stringify(c)).join(', ')}]`).join(',\n');
          writeFileSync(`public/palettes/${id}.json`, `{\n  "version": 1,\n  "id": ${JSON.stringify(id)},\n  "name": ${JSON.stringify(file.name ?? id)},\n  "ramps": {\n${ramps}\n  }\n}\n`);
          res.end('ok');
        } catch (e) {
          bad(res, String(e));
        }
      });
    });
    server.middlewares.use('/__pack/sprites', (req, res) => {
      const dir = 'public/assets/sprites';
      if (req.method === 'GET') {
        res.setHeader('content-type', 'application/json');
        return res.end(JSON.stringify(existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith('.svg')) : []));
      }
      const name = new URL(req.url ?? '', 'http://x').searchParams.get('name') ?? '';
      if (req.method !== 'POST' || !/^[a-z0-9-]+\.svg$/.test(name)) return bad(res, 'bad request');
      bodyOf(req, (b) => {
        mkdirSync(dir, { recursive: true });
        writeFileSync(`${dir}/${name}`, b);
        res.end('ok');
      });
    });
    // Dźwięk: the shared sounds of all hills, and the user's own sound files (public/sounds)
    server.middlewares.use('/__pack/sounds', (req, res) => {
      if (req.method !== 'POST') return bad(res, 'bad request');
      bodyOf(req, (b) => {
        try {
          const file = JSON.parse(b.toString('utf8')) as { version?: number; slots?: unknown };
          if (file.version !== 1 || typeof file.slots !== 'object') throw new Error('not a sounds file');
          mkdirSync('public/sounds', { recursive: true });
          writeFileSync('public/sounds/sounds.json', `${JSON.stringify(file, null, 2)}\n`);
          res.end('ok');
        } catch (e) {
          bad(res, String(e));
        }
      });
    });
    server.middlewares.use('/__pack/sound-files', (_req, res) => {
      const dir = 'public/sounds/files';
      res.setHeader('Content-Type', 'application/json');
      res.setHeader('Cache-Control', 'no-store');
      res.end(JSON.stringify({ files: existsSync(dir) ? readdirSync(dir).filter((f) => isSoundFileName(f)).sort() : [] }));
    });
    // answers with the name the file got: a name already used by other bytes gets a number
    server.middlewares.use('/__pack/sound-file', (req, res) => {
      const name = new URL(req.url ?? '', 'http://x').searchParams.get('name') ?? '';
      if (req.method !== 'POST' || !isSoundFileName(name)) return bad(res, 'bad request');
      bodyOf(req, (b) => {
        if (b.length > 4 * 1024 * 1024) return bad(res, 'more than 4 MB');
        if (!looksLikeSound(name, b)) return bad(res, 'not a wav / ogg / mp3');
        mkdirSync('public/sounds/files', { recursive: true });
        const [stem, ext] = [name.slice(0, name.lastIndexOf('.')), name.slice(name.lastIndexOf('.'))];
        let saved = name;
        for (let i = 2; existsSync(`public/sounds/files/${saved}`) && !readFileSync(`public/sounds/files/${saved}`).equals(b); i++) saved = `${stem}-${i}${ext}`;
        writeFileSync(`public/sounds/files/${saved}`, b);
        res.end(saved);
      });
    });
    server.middlewares.use('/__pack/ping', (_req, res) => res.end('ok'));
    // delete a hill: its JSON, its entry in pack/index.json and (when asked and nothing else uses it) its profile SVG. PNGs are never touched.
    server.middlewares.use('/__pack/delete', (req, res) => {
      const q = new URL(req.url ?? '', 'http://x').searchParams;
      const id = q.get('id') ?? '';
      if (req.method !== 'POST' || !/^[\w-]+$/.test(id)) return bad(res, 'bad request');
      const file =`public/hills/pack/${id}.json`;
      if (!existsSync(file)) return bad(res, 'no such hill');
      const cfg = JSON.parse(readFileSync(file, 'utf8')) as { profile?: string };
      rmSync(file);
      const listPath = 'public/hills/pack/index.json';
      const list = JSON.parse(readFileSync(listPath, 'utf8')) as { schemaVersion: number; hills: string[] };
      list.hills = list.hills.filter((h) => h !== id);
      writeFileSync(listPath, `${JSON.stringify(list)}\n`);
      let profile = '';
      if (q.get('profile') === '1' && cfg.profile && /^profiles\/[\w-]+\.svg$/.test(cfg.profile) && existsSync(cfg.profile)) {
        const used = readdirSync('public/hills/pack').some((f) => f.endsWith('.json') && f !== 'index.json' && (JSON.parse(readFileSync(`public/hills/pack/${f}`, 'utf8')) as { profile?: string }).profile === cfg.profile);
        if (!used) {
          rmSync(cfg.profile);
          profile = cfg.profile;
        }
      }
      res.end(JSON.stringify({ removed: file, profile }));
    });
  },
};

/** H1 (dev): assets/png/index.json is built from the folder on every request, so a file you just dropped in is seen at once.
 *  H2: `files` lists every PNG (any file can be a layer), not only FRONT / BACK. */
const pngIndex = {
  name: 'sj2027-png-index',
  configureServer(server: { middlewares: Mw }) {
    server.middlewares.use('/assets/png/index.json', (_req, res) => {
      const idx: { schemaVersion: number; files: string[]; front: Record<string, Record<number, string>>; back: Record<string, Record<number, string>> } = { schemaVersion: 2, files: [], front: {}, back: {} };
      for (const f of readdirSync('public/assets/png')) {
        if (/\.png$/i.test(f)) idx.files.push(f);
        const m = /^(FRONT|BACK)(\d+)(?:@k?(\d+))?\.png$/i.exec(f);
        if (!m) continue;
        const bucket = idx[m[1]!.toUpperCase() === 'FRONT' ? 'front' : 'back'];
        (bucket[m[2]!] ??= {})[m[3] ? Number(m[3]) : 1] = f;
      }
      res.setHeader('Content-Type', 'application/json');
      res.setHeader('Cache-Control', 'no-store');
      res.end(JSON.stringify(idx));
    });
  },
};

/** H2: the profiles/*.svg names (the editor's list) */
const profileNames = (): string[] =>
  existsSync('profiles') ? readdirSync('profiles').filter((f) => /^[\w-]+\.svg$/.test(f)).map((f) => f.replace(/\.svg$/, '')).sort() : [];

/** H1: the hand-drawn profile SVGs live in ./profiles (next to the repo root, easy to find and edit); served in dev, copied to dist on build */
const profilesDir = {
  name: 'sj2027-profiles',
  configureServer(server: { middlewares: Mw }) {
    server.middlewares.use('/profiles', (req, res, next) => {
      const name = decodeURIComponent((req.url ?? '').split('?')[0] ?? '').replace(/^\//, '');
      if (name === 'index.json') {
        res.setHeader('Content-Type', 'application/json');
        res.setHeader('Cache-Control', 'no-store');
        res.end(JSON.stringify({ profiles: profileNames() }));
        return;
      }
      if (!/^[\w-]+\.svg$/.test(name) || !existsSync(`profiles/${name}`)) return next();
      res.setHeader('Content-Type', 'image/svg+xml');
      res.setHeader('Cache-Control', 'no-store');
      res.end(readFileSync(`profiles/${name}`));
    });
  },
  closeBundle() {
    if (existsSync('profiles')) {
      cpSync('profiles', 'dist/profiles', { recursive: true });
      writeFileSync('dist/profiles/index.json', JSON.stringify({ profiles: profileNames() }));
    }
  },
};

// step 4b: `vite build` is the release (the game only, no developer mode); `vite build --mode devtools` (npm run build:dev)
// keeps the hill editor and the developer panel (src/devMode.ts)
export default defineConfig(({ mode }) => ({
  base: './', // relative paths: static build works on GitHub Pages
  plugins: [aliveServer, packSave, editorSave, profilesDir, pngIndex],
  build: {
    rollupOptions: {
      input: {
        main: resolve(import.meta.dirname, 'index.html'),
        ...(mode === 'devtools' ? { editor: resolve(import.meta.dirname, 'hill-editor.html'), styles: resolve(import.meta.dirname, 'style-editor.html') } : {}),
      },
    },
  },
  // the generated sounds (src/audio) take a while, and some drawing tests are near vitest's 5 s when every file runs at once
  test: { environment: 'node', include: ['src/**/*.test.ts', 'tools/**/*.test.mjs'], testTimeout: 20000 },
}));

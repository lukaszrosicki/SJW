import { defineConfig } from 'astro/config';

// `npm run dev` nie otwiera index.html katalogów z public/: /play/ prowadzi do gry tak jak na serwerze.
const playInDev = {
  name: 'play-in-dev',
  configureServer(server) {
    server.middlewares.use((req, _res, next) => {
      if (/^\/play\/?(\?|$)/.test(req.url ?? '')) req.url = '/play/index.html';
      next();
    });
  },
};

// Adres strony (docs/26_HOSTING.md). SITE_URL = adres, SITE_BASE = katalog pod nim (GitHub Pages: /nazwa-repozytorium).
const base = process.env.SITE_BASE || '/';

export default defineConfig({
  site: process.env.SITE_URL || 'https://example.com',
  base,
  trailingSlash: 'always',
  build: { format: 'directory' },
  vite: { plugins: [playInDev] },
});

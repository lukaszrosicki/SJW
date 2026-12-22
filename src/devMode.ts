// Developer mode (step 4b, user note 10). On in `npm run dev` and in `npm run build:dev` (vite --mode devtools); off in the
// release build (`npm run build`): no F1 panel and its corner button, no developer switches in the address bar
// (?physics=, ?hill=, ?autojump=, ?draft= …), no hill editor in dist/. Vite replaces both values at build time, so the
// release bundle drops the developer code.
export const DEV_TOOLS: boolean = import.meta.env.DEV || import.meta.env.MODE === 'devtools';

/** the query string the game reads its switches from: none in the release build */
export const devSearch = (): string => (DEV_TOOLS ? window.location.search : '');

// SPDX-License-Identifier: GPL-3.0-or-later
// One file with a hill or a style and everything it needs: to hand over to another player. Export reads the files the game
// reads; import saves them through the same endpoints the editors use (dev server, or the browser's own store).
import { SVG_LAYER_DIR, SPRITE_DIR, svgPath } from '../vector/svgLayers';
import { USER_CACHE, userStore } from '../userStore';
import { h } from './dom';

const BASE = import.meta.env.BASE_URL;

export interface Bundle {
  sjw: 1;
  kind: 'hill' | 'style';
  id: string;
  /** path from the root of the game → text, or base64 for pictures and sounds */
  files: Record<string, { text?: string; base64?: string }>;
}

const ENDPOINTS: readonly [RegExp, (name: string) => string][] = [
  [/^sounds\/files\/([\w-]+\.(?:wav|ogg|mp3))$/i, (n) => `sound-file?name=${n}`],
  [/^assets\/png\/([\w@.-]+\.png)$/i, (n) => `png?name=${n}`],
  [/^assets\/svg\/hills\/([\w@.-]+\.svg)$/i, (n) => `svg?name=${n}`],
  [/^assets\/sprites\/([\w-]+\.svg)$/i, (n) => `sprites?name=${n}`],
  [/^profiles\/([\w-]+)\.svg$/, (n) => `profile?name=${n}`],
  [/^palettes\/([a-z0-9-]+)\.json$/, (n) => `style-palette?id=${n}`],
  [/^styles\/([a-z0-9-]+)\.json$/, (n) => `style?id=${n}`],
  [/^hills\/pack\/([\w-]+)\.json$/, (n) => `save?id=${n}`],
];

/** where a file of a bundle is saved; null = a path a bundle may not write. The order of ENDPOINTS is the order of saving */
export function endpointOf(path: string): { order: number; url: string } | null {
  if (path.includes('..') || path === 'palettes/light.json' || path === 'styles/index.json' || path === 'hills/pack/index.json') return null;
  for (let i = 0; i < ENDPOINTS.length; i++) {
    const m = ENDPOINTS[i]![0].exec(path);
    if (m) return { order: i, url: `__pack/${ENDPOINTS[i]![1](m[1]!)}` };
  }
  return null;
}

/** every file name a JSON mentions, with the places it may lie */
export function namedFiles(value: unknown, out: Map<string, string[]> = new Map()): Map<string, string[]> {
  if (typeof value === 'string') {
    if (/^(profiles|assets|sounds)\//.test(value)) out.set(value, [value]);
    else if (/^[\w@.-]+\.svg$/i.test(value)) out.set(value, [svgPath(value), SPRITE_DIR + value, SVG_LAYER_DIR + value]);
    else if (/^[\w@.-]+\.png$/i.test(value)) out.set(value, [`assets/png/${value}`]);
    else if (/^[\w-]+\.(wav|ogg|mp3)$/i.test(value)) out.set(value, [`sounds/files/${value}`]);
  } else if (value && typeof value === 'object') {
    for (const v of Object.values(value)) namedFiles(v, out);
  }
  return out;
}

async function read(path: string): Promise<{ text?: string; base64?: string } | null> {
  const r = await fetch(BASE + path, { cache: 'no-store' });
  // the dev server answers a missing file with the game's HTML page
  if (!r.ok || (r.headers.get('content-type') ?? '').includes('text/html')) return null;
  if (/\.(svg|json)$/i.test(path)) return { text: await r.text() };
  const bytes = new Uint8Array(await r.arrayBuffer());
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return { base64: btoa(s) };
}

async function addNamed(files: Bundle['files'], json: unknown): Promise<void> {
  for (const places of namedFiles(json).values()) {
    for (const path of places) {
      if (files[path]) break;
      const f = await read(path);
      if (f) {
        files[path] = f;
        break;
      }
    }
  }
}

async function addStyle(files: Bundle['files'], id: string): Promise<void> {
  const f = await read(`styles/${id}.json`);
  if (!f?.text) return;
  files[`styles/${id}.json`] = f;
  const style = JSON.parse(f.text) as { palette?: unknown };
  if (typeof style.palette === 'string') {
    const p = await read(`palettes/${style.palette}.json`);
    if (p) files[`palettes/${style.palette}.json`] = p;
  }
  await addNamed(files, style);
}

export async function makeBundle(kind: Bundle['kind'], id: string): Promise<Bundle> {
  const files: Bundle['files'] = {};
  if (kind === 'style') await addStyle(files, id);
  else {
    const f = await read(`hills/pack/${id}.json`);
    if (!f?.text) throw new Error('Najpierw zapisz skocznię.');
    files[`hills/pack/${id}.json`] = f;
    const cfg = JSON.parse(f.text) as { vector?: { style?: string } };
    await addNamed(files, cfg);
    if (cfg.vector?.style) await addStyle(files, cfg.vector.style);
  }
  if (!Object.keys(files).length) throw new Error('Nie ma czego eksportować.');
  return { sjw: 1, kind, id, files };
}

/** svg files of a bundle come from a stranger: no scripts and no handlers in them */
const unsafe = (text: string): boolean => /<script|<foreignObject|\son\w+\s*=|javascript:/i.test(text);

export function parseBundle(text: string): Bundle {
  const b = JSON.parse(text) as Bundle;
  if (b?.sjw !== 1 || (b.kind !== 'hill' && b.kind !== 'style') || typeof b.files !== 'object') throw new Error('To nie jest plik skoczni ani stylu.');
  for (const [path, f] of Object.entries(b.files)) {
    if (!endpointOf(path)) throw new Error(`Niedozwolona ścieżka: ${path}`);
    if (/\.svg$/i.test(path) && (typeof f.text !== 'string' || unsafe(f.text))) throw new Error(`Niebezpieczny plik SVG: ${path}`);
  }
  return b;
}

export async function saveBundle(b: Bundle): Promise<void> {
  const list = Object.entries(b.files).map(([path, f]) => ({ path, f, at: endpointOf(path)! })).sort((x, y) => x.at.order - y.at.order);
  for (const { path, f, at } of list) {
    const body: BodyInit = f.text ?? Uint8Array.from(atob(f.base64 ?? ''), (c) => c.charCodeAt(0));
    const r = await fetch(BASE + at.url, { method: 'POST', body });
    if (!r.ok) throw new Error(`${path}: ${await r.text()}`);
  }
}

/** the buttons of an editor's top bar */
export function bundleButtons(o: { kind: Bundle['kind']; id: () => string; status: (text: string, bad?: boolean) => void; imported: (id: string) => void }): HTMLElement[] {
  const fail = (e: unknown): void => o.status((e as Error).message, true);
  const file = h('input', { type: 'file', accept: '.json,application/json', style: { display: 'none' } });
  file.addEventListener('change', () => {
    const f = file.files?.[0];
    file.value = '';
    if (!f) return;
    void (async () => {
      const b = parseBundle(await f.text());
      const main = Object.keys(b.files).filter((p) => /^(hills\/pack|styles|palettes|profiles)\//.test(p));
      if (!window.confirm(`Wczytać „${b.id}”? Pliki o tych nazwach zostaną zastąpione:\n${main.join('\n')}\n(razem ${Object.keys(b.files).length} plików)`)) return;
      await saveBundle(b);
      o.imported(b.id);
    })().catch(fail);
  });
  const out = [
    h('button', { textContent: 'Eksport', title: 'Jeden plik ze wszystkim, do przekazania innym (eksportuje to, co zapisane)', onclick: () => void (async () => {
      const b = await makeBundle(o.kind, o.id());
      const a = h('a', { href: URL.createObjectURL(new Blob([JSON.stringify(b)], { type: 'application/json' })), download: `sjw-${b.kind}-${b.id}.json` });
      a.click();
      o.status(`Wyeksportowano ${a.download}.`);
    })().catch(fail) }),
    h('button', { textContent: 'Import', onclick: () => file.click() }),
    file,
  ];
  void userStore().then((own) => {
    if (!own) return;
    out[0]!.parentElement?.append(h('button', { textContent: 'Przywróć oryginały', title: 'Usuwa z przeglądarki wszystkie własne skocznie i style', onclick: () => {
      if (window.confirm('Usunąć z tej przeglądarki WSZYSTKIE własne skocznie, style i pliki? Tego nie da się cofnąć.')) void caches.delete(USER_CACHE).then(() => window.location.reload());
    } }));
  });
  return out;
}

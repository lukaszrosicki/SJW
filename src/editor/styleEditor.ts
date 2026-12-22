// SPDX-License-Identifier: GPL-3.0-or-later
// The style editor (style-editor.html, dev server only): the layers of a style and their order, the generators and their
// approved variants, the sprite base, the fog and the look of the jump, with the whole hill and the game's frame beside them.
import { cameraAt, composeFrame, drawPhysicsLines } from '../vector/compose';
import { bundleButtons } from './bundle';
import { userStore } from '../userStore';
import type { SpriteSeats } from '../vector/recipe';
import { hillLines, type SceneFrame } from '../vector/frame';
import { writeDraft } from './io';
import { SoundTab } from './soundTab';
import { SoundStore } from './soundStore';
import { bakeVector } from '../vector/bake';
import { seatsNow, seatsOfStand, seatsPanel, setSeats } from './styleEditorSeats';
import { frameFrom } from '../vector/hillScene';
import { sceneFiles } from '../vector/light/apply';
import { SEASONS, styleId, WEATHERS, type SeasonId, type WeatherId } from '../vector/light/styles';
import { normalizeVector, vectorSeed } from '../vector/recipe';
import { buildScene } from '../vector/scene';
import type { VecScene } from '../vector/types';
import { clear, h } from './dom';
import { previewBase, previewFov } from './previewView';
import { addVariant, bandsPanel, beamPanel, standingPanel, crowdPanel, fogPanel, jumpPanel, layersPanel, palettePanel, randomButton, spritesPanel, variantsPanel } from './styleEditorPanels';
import { GENERATORS, StyleState, TEST_HILLS, type GenKind } from './styleEditorState';

const $ = (id: string): HTMLElement => document.getElementById(id)!;

// from the style itself, through the hill and the background from far to near, to the fog
const TABS = [
  ['meta', 'Styl'],
  ['jump', 'Skocznia'],
  ['sky', 'Niebo'],
  ['mountains', 'Góry'],
  ['hills', 'Pagórki'],
  ['slopes', 'Zbocza'],
  ['arena', 'Za skocznią'],
  ['fog', 'Mgły i światło'],
  ['sound', 'Dźwięk'],
  ['perf', 'Wydajność'],
] as const;
type Tab = (typeof TABS)[number][0];

let tab: Tab = 'meta';
/** on a generator's tab: the generator itself or the preview of the whole style */
let genView: 'gen' | 'preview' = 'gen';
let layersOpen = true;
const genOf = (t: Tab): GenKind | null => GENERATORS.find((g) => g.kind === t)?.kind ?? null;
let season: SeasonId = 'winter';
let weather: WeatherId = 'day';
let along = 0.6;
let motion = false;
let showLines = false;

window.name = 'sjw-style';
/** the hill whose editor sent the user here */
const fromHill = new URLSearchParams(window.location.search).get('hill');

const statusEl = h('div', { id: 'status', class: 'note' });
const status = (text: string, warn = false): void => {
  statusEl.textContent = text;
  statusEl.className = warn ? 'warn' : 'note';
};

let queued = false;
const redraw = (): void => {
  if (queued) return;
  queued = true;
  setTimeout(() => {
    queued = false;
    draw();
  }, 30);
};

let cache: { scene: VecScene; frame: SceneFrame } | null = null;
const state = new StyleState({
  redraw,
  scene: () => {
    cache = null;
    redraw();
    if (!state.building) panel();
    top();
  },
  status,
});

// ---- the preview ----
const whole = h('canvas');
const game = h('canvas');
const slider = h('input', { type: 'range', min: 0, max: 1, step: 0.005, value: String(along), oninput: (e: Event) => { along = Number((e.target as HTMLInputElement).value); redraw(); } });
$('preview').append(whole, game, h('label', {}, ['start', slider, 'wybieg']));

// ---- the test jump: the game in a frame, on the test hill as the style draws it now ----
let jump: HTMLIFrameElement | null = null;
function testJump(on: boolean): void {
  jump?.remove();
  jump = null;
  const m = state.model;
  if (on && m?.built && !state.building) {
    if (!writeDraft(m)) return status('Nie mogę zapisać szkicu (localStorage zablokowany).', true);
    jump = h('iframe', { title: 'skok testowy', style: { flex: '1', minHeight: '0', border: '0', width: '100%' } });
    jump.addEventListener('load', () => jump?.focus());
    jump.src = `index.html?hill=pack-${encodeURIComponent(m.cfg.id)}&draft=1&perf=1&light=${styleId(season, weather)}`;
    $('center').append(jump);
  }
  viewBar();
  panel();
}

function draw(): void {
  const m = state.model;
  const imp = m?.built?.pack.imp;
  if (!m || !imp || state.building || !m.cfg.vector) return;
  const recipe = normalizeVector(m.cfg.vector, vectorSeed(m.cfg.id));
  if (!cache) {
    const frame = frameFrom(imp, m.svg, m.cfg, previewFov(), previewBase());
    if (!frame) return status('Nie umiem odczytać profilu.', true);
    cache = { frame, scene: buildScene(recipe, frame) };
  }
  const { frame, scene } = cache;
  state.light.view = styleId(season, weather);
  const light = state.light.lighting(recipe);
  const styled = state.light.scene(scene, recipe, light, m.cfg.attendance);
  const pics = state.svg.lit(recipe, light, sceneFiles(styled));
  const time = motion ? performance.now() / 1000 : undefined;
  const room = Math.max(320, $('preview').clientWidth - 16);
  const tall = Math.max(320, $('preview').clientHeight - 60);
  const one = (shown: VecScene, c: HTMLCanvasElement, view: { w: number; h: number }, n: number, at: { gx: number; gy: number }): void => {
    c.width = Math.max(1, Math.round(view.w * n));
    c.height = Math.max(1, Math.round(view.h * n));
    composeFrame(c.getContext('2d')!, shown, { n, ...at, pngLayers: m.cfg.layers, grid: frame.input, png: () => undefined, pics, offset: m.cfg.profileOffset, time });
  };
  const lines = hillLines(frame.input);
  const x = lines.start + along * (lines.end - lines.start);
  const view = { w: frame.fovW, h: frame.fovH };
  const cam = cameraAt(x, lines.profile(x), frame.input, view);
  // on the whole hill the far layers (made for a moving camera) are stretched over it
  const { w: W, h: H } = frame.input;
  const spread = { ...styled, layers: styled.layers.map((l) => (l.parallax === 1 && l.parallaxY === 1 ? l : { ...l, fit: { ...l.fit, e: Math.max(W / l.w, H / l.h), ox: 0, oy: 0 } })) };
  one(spread, whole, { w: W, h: H }, Math.min(room / W, (tall * 0.45) / H), { gx: 0, gy: 0 });
  const n = Math.max(1, Math.min(3, room / view.w, (tall * 0.55) / view.h));
  one(styled, game, view, n, cam);
  views = [{ c: whole, scene: spread, n: whole.width / W, gx: 0, gy: 0 }, { c: game, scene: styled, n, ...cam }];
  // the camera of the game on the whole hill
  const g = whole.getContext('2d')!;
  const k = whole.width / frame.input.w;
  g.strokeStyle = '#ffd23f';
  g.strokeRect(cam.gx * k, cam.gy * k, view.w * k, view.h * k);
  if (showLines) drawPhysicsLines(game.getContext('2d')!, m.built!.hill.profile, imp.report, Math.round(cam.gx * n), Math.round(cam.gy * n), n);
  frames();
}
// ---- the sprites of the style: frames in the preview and dragging them ----
interface Shown { c: HTMLCanvasElement; scene: VecScene; n: number; gx: number; gy: number }
let views: Shown[] = [];
let drag: { i: number; view: Shown; x: number; y: number; dx: number; dy: number } | null = null;

/** canvas px of a layer's origin and of one of its px, as composeFrame draws it; null when the scene has not the layer */
function onCanvas(v: Shown, id: string): { x: number; y: number; k: number } | null {
  const l = v.scene.layers.find((q) => q.id === id);
  if (!l) return null;
  const world = l.parallax === 1 && l.parallaxY === 1;
  const e = l.fit?.e ?? 1;
  const k = v.n * e;
  const x = (world ? 0 : Math.round((l.fit?.ox ?? 0) * v.n)) - Math.round(l.parallax * v.gx * v.n) + (l.art?.dx ?? 0) * k;
  const y = (world ? 0 : Math.round((l.fit?.oy ?? 0) * v.n)) - Math.round(l.parallaxY * v.gy * v.n) + (l.art?.dy ?? 0) * k;
  return { x, y, k };
}

function frames(): void {
  if (tab !== 'arena') return;
  for (const v of views) {
    const g = v.c.getContext('2d')!;
    g.save();
    g.setTransform(1, 0, 0, 1, 0, 0);
    if (seatsOfStand !== null) seatHandles(g, v);
    else state.placed.forEach((p, i) => {
      const at = onCanvas(v, p.layer);
      if (!at) return;
      const moving = drag?.i === i ? drag : null;
      g.setLineDash(moving ? [] : [5, 4]);
      g.lineWidth = moving ? 2 : 1;
      g.strokeStyle = moving ? '#ffd23f' : 'rgba(255,255,255,0.6)';
      g.strokeRect(at.x + (p.x + (moving?.dx ?? 0)) * at.k, at.y + (p.y + (moving?.dy ?? 0)) * at.k, p.w * at.k, p.h * at.k);
    });
    g.restore();
  }
}

/** the stand whose rows are edited: canvas px of the corners of its areas */
function seatCorners(v: Shown): [number, number][][] {
  const p = state.placed.find((q) => q.index === seatsOfStand);
  const at = p && onCanvas(v, p.layer);
  if (!p || !at) return [];
  const list = seatDrag?.view === v ? seatDrag.seats : seatsNow(state, p.index);
  return list.map((b) => b.points.map(([u, w]): [number, number] => [at.x + (p.x + u * p.w) * at.k, at.y + (p.y + w * p.h) * at.k]));
}

function seatHandles(g: CanvasRenderingContext2D, v: Shown): void {
  g.strokeStyle = g.fillStyle = '#ffd23f';
  g.lineWidth = 1.5;
  for (const c of seatCorners(v)) {
    g.beginPath();
    c.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
    g.closePath();
    g.stroke();
    for (const [x, y] of c) g.fillRect(x - 3, y - 3, 6, 6);
  }
}

let seatDrag: { view: Shown; area: number; corner: number | null; x: number; y: number; from: SpriteSeats[]; seats: SpriteSeats[] } | null = null;

/** the corner under the pointer, else the area around it */
function seatHit(v: Shown, x: number, y: number): { area: number; corner: number | null } | null {
  const all = seatCorners(v);
  for (let a = all.length - 1; a >= 0; a--) {
    const corner = all[a]!.findIndex(([px, py]) => Math.hypot(px - x, py - y) <= 7);
    if (corner >= 0) return { area: a, corner };
  }
  for (let a = all.length - 1; a >= 0; a--) {
    const xs = all[a]!.map((q) => q[0]);
    const ys = all[a]!.map((q) => q[1]);
    if (x >= Math.min(...xs) - 6 && x <= Math.max(...xs) + 6 && y >= Math.min(...ys) - 6 && y <= Math.max(...ys) + 6) return { area: a, corner: null };
  }
  return null;
}

function dragging(c: HTMLCanvasElement): void {
  const point = (e: PointerEvent): [number, number] => {
    const b = c.getBoundingClientRect();
    return [((e.clientX - b.left) * c.width) / b.width, ((e.clientY - b.top) * c.height) / b.height];
  };
  c.addEventListener('pointerdown', (e) => {
    const view = views.find((v) => v.c === c);
    if (tab !== 'arena' || !view) return;
    const [x, y] = point(e);
    if (seatsOfStand !== null) {
      const hit = seatHit(view, x, y);
      if (!hit) return;
      const from = seatsNow(state, seatsOfStand);
      seatDrag = { view, ...hit, x, y, from, seats: from };
      c.setPointerCapture(e.pointerId);
      e.preventDefault();
      return;
    }
    // the topmost first: the last one put down
    for (let i = state.placed.length - 1; i >= 0; i--) {
      const p = state.placed[i]!;
      const at = onCanvas(view, p.layer);
      if (!at) continue;
      const u = (x - at.x) / at.k;
      const v = (y - at.y) / at.k;
      if (u < p.x || u > p.x + p.w || v < p.y || v > p.y + p.h) continue;
      drag = { i, view, x, y, dx: 0, dy: 0 };
      c.setPointerCapture(e.pointerId);
      e.preventDefault();
      redraw();
      return;
    }
  });
  c.addEventListener('pointermove', (e) => {
    if (seatDrag && seatDrag.view.c === c) {
      const d = seatDrag;
      const p = state.placed.find((q) => q.index === seatsOfStand)!;
      const at = onCanvas(d.view, p.layer)!;
      const [x, y] = point(e);
      const du = (x - d.x) / at.k / p.w;
      const dv = (y - d.y) / at.k / p.h;
      d.seats = d.from.map((b, a) => (a !== d.area ? b : { ...b, points: b.points.map(([u, w], i): [number, number] => (d.corner === null || d.corner === i ? [Math.round((u + du) * 1000) / 1000, Math.round((w + dv) * 1000) / 1000] : [u, w])) }));
      redraw();
      return;
    }
    if (!drag || drag.view.c !== c) return;
    const at = onCanvas(drag.view, state.placed[drag.i]!.layer)!;
    const [x, y] = point(e);
    drag.dx = (x - drag.x) / at.k;
    drag.dy = (y - drag.y) / at.k;
    redraw();
  });
  const drop = (): void => {
    if (seatDrag && seatDrag.view.c === c) {
      const { seats, from } = seatDrag;
      seatDrag = null;
      if (seats !== from && seatsOfStand !== null) void setSeats(state, seatsOfStand, seats).then(panel);
      return;
    }
    if (!drag || drag.view.c !== c) return;
    const { i, dx, dy } = drag;
    drag = null;
    if (!dx && !dy) return redraw();
    const p = state.placed[i]!;
    const places = state.arenaPlaces();
    void state.setArena(places.map((q, j) => (j === p.index ? { ...q, ...p.moved(dx, dy) } : q))).then(panel);
  };
  c.addEventListener('pointerup', drop);
  c.addEventListener('pointercancel', drop);
}
dragging(whole);
dragging(game);

setInterval(() => { if (motion && !(genOf(tab) && genView === 'gen')) redraw(); }, 80);
window.addEventListener('resize', redraw);

/** a small picture of the whole hill, for a variant's card */
function thumbnail(): string {
  const c = document.createElement('canvas');
  c.width = 260;
  c.height = Math.max(1, Math.round((260 * whole.height) / Math.max(1, whole.width)));
  c.getContext('2d')!.drawImage(whole, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', 0.7);
}

const select = <T extends string>(list: readonly (readonly [T, string])[], value: T, on: (v: T) => void): HTMLSelectElement => {
  const s = h('select', { onchange: () => on(s.value as T) });
  for (const [v, label] of list) s.add(new Option(label, v));
  s.value = value;
  return s;
};

function viewBar(): void {
  const bar = $('viewBar');
  clear(bar);
  const check = (label: string, value: boolean, on: (v: boolean) => void): HTMLElement =>
    h('label', {}, [h('input', { type: 'checkbox', checked: value, onchange: (e: Event) => { on((e.target as HTMLInputElement).checked); redraw(); } }), ` ${label}`]);
  bar.append(
    'Skocznia testowa ',
    select<string>(TEST_HILLS.map((t) => [t.id, t.label] as const), state.hill, (v) => { state.hill = v; void state.build(); }),
    select(SEASONS.map((s) => [s.id, s.label] as const), season, (v) => { season = v; redraw(); }),
    select(WEATHERS.map((w) => [w.id, w.label] as const), weather, (v) => { weather = v; redraw(); }),
    check('ruch', motion, (v) => (motion = v)),
    check('profil', showLines, (v) => (showLines = v)),
    h('button', { textContent: 'Zbuduj od nowa', onclick: () => void state.build() }),
    h('button', { textContent: layersOpen ? 'Warstwy ▸' : '◂ Warstwy', onclick: () => { layersOpen = !layersOpen; viewBar(); panel(); redraw(); } }),
    h('button', { textContent: jump ? '← Wróć do podglądu' : '▶ Skok testowy', class: 'primary', onclick: () => testJump(!jump) }),
  );
}

function top(): void {
  const bar = $('top');
  if (!state.raw) return;
  clear(bar);
  const pick = select<string>(state.ids.map((id) => [id, id] as const), state.raw.id, (id) => {
    if (state.dirty && !window.confirm('Niezapisane zmiany stylu przepadną. Przełączyć?')) return top();
    void state.open(id);
  });
  bar.append(
    h('h1', { textContent: 'Edytor stylów' }),
    h('a', { textContent: '← Edytor skoczni', href: fromHill ? `hill-editor.html?hill=${encodeURIComponent(fromHill)}` : 'hill-editor.html', target: 'sjw-hill', style: { color: 'inherit' } }),
    pick,
    h('button', { textContent: state.dirty ? 'Zapisz styl •' : 'Zapisz styl', class: state.dirty ? 'primary' : '', onclick: () => void state.save().then(() => { status(`Zapisano public/styles/${state.raw.id}.json`); top(); }).catch((e) => status(`Nie zapisano: ${(e as Error).message}`, true)) }),
    h('button', {
      textContent: 'Nowy styl z kopii',
      onclick: () => {
        const name = window.prompt('Nazwa nowego stylu');
        const id = name?.toLowerCase().replace(/ł/g, 'l').normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
        if (!name || !id) return;
        if (state.ids.includes(id)) return status(`Styl ${id} już jest.`, true);
        void state.copyAs(id, name).catch((e) => status((e as Error).message, true));
      },
    }),
    ...bundleButtons({
      kind: 'style',
      id: () => state.raw.id,
      status,
      imported: (id) => { window.location.search = `?style=${encodeURIComponent(id)}`; },
    }),
    statusEl,
  );
}

function panel(): void {
  const bar = $('tabs');
  clear(bar);
  for (const [id, label] of TABS) bar.append(h('button', { textContent: label, class: id === tab ? 'on' : '', onclick: () => { tab = id; panel(); redraw(); } }));
  const box = $('panel');
  const scroll = box.scrollTop;
  clear(box);
  const gen = genOf(tab);
  $('preview').style.display = jump || (gen && genView === 'gen') ? 'none' : 'flex';
  $('gens').style.display = !jump && gen && genView === 'gen' ? 'flex' : 'none';
  if (!state.style || !state.model?.cfg.vector) return;
  const ctx = { state, status, thumbnail, panel };
  const title = (textContent: string): HTMLElement => h('h3', { textContent });
  const showPreview = (): void => { genView = 'preview'; panel(); };
  if (tab === 'meta') box.append(...metaPanel(), randomButton(ctx), title('Paleta'), ...palettePanel(ctx));
  if (tab === 'jump') box.append(...standingPanel(ctx), title('Kolory i faktury'), ...jumpPanel(ctx), ...variantsPanel(ctx, 'look'));
  if (gen) box.append(...gensPanel(gen), ...variantsPanel(ctx, gen, showPreview));
  if (tab === 'arena') box.append(title('Sprite’y'), ...spritesPanel(ctx), title('Bandy'), ...bandsPanel(ctx), title('Kibice'), ...crowdPanel(ctx), ...seatsPanel(ctx), ...variantsPanel(ctx, 'arena'));
  if (tab === 'fog') box.append(...fogPanel(ctx), ...beamPanel(ctx));
  if (tab === 'sound') box.append(soundBox);
  if (tab === 'perf') box.append(...perfPanel());
  sound.show(tab === 'sound');
  // the order of the layers stays beside the preview, whatever tab is open
  const strip = $('strip');
  const at = strip.scrollTop;
  clear(strip);
  strip.style.display = layersOpen && !jump ? 'flex' : 'none';
  if (layersOpen) strip.append(...layersPanel(ctx));
  strip.scrollTop = at;
  box.scrollTop = scroll;
}

// ---- sound: the hill editor's tab, writing into the style ----
const soundStore = new SoundStore();
const soundBox = h('div', { style: { display: 'flex', flexDirection: 'column', gap: '8px' } });
const sound = new SoundTab(soundBox, {
  model: () => state.model!,
  store: soundStore,
  dev: () => true,
  forStyle: true,
  status: (t, level) => status(t, level === 'bad' || level === 'warn'),
  changed: () => {
    const own = state.model!.cfg.sound;
    state.raw.sound = own ? (JSON.parse(JSON.stringify(own)) as typeof own) : undefined;
    state.dirty = true;
    top();
  },
  saveHill: async () => undefined,
});

// ---- speed and readability of the style on the test hill ----
let perfText: string[] = [];

type GameWin = Window & {
  sjBench?: () => Promise<{ stats: { mean: number; p95: number; p99: number; worst: number }; loadMs: number; n: number; layers: number; memMB: number }>;
  sjContrastTest?: () => Promise<{ frames: number; weak: number; warning: boolean | null } | null>;
};

/** opens the test jump and waits for one of the game's measuring functions */
async function inGame<K extends keyof GameWin & ('sjBench' | 'sjContrastTest')>(name: K): Promise<NonNullable<GameWin[K]>> {
  testJump(true);
  for (let i = 0; i < 200; i++) {
    await wait(100);
    const fn = (jump?.contentWindow as GameWin | null | undefined)?.[name];
    if (fn) return fn as NonNullable<GameWin[K]>;
  }
  throw new Error('gra się nie wczytała');
}

async function measure(what: () => Promise<string>): Promise<void> {
  status('mierzę…');
  try {
    perfText = [await what(), ...perfText].slice(0, 8);
    status('Zmierzone.');
  } catch (e) {
    status(`Pomiar nieudany: ${String(e)}`, true);
  }
  testJump(false);
}

function perfPanel(): HTMLElement[] {
  const shapes = cache?.scene.layers.reduce((n, l) => n + l.shapes.length, 0) ?? 0;
  const bench = (): Promise<void> => measure(async () => {
    const r = await (await inGame('sjBench'))();
    return `Klatka średnio ${r.stats.mean} ms, p95 ${r.stats.p95} ms, najgorsza ${r.stats.worst} ms · wczytanie ${r.loadMs} ms · ${r.layers} warstw, ${r.memMB} MB, N ${r.n} · 60 Hz: ${r.stats.p95 <= 16.7 ? 'ok' : 'za wolno'}`;
  });
  const contrast = (): Promise<void> => measure(async () => {
    const r = await (await inGame('sjContrastTest'))();
    if (!r || r.warning === null) return 'Kontrast: za mało klatek lotu.';
    return `Kontrast (${weather}): ${r.warning ? 'słabo widać skoczka' : 'skoczek widoczny'}, słabe klatki ${r.weak}/${r.frames}.`;
  });
  const bake = (): void => {
    if (!cache) return;
    const { stats } = bakeVector(cache.scene, 4);
    perfText = [`Wypiek sceny (N = 4): ${stats.ms.toFixed(0)} ms, ${(stats.bytes / 1048576).toFixed(0)} MB, ${stats.tiles} kafli.`, ...perfText].slice(0, 8);
    panel();
  };
  return [
    h('div', { class: 'note', textContent: `Mierzone na skoczni testowej, w wybranej porze i pogodzie. Kształtów w scenie: ${shapes}.` }),
    h('div', { class: 'row' }, [
      h('button', { textContent: 'Benchmark skoku', class: 'primary', onclick: () => void bench() }),
      h('button', { textContent: 'Test kontrastu', onclick: () => void contrast() }),
      h('button', { textContent: 'Czas wypieku', onclick: bake }),
    ]),
    ...perfText.map((t) => h('div', { class: 'box', textContent: t })),
  ];
}

function metaPanel(): HTMLElement[] {
  const text = (label: string, value: string, set: (v: string) => void): HTMLElement =>
    h('div', { class: 'row' }, [h('span', { class: 'name', textContent: label }), h('input', { value, style: { flex: '1' }, onchange: (e: Event) => { set((e.target as HTMLInputElement).value.trim()); void state.changed(); top(); } })]);
  return [
    h('div', { class: 'box' }, [
      text('nazwa', state.raw.name, (v) => { if (v) state.raw.name = v; }),
      text('autor', state.raw.author ?? '', (v) => { state.raw.author = v || undefined; }),
      text('skrót', state.raw.short ?? '', (v) => { state.raw.short = v || undefined; }),
      h('div', { class: 'note', textContent: `Plik: public/styles/${state.raw.id}.json` }),
    ]),
  ];
}

function gensPanel(gen: GenKind): HTMLElement[] {
  for (const g of GENERATORS) state.boxes[g.kind].classList.toggle('on', g.kind === gen);
  state.tabs[gen].show(true);
  simplify(gen);
  const label = GENERATORS.find((g) => g.kind === gen)!.label;
  return [
    h('div', { class: 'row' }, ([['gen', 'Generator'], ['preview', 'Podgląd stylu']] as const).map(([v, l]) => h('button', { textContent: l, class: v === genView ? 'on' : '', onclick: () => { genView = v; panel(); redraw(); } }))),
    h('div', { class: 'box' }, [
      h('div', { class: 'row' }, [
        h('button', { textContent: 'Losuj', onclick: () => reroll(gen) }),
        h('button', { textContent: `Zatwierdź wariant: ${label}`, class: 'primary', onclick: () => void approve(gen) }),
      ]),
      h('div', { class: 'note', textContent: 'Losuj albo ustaw po prawej, „Pokaż w podglądzie stylu”, a gdy się podoba, zatwierdź.' }),
      h('div', { class: 'note', textContent: state.drafts[gen] ? 'Jest wersja robocza, jeszcze niezatwierdzona.' : '' }),
    ]),
  ];
}

/** what a generator hides until "Więcej ustawień": the finer settings and the files */
const FINER: Record<GenKind, string> = {
  sky: 'aside > section:has(#sunSliders), aside > section:has(#auroraSliders), aside > section:has(#exportSvg)',
  mountains: '#sectionBox, #rockBox, #beltOptions, #brushBox, aside > section:has(#exportSvg)',
  hills: '#surfaceSliders, #rockLook, #brushPaint, #brushErase, #brushClear, #brushSliders, aside > section:has(#exportSvg)',
  slopes: 'aside > details, #rockEditSliders, header',
};
const simplified = new WeakSet<Document>();

function simplify(kind: GenKind): void {
  const frame = state.boxes[kind].querySelector('iframe');
  if (!frame) return;
  const run = (): void => {
    const doc = frame.contentDocument;
    const aside = doc?.querySelector('aside');
    if (!doc || !aside || simplified.has(doc)) return;
    simplified.add(doc);
    doc.head.append(Object.assign(doc.createElement('style'), { textContent: `body.simple :is(${FINER[kind]}) { display: none !important; }` }));
    doc.body.classList.add('simple');
    const more = Object.assign(doc.createElement('button'), { textContent: 'Więcej ustawień' });
    more.style.cssText = 'margin:8px 0;width:100%';
    more.onclick = () => { more.textContent = doc.body.classList.toggle('simple') ? 'Więcej ustawień' : 'Mniej ustawień'; };
    aside.append(more);
  };
  frame.addEventListener('load', run);
  run();
}

/** the generator's own dice */
function reroll(kind: GenKind): void {
  const doc = state.boxes[kind].querySelector('iframe')?.contentDocument;
  const dice = doc?.getElementById('rerollAll') ?? doc?.getElementById('reroll');
  if (!dice) return status('Generator jeszcze się wczytuje.', true);
  dice.click();
  (doc!.getElementById('gameSave') as HTMLButtonElement | null)?.click();
}

const wait = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));

async function approve(kind: GenKind): Promise<void> {
  // what the generator holds now goes into the scene first: the picture and the hash are of exactly that
  const send = state.boxes[kind].querySelector('iframe')?.contentDocument?.getElementById('gameSave') as HTMLButtonElement | null;
  send?.click();
  await wait(900);
  await state.finish();
  const data = state.tabs[kind].project();
  if (!data) return status('Generator jeszcze się wczytuje.', true);
  // twice: the first drawing asks for the new pictures, the second has them
  cache = null;
  draw();
  await wait(700);
  draw();
  const v = addVariant(state, kind, data, thumbnail());
  v.hill = state.hill;
  v.hash = state.hashOf(kind);
  delete state.drafts[kind];
  state.choice[kind] = v.id;
  await state.changed();
  status(`Zatwierdzono „${v.name}”. Pamiętaj o „Zapisz styl”.`);
}

for (const g of GENERATORS) $('gens').append(state.boxes[g.kind]);
window.addEventListener('beforeunload', (e) => { if (state.dirty) e.preventDefault(); });
void userStore().then(() => Promise.all([state.start(), soundStore.load()])).then(() => { viewBar(); top(); panel(); redraw(); }).catch((e) => status(`Błąd: ${(e as Error).message}`, true));
// for the console and checks
Object.assign(window, { styleEditor: state });

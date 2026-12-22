// H1: the "Skocznia" tab of the developer panel: hill, pictures, offsets, FOV / N / k, overlays, import report, actions.
// The panel (devPanel.ts) hands in its small DOM helpers; everything here only edits DevState.pack and tells the host.
import type { HillReport, IdealStats } from '../sim';
import type { PackConfig } from '../game/pack';
import type { PackInfo } from '../game/render/pack/renderer';
import { FOVS } from '../game/render/pack/viewOptions';
import { kOfFile } from '../vector/packLayers';
import type { DevState } from './devState';
import { gameLookSection } from './lookControls';

/** what the tab shows (main.ts builds it from the pack hill and the pack renderer) */
export interface PackPanelData {
  /** the hill's config with the panel / URL overrides applied */
  cfg: PackConfig;
  info: PackInfo;
  report: HillReport;
  warnings: string[];
  ideal: IdealStats;
  tuned: NonNullable<PackConfig['tuned']> | null;
  msg: string;
}

export interface PackPanelHost {
  data(): PackPanelData | null;
  actions: { save(): Promise<void>; tune(): Promise<void>; reload(files: boolean): Promise<void>; replay(): void };
}

type Setter<T> = (v: T) => void;

export interface TabKit {
  h: (tag: string, props?: Record<string, unknown>, kids?: (Node | string)[]) => HTMLElement;
  row: (label: string, ...kids: (Node | string)[]) => HTMLDivElement;
  select: (opts: [string, string][], value: string, set: Setter<string>) => HTMLSelectElement;
  check: (value: boolean, set: Setter<boolean>) => HTMLInputElement;
  slider: (min: number, max: number, step: number, value: number, set: Setter<number>, out?: HTMLElement, fmt?: (v: number) => string) => HTMLInputElement;
  st: DevState;
  /** panel-wide info (hill, gate) and the actions of the host */
  info: { hillId: string; gate: number };
  hills: { id: string; label: string }[];
  pack: PackPanelHost;
  actions: { restart(): void; newSeed(): void; copyLink(): void };
  changed: (...k: (keyof DevState)[]) => void;
  rebuild: () => void;
}

export function buildPackTab(root: HTMLElement, kit: TabKit): void {
  const { h, row, select, check, slider, st, pack, changed } = kit;
  const pk = pack.data();
  if (!pk) {
    root.append(h('div', { class: 'ro', textContent: 'Wczytuję skocznię...' }));
    return;
  }
  const p = st.pack;
  const c = pk.cfg;
  const set = (patch: Partial<typeof p>): void => {
    Object.assign(p, patch);
    changed('pack');
  };
  const num = (v: number, on: Setter<number>): HTMLInputElement => {
    const i = h('input', { type: 'number', value: String(v) }) as HTMLInputElement;
    i.style.width = '64px';
    i.addEventListener('change', () => on(Number.isFinite(i.valueAsNumber) ? i.valueAsNumber : v));
    return i;
  };
  const opt = (values: number[], cur: number | null, autoLabel: string, on: Setter<number | null>, fmt: (v: number) => string = String): HTMLSelectElement =>
    select([['', autoLabel], ...values.map((v) => [String(v), fmt(v)] as [string, string])], cur === null ? '' : String(cur), (v) => on(v === '' ? null : Number(v)));

  root.append(h('h3', { textContent: 'Skocznia (profil SVG + obrazy PNG)' }));
  const info = kit.info;
  root.append(row('skocznia', select(kit.hills.map((x) => [x.id, x.label]), info.hillId, (v) => { st.hill = v; changed('hill'); })));
  root.append(row('belka',
    h('button', { textContent: '−', onclick: () => { st.gate = Math.max(1, info.gate - 1); changed('gate'); } }), h('b', { textContent: String(info.gate) }),
    h('button', { textContent: '+', onclick: () => { st.gate = Math.min(30, info.gate + 1); changed('gate'); } })));
  root.append(h('div', { class: 'ro', textContent: `profil: ${c.profile} (płótno ${pk.info.canvas.w}×${pk.info.canvas.h} px siatki)` }));

  root.append(h('h3', { textContent: 'Warstwy obrazów (z rosnące = bliżej kamery)' }));
  const setLayer = (id: string, patch: Record<string, unknown>): void => {
    p.layers = { ...p.layers, [id]: { ...(p.layers[id] ?? {}), ...patch } };
    changed('pack');
  };
  const fileOpts = Array.from(new Set([...pk.info.files, ...c.layers.map((l) => l.file)])).sort();
  for (const l of c.layers) {
    const li = pk.info.layers.find((x) => x.id === l.id);
    root.append(h('div', { class: 'ro', textContent: `${l.id}${li ? ` · ${li.w}×${li.h} px` : ' · (nie wczytana)'}` }));
    root.append(row('plik', select(fileOpts.map((f) => [f, f] as [string, string]), l.file, (v) => setLayer(l.id, { file: v, k: kOfFile(v) }))));
    root.append(row('k, z', num(l.k, (v) => setLayer(l.id, { k: Math.max(1, Math.round(v)) })), num(l.z, (v) => setLayer(l.id, { z: v })), h('span', { class: 'ro', textContent: 'skala pliku, kolejność' })));
    root.append(row('x, y', num(l.offsetX, (v) => setLayer(l.id, { offsetX: v })), num(l.offsetY, (v) => setLayer(l.id, { offsetY: v })), h('span', { class: 'ro', textContent: 'px siatki' })));
    root.append(row('paralaksa x, y', num(l.parallaxX, (v) => setLayer(l.id, { parallaxX: v })), num(l.parallaxY, (v) => setLayer(l.id, { parallaxY: v })), h('span', { class: 'ro', textContent: '1 = z terenem' })));
    const bOut = h('span', { class: 'ro', textContent: `${l.brightness}%` });
    root.append(row('jasność', slider(0, 200, 1, l.brightness, (v) => setLayer(l.id, { brightness: v }), bOut, (v) => `${v}%`), bOut, h('label', { textContent: 'lustro' }), check(l.mirror, (on) => setLayer(l.id, { mirror: on }))));
    if (li?.note) root.append(h('div', { class: 'warn', textContent: `${l.id}: ${li.note}` }));
  }
  for (const n of pk.info.notes) root.append(h('div', { class: 'warn', textContent: n }));
  const po = c.profileOffset ?? { dx: 0, dy: 0 };
  root.append(row('profil x, y', num(po.dx, (v) => set({ px: v })), num(po.dy, (v) => set({ py: v })), h('span', { class: 'ro', textContent: 'px siatki (fizyka)' })));
  root.append(h('div', { class: 'ro', textContent: 'Dodawanie, usuwanie i kolejność warstw: strona edytora (hill-editor.html).' }));

  const est = pk.info.estimate;
  const col = { ok: '#6f6', warn: '#fd3', bad: '#f66' } as const;
  root.append(h('h3', { textContent: 'Wydajność (szacunek)' }));
  const estLine = h('div', { class: 'ro', textContent: `pamięć warstw ${est.mb.toFixed(0)} MB · kafle ${est.tiles} · największy bok ${est.maxSide} px · ${est.mpx.toFixed(1)} Mpx/klatkę (×${est.overdraw.toFixed(1)} ekranu)` });
  estLine.style.color = col[est.level];
  root.append(estLine);
  for (const n of est.notes) root.append(h('div', { class: 'warn', textContent: `⚠ ${n.text}` }));
  root.append(row('licznik fps', check(p.perf, (on) => set({ perf: on })), h('span', { class: 'ro', textContent: 'fps, ms/klatkę, pamięć warstw w rogu (?perf=1)' })));

  root.append(h('h3', { textContent: 'Okno, pole widzenia i skale' }));
  root.append(row('okno gry', select([['', 'okno przeglądarki (max 2800×1200)'], ['1920', '1920×1200'], ['1280', '1280×800'], ['640', '640×400']], p.win === null ? '' : String(p.win), (v) => set({ win: v === '' ? null : Number(v), n: null }))));
  root.append(row('FOV (16:10)', select(FOVS.map((f) => [String(f.w), `${f.w}×${f.h}`] as [string, string]), String(pk.info.base.w), (v) => set({ fov: Number(v) === 320 ? null : Number(v), n: null }))));
  root.append(row('stałe 16:10', check(p.aspect === 'fixed', (on) => set({ aspect: on ? 'fixed' : null })), h('span', { class: 'ro', textContent: `?ar=fixed; bez tego pole widzenia rośnie do kształtu okna przy tym samym N (teraz ${pk.info.fov.w}×${pk.info.fov.h})` })));
  root.append(row('rozdzielczość (N)', opt(pk.info.nOptions, p.n, `auto (${pk.info.n})`, (v) => set({ n: v }), (v) => `N = ${v}`)));
  root.append(h('div', { class: 'ro', textContent: `okno ${Math.round(pk.info.box.w)}×${Math.round(pk.info.box.h)} · gra ${pk.info.fov.w * pk.info.n}×${pk.info.fov.h * pk.info.n} px (N = ${pk.info.n}), pokazana ×${Math.max(1, Math.round(pk.info.nOptions[pk.info.nOptions.length - 1]! / pk.info.n))}; k warstwy najlepiej dzieli N, bez wygładzania` }));
  root.append(h('h3', { textContent: 'Strój i widoczność' }), gameLookSection());

  root.append(h('h3', { textContent: 'Nakładki' }));
  root.append(row('profil + P/K/HS', check(p.lines, (on) => set({ lines: on })), h('span', { class: 'ro', textContent: 'niebieski najazd, czerwony próg, czarny zeskok' })));
  root.append(row('linie strefy', check(p.zone, (on) => set({ zone: on }))));
  root.append(row('gładki tor', check(p.smooth, (on) => set({ smooth: on })), h('span', { class: 'ro', textContent: 'skoczek i narty na gładkim profilu z SVG (tylko rysowanie, fizyka bez zmian)' })));
  root.append(row('śnieg', select([['0', 'brak'], ['1', 'lekki'], ['2', 'średni'], ['3', 'mocny']], String(st.snow), (v) => { st.snow = Number(v) as DevState['snow']; changed('snow'); })));

  root.append(h('h3', { textContent: 'Raport importu profilu' }));
  const r = pk.report;
  const pt = (n: string, q: HillReport['P']): string => (q ? `${n} ${q.x.toFixed(1)} m, ${q.slopeDeg.toFixed(1)}°` : `${n} —`);
  root.append(h('div', { class: 'ro', textContent: `K${r.kr}  HS${r.hs}  ·  ${pt('P', r.P)}  ·  ${pt('K', r.K)}  ·  ${pt('HS', r.HS)}` }));
  root.append(h('div', { class: 'ro', textContent: `uskok pod progiem ${r.dropAt1m.toFixed(2)} m; najazd ${(-r.inrunStartX).toFixed(0)} m, ${r.inrunDeg.toFixed(1)}°; profil do x = ${r.endX.toFixed(0)} m` }));
  root.append(h('div', { class: 'ro', textContent: `idealny skok (20 seedów, belka 15): średnio ${pk.ideal.mean.toFixed(1)} m (${pk.ideal.min.toFixed(0)}…${pk.ideal.max.toFixed(0)}), K = ${r.kr}` }));
  for (const w of pk.warnings) root.append(h('div', { class: 'warn', textContent: `⚠ ${w}` }));
  if (pk.tuned) root.append(h('div', { class: 'ro', textContent: `dostrojone (informacyjnie): plsave ${pk.tuned.plsave}, vxfinal ${pk.tuned.vxfinal}` }));
  root.append(row('', h('button', { textContent: 'dostrój', title: 'liczy plsave / vxfinal tak, by idealny skok lądował w K; nie zmienia gry', onclick: () => void pack.actions.tune() })));

  root.append(h('h3', { textContent: 'Akcje' }));
  root.append(row('',
    h('button', { textContent: 'restart skoku', onclick: () => kit.actions.restart() }),
    h('button', { textContent: 'nowy seed', onclick: () => kit.actions.newSeed() }),
    h('button', { textContent: 'powtórka (V)', onclick: () => pack.actions.replay() })));
  root.append(row('',
    h('button', { textContent: 'zapisz ustawienia skoczni', onclick: () => void pack.actions.save() }),
    h('button', { textContent: 'kopiuj link', onclick: () => kit.actions.copyLink() })));
  root.append(row('',
    h('button', { textContent: 'wczytaj pliki ponownie', title: 'SVG profilu, konfiguracja, obrazy PNG', onclick: () => void pack.actions.reload(true) }),
    h('button', {
      textContent: 'wyczyść zmiany',
      onclick: () => {
        Object.assign(p, { layers: {}, fov: null, n: null, win: null, px: null, py: null });
        changed('pack');
        kit.rebuild();
      },
    })));
  if (pk.msg) root.append(h('div', { class: 'ro', textContent: pk.msg }));
}

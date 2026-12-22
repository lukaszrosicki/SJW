// The hill editor page (hill-editor.html): tabs in the order a hill is made, each with its own side panel:
//   1 Dane skoczni (data and the profile view | profile generator) · 2 Linie · 3 Wektor skoczni (the hill and what belongs
//   to it) · 4 Zbocza · 5 Góry (far ranges) · 6 Pagórki i jeziora (forest hills, valley, lakes) · 7 Inne warstwy (all layers, the generated landscape) · 8 Światła · 9 Kolory · 10 Dźwięk ·
//   11 Podgląd i skok testowy (the whole picture | the game in a frame, benchmark, jumper contrast).
import { coverText, type CoverSummary } from '../game/render/jumper/coverage';
import { bundleButtons } from './bundle';
import { userStore } from '../userStore';
import { buildLookControls, loadPrefs } from '../ui/lookControls';
import { kitOfLook } from '../game/render/jumper/look';
import { type PackLayer, kOfFile, drawOrder } from '../vector/packLayers';
import { PERF, estimateStatic, makePerfRecord, type Level, type LayerSize } from '../game/render/pack/perf';
import { FOVS } from '../game/render/pack/viewOptions';
import { PREVIEW_WINDOWS, previewArParam, previewFov, previewView, type PreviewWindow } from './previewView';
import { SAFETY } from '../sim/hill/safety';
import type { IdealJump, IdealStats, IdealWindMode } from '../sim';
import { clear, field, fmt, h, LEVEL_COLOR, numInput, section, selectOf } from './dom';
import { Images, listPngs } from './images';
import { canSave, configJson, download, fetchHill, fetchProfile, listHills, listProfiles, saveModel, saveProfileOnly, writeDraft } from './io';
import { ProfileView, drawHistogram } from './profileView';
import { PreviewTab } from './previewTab';
import { SvgStore } from './svgStore';
import { LightStore } from './lightStore';
import { ColourTab } from './colourTab';
import { GlowTab } from './glowTab';
import { LayersTab } from './layersTab';
import { SoundTab } from './soundTab';
import { SlopesTab } from './slopesTab';
import { SceneStyleBar } from './sceneStyle';
import { SoundStore } from './soundStore';
import { ATTENDANCES, INRUN_SURFACES, PRECIPS, type SoundTest, type SoundsFile } from '../audio/settings';
import { styleBar } from './styleBar';
import { LIGHT_STYLES, type LightStyleId } from '../vector/light/styles';
import { simulate, tune } from './sim';
import {
  acceptGuides, addLayer, emptyConfig, guideLines, guidesOf, hsMeters, markers, modelFrom, modernStartOf, moveLayer, pMeters, rebuild, removeGuides, removeLayer, renameLayer, safetyOf, setAuto, setMarker, slug,
  type Model,
} from './state';
import { GUIDES, VARIANT_GUIDES, cloneGuides, guidesIn, liftGuides, sameLine, type GuideId } from '../vector/guides';
import { readSvgLines } from '../vector/input';
import { composeLayers, downloadCanvas, planExport } from './exportHill';
import { VectorTab } from './vectorTab';

import { startAliveClient } from '../aliveClient';
import { deleteHill } from './io';
import { FisTab } from './fisTab';

const $ = <T extends HTMLElement>(id: string): T => document.getElementById(id) as T;

// ---- state ----
let m: Model = modelFrom(emptyConfig('nowa', 'Nowa skocznia', 'nowa'), '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"></svg>', 'nowa');
m.error = 'Wczytaj skocznię albo profil SVG (karta „Dane skoczni”, sekcja „Skocznia i dane”).';
let dev = false;
let files: string[] = [];
let selectedLayer: string | null = null;
/** layers switched off with the eye: not shown in the preview and not exported (editor only, not saved) */
const hiddenLayers = new Set<string>();
let jumps: IdealJump[] = [];
let simStats: IdealStats | null = null;
let simNote = '';
let tuneResult: { before: IdealStats; after: IdealStats; plsave: number; vxfinal: number } | null = null;
let busy = '';
let gate = 15;
let seeds = 30;
let windMode: 'off' | 'seed' | 'range' = 'seed';
let windFrom = -3;
let windTo = 3;
let n = 6;
let benchMsg = '';
let version = 0;
let framedVersion = -1;

const images = new Images(() => {
  preview?.refresh();
  renderPerf();
  vectorTab?.refresh();
});
/** the SVG files of the layers (tab "Warstwy") */
const svgStore = new SvgStore(() => {
  preview?.refresh();
  vectorTab?.refresh();
  colourTab?.refresh();
  glowTab?.refresh();
  layersTab?.refresh();
  arenaTab?.refresh();
});
/** the lighting styles: the shared palette and the style of the previews and of the test jump */
const lightStore = new LightStore();
// tab "Kolory"
let colourTab: ColourTab | null = null;
let glowTab: GlowTab | null = null;
let layersTab: LayersTab | null = null;
let arenaTab: LayersTab | null = null;
// tab "Dźwięk": the shared sounds, and what the test jump forces (not saved anywhere)
const soundStore = new SoundStore();
let soundTab: SoundTab | null = null;
let soundTest: SoundTest = {};
// tab "Podgląd całości"
let preview: PreviewTab | null = null;
// vector graphics (docs/16): the tab "Wektor"
let vectorTab: VectorTab | null = null;

function status(text: string, level: Level | '' = ''): void {
  const el = $('status');
  el.textContent = text;
  el.style.color = level ? LEVEL_COLOR[level] : '';
}

// ---- views ----
const profile = new ProfileView($<HTMLCanvasElement>('prof'), {
  model: () => m,
  changed: (k) => modelChanged(k === 'start' ? 'physics' : 'markers'),
  readout: (t) => ($('readout').textContent = t),
  guides: () => guideLines(m),
});
const profile2 = new ProfileView($<HTMLCanvasElement>('prof2'), {
  model: () => m,
  changed: () => modelChanged('markers'),
  readout: (t) => ($('readout2').textContent = t),
  guides: () => guideLines(m),
});
profile2.overlays = { strip: false, snow: true, chords: false };
preview = new PreviewTab($('previewTop'), $('previewView'), {
  model: () => m,
  images,
  svg: svgStore,
  light: lightStore,
  hidden: hiddenLayers,
  selected: () => selectedLayer,
  moved: (id, dx, dy) => {
    const l = m.cfg.layers.find((x) => x.id === id);
    if (!l) return;
    l.offsetX += dx;
    l.offsetY += dy;
    modelChanged('layers');
  },
});

vectorTab = new VectorTab($('vectorSide'), $('vectorView'), {
  model: () => m,
  images,
  dev: () => dev,
  status,
  changed: (what) => modelChanged(what),
  saveHill: () => doSave(),
  svg: svgStore,
  light: lightStore,
  download,
});

colourTab = new ColourTab($('colourSide'), $('colourView'), {
  model: () => m,
  images,
  svg: svgStore,
  light: lightStore,
  dev: () => dev,
  status,
  changed: () => modelChanged('data'),
  paletteChanged: () => { version++; },
  saveHill: () => doSave(),
  download,
});

glowTab = new GlowTab($('glowSide'), $('glowView'), {
  model: () => m,
  images,
  svg: svgStore,
  light: lightStore,
  dev: () => dev,
  status,
  changed: () => modelChanged('data'),
  saveHill: () => doSave(),
  openLayer: (id) => {
    layersTab?.openLayer(id);
    selectTab('layers');
  },
});

layersTab = new LayersTab($('layerSide'), $('layerView'), {
  editLights: (id) => {
    glowTab?.openLayer(id);
    selectTab('glows');
  },
  model: () => m,
  images,
  svg: svgStore,
  light: lightStore,
  dev: () => dev,
  status,
  changed: () => modelChanged('data'),
  saveHill: () => doSave(),
  download,
});

arenaTab = new LayersTab($('arenaSide'), $('arenaView'), {
  mode: 'arena',
  editLights: (id) => {
    glowTab?.openLayer(id);
    selectTab('glows');
  },
  model: () => m,
  images,
  svg: svgStore,
  light: lightStore,
  dev: () => dev,
  status,
  changed: () => modelChanged('data'),
  saveHill: () => doSave(),
  download,
});

const generatorHost = {
  model: () => m,
  svg: svgStore,
  light: lightStore,
  dev: () => dev,
  changed: () => modelChanged('data'),
  saveHill: () => doSave(),
};
const slopesTab = new SlopesTab($('tab-slopes'), { ...generatorHost, page: 'generator-zboczy-v6.html', title: 'Generator zboczy' });
const mountainsTab = new SlopesTab($('tab-mountains'), { ...generatorHost, page: 'generator-gor-v1.html?part=far', title: 'Generator gór' });
const hillsTab = new SlopesTab($('tab-hills'), { ...generatorHost, page: 'generator-pagorkow-v1.html', title: 'Generator pagórków i jezior' });
const skyTab = new SlopesTab($('tab-sky'), { ...generatorHost, page: 'generator-nieba-v1.html', title: 'Generator nieba' });
const sceneStyle = new SceneStyleBar($('styleBar'), {
  ...generatorHost,
  status: (text) => status(text),
  // back to front: each one builds on the layers of the ones before
  tabs: () => [skyTab, mountainsTab, hillsTab, slopesTab],
  reopen: () => { for (const t of [slopesTab, mountainsTab, hillsTab, skyTab]) t.reset(); arenaTab?.reset(); },
});

soundTab = new SoundTab($('soundSide'), {
  model: () => m,
  store: soundStore,
  dev: () => dev,
  status,
  changed: () => modelChanged('data'),
  saveHill: () => doSave(),
});

// ---- sections ----
const S = {
  hill: section('Skocznia i dane'),
  marks: section('K, P, HS i start skoczka'),
  lines: section('Linie na profilu', false),
  safety: section('Nachylenie i bezpieczeństwo'),
  adv: section('Zaawansowane (fizyka)', false),
  sim: section('Gdzie lądują skoki'),
  save: section('Zapis'),
  layers: section('Własne warstwy PNG'),
  perf: section('Wydajność i benchmark'),
};
// PK, plsave, vxfinal and the many-jump simulation: tuned by themselves at save, shown only on demand
const advFields = h('div', { class: 'body' });
S.adv.body.append(advFields, S.sim.el);
S.lines.body.append($('guidesSide'));
$('sections').append(S.hill.el, S.marks.el, S.lines.el, S.safety.el, S.adv.el, S.save.el);
$('perfSide').append(S.perf.el);

function renderHill(): void {
  const b = S.hill.body;
  clear(b);
  const hills = hillList;
  b.append(
    field('otwórz', selectOf([['', '— (nie zapisana) —'], ...hills.map((i) => [i, i] as [string, string])], hills.includes(m.cfg.id) ? m.cfg.id : '', (v) => v && void openHill(v)), h('span', { class: 'note', textContent: 'skocznie z public/hills/pack' })),
    field('profil z listy', selectOf([['', '— wybierz —'], ...profileList.map((p) => [p, p] as [string, string])], '', (v) => v && void newFromProfile(v)), h('span', { class: 'note', textContent: 'profiles/*.svg → nowa skocznia' })),
    field('profil z dysku', (() => {
      const i = h('input', { type: 'file', accept: '.svg,image/svg+xml' });
      i.addEventListener('change', async () => {
        const f = i.files?.[0];
        if (f) loadSvgText(f.name.replace(/\.svg$/i, ''), await f.text());
        i.value = "";
      });
      return i;
    })()),
    field('nowy profil', h('button', { textContent: 'z generatora profilu →', onclick: () => selectSub('gen') })),
    h('div', { class: 'note', textContent: 'Konwencja: niebieski #0000FF = najazd, czerwona pionowa kreska #FF0000 = próg, czarny #000000 = zeskok i odjazd, opcjonalnie zielony = linia śniegu. Błędy importu widać na górze widoku profilu.' }),
  );
  if (loadedInfo) b.append(h('div', { class: 'box important', textContent: loadedInfo }));
  if (m.error) b.append(h('div', { class: 'box important bad', textContent: `Błąd importu profilu: ${m.error}` }));
  const c = m.cfg;
  b.append(
    field('nazwa', (() => {
      const i = h('input', { value: c.name, style: { flex: '1' } });
      i.addEventListener('change', () => {
        c.name = i.value;
        modelChanged('data');
      });
      return i;
    })()),
    field('id', (() => {
      const i = h('input', { value: c.id, style: { flex: '1' } });
      i.addEventListener('change', () => {
        c.id = slug(i.value) || c.id;
        i.value = c.id;
        modelChanged('data');
      });
      return i;
    })(), h('span', { class: 'note', textContent: 'plik hills/pack/<id>.json' })),
    field('autor', (() => {
      const i = h('input', { value: c.author ?? '', style: { flex: '1' } });
      i.addEventListener('change', () => {
        c.author = i.value;
        modelChanged('data');
      });
      return i;
    })()),
    field('belki', numInput(c.base.gates ?? 30, (v) => { c.base.gates = Math.max(1, Math.round(v)); modelChanged('data'); }, { step: 1, min: 1, max: 60 }), h('span', { class: 'note', textContent: 'liczba belek' })),
  );
  clear(advFields);
  advFields.append(
    field('pk', numInput(c.base.pk, (v) => { c.base.pk = Math.max(0.1, v); rebuild(m); modelChanged('profile'); }, { step: 0.01 }), h('span', { class: 'note', textContent: '1 px siatki = pk/4 m' })),
    field('plsave', numInput(c.base.plsave, (v) => { c.base.plsave = v; handTuned = true; rebuild(m); modelChanged('physics'); }, { step: 0.0001, width: 80 })),
    field('vxfinal', numInput(c.base.vxfinal, (v) => { c.base.vxfinal = v; handTuned = true; rebuild(m); modelChanged('physics'); }, { step: 0.1 })),
    h('div', { class: 'note', textContent: 'plsave i vxfinal dobierają się same przy zapisie, gdy zmienił się profil albo K. Wpisane ręcznie zostają.' }),
  );
}

/** what of the hill the jump depends on, without the two values that are tuned to it */
function physicsSignature(): string {
  if (!m.built) return '';
  const { plsave: _p, vxfinal: _v, name: _n, id: _i, ...rest } = m.built.pack.imp.def as unknown as Record<string, unknown>;
  return JSON.stringify(rest);
}
/** the signature of the hill as it was opened from disk; '' = a new one */
let loadedPhysics = '';
let handTuned = false;

/** tunes plsave / vxfinal before a save when the shape of the jump changed; returns a warning when K is out of reach */
async function tuneBeforeSave(): Promise<string> {
  if (!m.built || handTuned || physicsSignature() === loadedPhysics) return '';
  const { base, tuned } = m.cfg;
  // a new hill that already carries its tuning (the profile generator)
  if (!loadedPhysics && tuned && tuned.plsave === base.plsave && tuned.vxfinal === base.vxfinal) return '';
  status('dostrajam fizykę…');
  const r = await tune(m.built.pack.imp.def, 30);
  base.plsave = r.plsave;
  base.vxfinal = r.vxfinal;
  m.cfg.tuned = { plsave: r.plsave, vxfinal: r.vxfinal, mean: Math.round(r.after.mean * 10) / 10 };
  rebuild(m);
  modelChanged('physics');
  return Math.abs(r.after.mean - base.kr) <= 2 ? '' : `idealny skok średnio ${fmt(r.after.mean)} m przy K ${fmt(base.kr)}: zmień profil albo K`;
}

/** where the jumper sits on the bar (SJ3: column 10 of the profile; here a data field, see HillDefinition.startColumn) */
function startRow(): HTMLElement {
  const h0 = m.built?.hill.profile;
  const off = m.cfg.profileOffset?.dx ?? 0;
  const wrap = h('div', { class: 'col', style: { display: 'flex', flexDirection: 'column', gap: '6px' } });
  // Modern (the game's physics): the default gate; automatic = where the "good" jumper lands at K (docs/10 §2)
  const ms = modernStartOf(m);
  if (ms) {
    const physics = (): void => {
      rebuild(m);
      modelChanged('physics');
    };
    const setCol = (col: number | null): void => {
      if (col === null) delete m.cfg.modernStartX;
      else m.cfg.modernStartX = Math.round(col);
      physics();
    };
    const setSpeed = (kmh: number | null): void => {
      if (kmh === null) delete m.cfg.modernSpeedKmh;
      else m.cfg.modernSpeedKmh = Math.round(Math.max(20, Math.min(140, kmh)) * 10) / 10;
      physics();
    };
    const k = m.cfg.base.kr;
    const strong = ms.scale < 0.8 || ms.scale > 1.25;
    // the speed: real (the player sees it; gates, spread and later the modifiers act on it) and the physics one behind it
    wrap.append(h('div', { class: 'box' }, [
      h('b', { textContent: 'Prędkość na progu (Modern)' }),
      h('div', { class: 'row' }, [
        h('button', { class: ms.speedManual ? '' : 'primary', textContent: `typowa dla K (${fmt(ms.tableKmh)} km/h)`, onclick: () => setSpeed(null) }),
        h('button', { class: ms.speedManual ? 'primary' : '', textContent: 'własna', onclick: () => setSpeed(ms.speedKmh) }),
      ]),
      field('realna (km/h)', numInput(ms.speedKmh, (v) => setSpeed(v), { step: 0.5 }), h('span', { class: 'note', textContent: `z belki ${ms.defaultGate}, ok. ±0,5 km/h na belkę` })),
      h('div', { class: 'note', textContent: `To widzi gracz. Każdy skok ma małe losowe odchylenie (ok. ±0,25 km/h), a później dojdą modyfikatory (sprzęt, umiejętności, warunki). Miejsce startu na najeździe nie zmienia prędkości.` }),
      h('div', { class: strong ? 'warn' : 'ok', textContent: `Fizyka lotu liczy ${fmt(ms.physKmh)} km/h (× ${ms.scale.toFixed(3)}), dobranej tak, żeby dobry skoczek przy tej prędkości lądował w K: ${fmt(ms.good)} m (K ${fmt(k)}).${strong ? ' Współczynnik daleko od 1: prędkość nie pasuje do tej skoczni.' : ''}` }),
    ]));
    // the start: only where the jumper sits (graphics)
    wrap.append(h('div', { class: 'box' }, [
      h('b', { textContent: 'Start skoczka (tylko grafika)' }),
      h('div', { class: 'row' }, [
        h('button', { class: ms.manual ? '' : 'primary', textContent: 'automatycznie', title: 'belka 30 tuż pod szczytem najazdu', onclick: () => setCol(null) }),
        h('button', { class: ms.manual ? 'primary' : '', textContent: 'ręcznie', onclick: () => setCol(ms.col - off) }),
      ]),
      field('belka ' + ms.defaultGate + ' x (px)', numInput(ms.col - off, (v) => setCol(v), { step: 1 }), h('span', { class: 'note', textContent: `${fmt(ms.before)} m przed progiem` })),
      h('div', { class: 'note', textContent: `Belki 1–${ms.gates} (zielony pasek na profilu): od ${fmt((h0!.takeoffEdgeX - ms.lowCol) * (h0!.pk / 4))} do ${fmt((h0!.takeoffEdgeX - ms.highCol) * (h0!.pk / 4))} m przed progiem. Przeciągnij zielony znacznik albo wpisz x z płótna SVG. Zmienia tylko to, gdzie skoczek siada i jak długo jedzie — nie prędkość na progu.` }),
    ]));
  }
  // Classic (?physics=classic): the SJ3 start column
  const auto = m.cfg.startX === undefined;
  const cur = (h0?.startColumn ?? 10) - off;
  wrap.append(
    field(ms ? 'start Classic (px)' : 'start x (px)', numInput(cur, (v) => { m.cfg.startX = Math.round(v); rebuild(m); modelChanged('physics'); }, { step: 1 }),
      h('label', {}, [h('input', { type: 'checkbox', checked: auto, onchange: (e: Event) => { if ((e.target as HTMLInputElement).checked) delete m.cfg.startX; else m.cfg.startX = cur; rebuild(m); modelChanged('physics'); } }), ' auto (początek najazdu + 10)'])),
    h('div', { class: 'note', textContent: h0 ? `${ms ? 'Tylko fizyka Classic: s' : 'S'}koczek siedzi w kolumnie ${h0.startColumn} (${fmt((h0.takeoffEdgeX - (h0.startColumn ?? 10)) * (h0.pk / 4))} m przed progiem).${ms ? '' : ' Przeciągnij zielony znacznik na profilu albo wpisz x z płótna SVG.'} Rozbieg narysowany dalej w lewo to tylko grafika.` : '' }),
  );
  return wrap;
}

function renderMarks(): void {
  const b = S.marks.body;
  clear(b);
  const c = m.cfg.base;
  const sm = Object.fromEntries(markers(m).map((x) => [x.name, x]));
  const line = (name: 'P' | 'K' | 'HS'): HTMLElement => {
    const mk = sm[name];
    return h('div', { class: 'note', textContent: mk ? `${name}: x ${fmt(mk.x)} m, y ${fmt(mk.y)} m, kąt ${fmt(mk.sample.deg)}°, MakiKulma ${mk.sample.idx}` : `${name}: poza profilem` });
  };
  b.append(
    field('K (m)', numInput(c.kr, (v) => { setMarker(m, 'K', v); modelChanged('markers'); }, { step: 0.5 }), h('span', { class: 'note', textContent: 'cięciwa od progu' })),
    line('K'),
    field('P (m)', numInput(Math.round(pMeters(m) * 10) / 10, (v) => { setMarker(m, 'P', v); modelChanged('markers'); }, { step: 0.5 }), h('label', {}, [h('input', { type: 'checkbox', checked: m.autoP, onchange: (e: Event) => { setAuto(m, 'P', (e.target as HTMLInputElement).checked); modelChanged('markers'); } }), ' = 2/3 K'])),
    line('P'),
    field('HS (m)', numInput(Math.round(hsMeters(m) * 10) / 10, (v) => { setMarker(m, 'HS', v); modelChanged('markers'); }, { step: 0.5 }), h('label', {}, [h('input', { type: 'checkbox', checked: m.autoHs, onchange: (e: Event) => { setAuto(m, 'HS', (e.target as HTMLInputElement).checked); modelChanged('markers'); } }), ' = 1,2 K'])),
    line('HS'),
    startRow(),
    h('div', { class: 'box important', textContent: 'K to odległość w metrach (cięciwa od krawędzi progu, docs/01 §1); jego położenie wynika z profilu. Przeciągnij znacznik po zeskoku albo wpisz wartość. P i HS NIE zmieniają fizyki ani punktów (w SJ3 punkty liczą się od K, a P = 2/3 K wynika ze wzoru): są tylko na grafice i w danych.' }),
  );
}

function renderSafety(): void {
  const b = S.safety.body;
  clear(b);
  const r = safetyOf(m);
  if (!r) {
    b.append(h('div', { class: 'note', textContent: 'Brak profilu.' }));
    return;
  }
  const mark = (n: string, s: typeof r.K): HTMLElement =>
    h('tr', {}, [
      h('th', { textContent: n }),
      h('td', { textContent: s ? `${fmt(s.deg)}°` : '—' }),
      h('td', { textContent: s ? `MakiKulma ${s.idx}` : '' }),
      h('td', { textContent: s ? `ryzyko ${s.risk}‰` : '', style: { color: s ? LEVEL_COLOR[s.level] : '' } }),
    ]);
  b.append(h('table', { class: 'stat' }, [mark('P', r.P), mark('K', r.K), mark('HS', r.HS)]));
  b.append(
    h('div', { class: r.dropOk ? 'ok' : 'bad', textContent: `${r.dropOk ? '✓' : '✗'} uskok pod progiem: ${r.dropPx} px siatki (potrzeba > ${SAFETY.dropPx})` }),
    h('div', { class: r.tableFlat ? 'ok' : 'warn', textContent: `${r.tableFlat ? '✓' : '⚠'} stół poziomy (${r.tablePx} px różnicy na 14 kolumnach)` }),
  );
  const all = [...(m.built?.pack.imp.warnings ?? []), ...r.warnings];
  for (const w of all) b.append(h('div', { class: 'warn', textContent: `⚠ ${w}` }));
  if (!all.length) b.append(h('div', { class: 'ok', textContent: 'Bez ostrzeżeń.' }));
  b.append(
    h('div', { class: 'row' }, [
      h('label', {}, [h('input', { type: 'checkbox', checked: profile.overlays.strip, onchange: (e: Event) => { profile.overlays.strip = (e.target as HTMLInputElement).checked; profile.draw(); } }), ' pasek ryzyka']),
      h('label', {}, [h('input', { type: 'checkbox', checked: profile.overlays.chords, onchange: (e: Event) => { profile.overlays.chords = (e.target as HTMLInputElement).checked; profile.draw(); } }), ' cięciwy']),
    ]),
    h('div', { class: 'note', textContent: `Pasek: zielony ryzyko ≤ ${SAFETY.riskOkMax}‰, żółty ≤ ${SAFETY.riskWarnMax}‰, czerwony powyżej (jumprisk z MakiKulma, docs/01 §7). Najedź kursorem na profil: kąt, MakiKulma i ryzyko w danym miejscu.` }),
  );
}

const statRows = (s: IdealStats, k: number): HTMLElement[] => [
  h('tr', {}, [h('th', { textContent: 'średnia' }), h('td', { textContent: `${fmt(s.mean)} m` }), h('td', { textContent: `(K ${fmt(k)}, ${s.mean >= k ? '+' : ''}${fmt(s.mean - k)} m)` })]),
  h('tr', {}, [h('th', { textContent: 'zakres' }), h('td', { textContent: `${fmt(s.min)}…${fmt(s.max)} m` }), h('td')]),
  h('tr', {}, [h('th', { textContent: 'powyżej HS' }), h('td', { textContent: `${fmt(s.overHs * 100, 0)}%` }), h('td')]),
  h('tr', {}, [h('th', { textContent: 'upadki' }), h('td', { textContent: `${fmt(s.falls * 100, 0)}%` }), h('td')]),
];

function renderSim(): void {
  const b = S.sim.body;
  clear(b);
  const k = m.cfg.base.kr;
  b.append(
    field('belka', numInput(gate, (v) => { gate = Math.max(1, Math.min(30, Math.round(v))); }, { step: 1, min: 1, max: 30 }), h('span', { class: 'note', textContent: `1–${m.cfg.base.gates ?? 30}` })),
    field('skoki', numInput(seeds, (v) => { seeds = Math.max(5, Math.min(200, Math.round(v))); }, { step: 5 }), h('span', { class: 'note', textContent: 'idealne skoki, seedy 1…N' })),
    field('wiatr', selectOf([['off', 'wyłączony'], ['seed', 'losowy (z seeda)'], ['range', 'zakres m/s (+ pod narty)']], windMode, (v) => { windMode = v as typeof windMode; renderSim(); })),
  );
  if (windMode === 'range') {
    b.append(field('od, do', numInput(windFrom, (v) => { windFrom = Math.max(-5, Math.min(5, v)); }, { step: 0.5 }), numInput(windTo, (v) => { windTo = Math.max(-5, Math.min(5, v)); }, { step: 0.5 }), h('span', { class: 'note', textContent: '> 0 = pod narty (pomaga)' })));
  }
  b.append(h('div', { class: 'row' }, [
    h('button', { class: 'primary', textContent: busy === 'sim' ? 'liczę…' : 'symuluj', disabled: !!busy || !m.built, onclick: () => void runSim() }),
    h('button', { textContent: busy === 'tune' ? 'dostrajam…' : 'dostrój', disabled: !!busy || !m.built, title: 'dobiera plsave / vxfinal tak, by idealny skok lądował w K ±2 m', onclick: () => void runTune() }),
  ]));
  if (simStats) b.append(h('table', { class: 'stat' }, statRows(simStats, k)), h('div', { class: 'note', textContent: simNote }));
  if (tuneResult) {
    const t = tuneResult;
    const ok = Math.abs(t.after.mean - k) <= 2;
    b.append(h('div', { class: 'box' }, [
      h('b', { textContent: 'Dostrojenie (idealny skok, 30 seedów, wiatr z seeda)' }),
      h('table', { class: 'stat' }, [
        h('tr', {}, [h('th'), h('th', { textContent: 'przed' }), h('th', { textContent: 'po' })]),
        h('tr', {}, [h('th', { textContent: 'plsave' }), h('td', { textContent: String(m.cfg.base.plsave) }), h('td', { textContent: String(t.plsave) })]),
        h('tr', {}, [h('th', { textContent: 'vxfinal' }), h('td', { textContent: String(m.cfg.base.vxfinal) }), h('td', { textContent: String(t.vxfinal) })]),
        h('tr', {}, [h('th', { textContent: 'średnia' }), h('td', { textContent: `${fmt(t.before.mean)} m` }), h('td', { textContent: `${fmt(t.after.mean)} m`, style: { color: ok ? LEVEL_COLOR.ok : LEVEL_COLOR.warn } })]),
        h('tr', {}, [h('th', { textContent: 'zakres' }), h('td', { textContent: `${fmt(t.before.min)}…${fmt(t.before.max)}` }), h('td', { textContent: `${fmt(t.after.min)}…${fmt(t.after.max)}` })]),
        h('tr', {}, [h('th', { textContent: 'upadki' }), h('td', { textContent: `${fmt(t.before.falls * 100, 0)}%` }), h('td', { textContent: `${fmt(t.after.falls * 100, 0)}%` })]),
      ]),
      h('div', { class: ok ? 'ok' : 'warn', textContent: ok ? `Średnia w K ±2 m.` : `Średnia poza K ±2 m (${fmt(t.after.mean - k)} m): zmień profil albo K.` }),
      h('div', { class: 'row' }, [
        h('button', { class: 'primary', textContent: 'akceptuj', onclick: () => { m.cfg.base.plsave = t.plsave; m.cfg.base.vxfinal = t.vxfinal; m.cfg.tuned = { plsave: t.plsave, vxfinal: t.vxfinal, mean: Math.round(t.after.mean * 10) / 10 }; tuneResult = null; rebuild(m); modelChanged('physics'); status('plsave / vxfinal zapisane w danych skoczni (jeszcze nie na dysku)', 'ok'); } }),
        h('button', { textContent: 'odrzuć', onclick: () => { tuneResult = null; renderSim(); } }),
      ]),
    ]));
  }
}

async function runSim(): Promise<void> {
  if (!m.built || busy) return;
  busy = 'sim';
  renderSim();
  const mode: IdealWindMode = windMode === 'off' ? { kind: 'off' } : windMode === 'seed' ? { kind: 'seed' } : { kind: 'range', from: windFrom, to: windTo };
  const r = await simulate(m.built.pack.imp.def, seeds, gate, mode);
  busy = '';
  jumps = r.jumps;
  simStats = r.stats;
  simNote = `belka ${gate}, ${seeds} skoków, wiatr ${windMode === 'off' ? 'wyłączony' : windMode === 'seed' ? 'losowy' : `${windFrom}…${windTo} m/s`}`;
  profile.jumps = jumps;
  renderSim();
  redrawHist();
  profile.draw();
}

async function runTune(): Promise<void> {
  if (!m.built || busy) return;
  busy = 'tune';
  renderSim();
  const r = await tune(m.built.pack.imp.def, 30);
  busy = '';
  tuneResult = { before: r.before, after: r.after, plsave: r.plsave, vxfinal: r.vxfinal };
  renderSim();
}

function redrawHist(): void {
  drawHistogram($<HTMLCanvasElement>('hist'), jumps, { p: pMeters(m), k: m.cfg.base.kr, hs: hsMeters(m) });
}

// ---- layers ----
function layerBox(l: PackLayer): HTMLElement {
  const patch = (p: Partial<PackLayer>): void => {
    Object.assign(l, p);
    modelChanged('layers');
  };
  const isTerrain = l.id === 'teren';
  const size = images.size(l.file);
  const box = h('div', { class: `box${selectedLayer === l.id ? ' sel' : ''}` });
  box.append(
    h('div', { class: 'row' }, [
      h('label', {}, [h('input', { type: 'radio', name: 'sel', checked: selectedLayer === l.id, onchange: () => { selectedLayer = l.id; preview?.refresh(); renderLayers(); } }), ` ${l.id}`]),
      h('span', { class: 'note', textContent: size ? `${size.w}×${size.h} px` : 'nie wczytany' }),
      h('label', { title: 'widoczna w podglądzie i w eksporcie całej skoczni (nie zapisuje się w paczce)' }, [h('input', { type: 'checkbox', checked: !hiddenLayers.has(l.id), onchange: (e: Event) => { if ((e.target as HTMLInputElement).checked) hiddenLayers.delete(l.id); else hiddenLayers.add(l.id); preview?.refresh(); } }), ' 👁']),
      // the list is front to back (top = closest to the camera), so ↑ draws the layer later and ↓ earlier
      h('button', { textContent: '↑', title: 'w górę listy: bliżej kamery', onclick: () => { moveLayer(m, l.id, 1); modelChanged('layers'); } }),
      h('button', { textContent: '↓', title: 'w dół listy: głębiej (rysowana wcześniej)', onclick: () => { moveLayer(m, l.id, -1); modelChanged('layers'); } }),
      h('button', { textContent: '✕', title: 'usuń warstwę', onclick: () => { removeLayer(m, l.id); if (selectedLayer === l.id) selectedLayer = null; modelChanged('layers'); } }),
    ]),
    field('id', (() => {
      const i = h('input', { value: l.id, style: { flex: '1' } });
      i.addEventListener('change', () => {
        const was = l.id;
        const now = renameLayer(m, was, i.value);
        if (selectedLayer === was) selectedLayer = now;
        modelChanged('layers');
      });
      return i;
    })(), h('span', { class: 'note', textContent: '„teren” = z profilem' })),
    field('plik', selectOf(Array.from(new Set([...files, l.file])).map((f) => [f, f] as [string, string]), l.file, (v) => patch({ file: v, k: kOfFile(v) }))),
    field('k, z', numInput(l.k, (v) => patch({ k: Math.max(1, Math.round(v)) }), { step: 1, width: 52 }), numInput(l.z, (v) => patch({ z: v }), { step: 1, width: 52 }), h('span', { class: 'note', textContent: 'skala pliku · kolejność' })),
    field('x, y', numInput(l.offsetX, (v) => patch({ offsetX: Math.round(v) }), { step: 1 }), numInput(l.offsetY, (v) => patch({ offsetY: Math.round(v) }), { step: 1 }), h('span', { class: 'note', textContent: 'px siatki' })),
    field('paralaksa', numInput(l.parallaxX, (v) => patch({ parallaxX: v }), { step: 0.05, width: 56 }), numInput(l.parallaxY, (v) => patch({ parallaxY: v }), { step: 0.05, width: 56 }), h('span', { class: 'note', textContent: 'x, y (1 = z terenem)' })),
    ...(l.parallaxX < 1 || l.parallaxY < 1 ? [field('skala (dalekie)', numInput(l.scale ?? 1, (v) => { const s = Math.max(0.4, Math.min(1, v)); patch(s < 1 ? { scale: s } : { scale: undefined }); }, { step: 0.05, min: 0.4, max: 1, width: 56 }), h('span', { class: 'note', textContent: '< 1: mniejsza, o ile obraz dalej pokrywa kadr' }))] : []),
    field('jasność', numInput(l.brightness, (v) => patch({ brightness: Math.max(0, v) }), { step: 5, width: 56 }), h('label', {}, [h('input', { type: 'checkbox', checked: l.mirror, onchange: (e: Event) => patch({ mirror: (e.target as HTMLInputElement).checked }) }), ' lustro'])),
  );
  if (isTerrain && (l.parallaxX !== 1 || l.parallaxY !== 1)) box.append(h('div', { class: 'warn', textContent: '⚠ warstwa „teren” ma mieć paralaksę 1 (musi pokrywać się z profilem)' }));
  return box;
}

function renderLayers(): void {
  const b = S.layers.body;
  clear(b);
  const pick = selectOf((files.length ? files : ['']).map((f) => [f, f] as [string, string]), files[0] ?? '', () => undefined);
  const up = h('input', { type: 'file', accept: 'image/png', multiple: true });
  up.addEventListener('change', async () => {
    for (const f of Array.from(up.files ?? [])) {
      const name = f.name.replace(/[^\w@.-]+/g, '_');
      await images.addBlob(name, f);
      if (!files.includes(name)) files = [...files, name].sort();
      addLayer(m, name);
    }
    modelChanged('layers');
    status(dev ? 'PNG dodane; zapisze się razem ze skocznią (public/assets/png)' : 'PNG dodane (poza serwerem dev nie da się go zapisać do repozytorium)');
  });
  b.append(
    h('div', { class: 'note', textContent: 'Warstwa „teren” (paralaksa 1) musi pokrywać się z profilem; tła mają paralaksę < 1. Na liście od góry: od najbliższej kamerze (najwyższe z); warstwy z z < 0 są za opadami.' }),
    h('div', { class: 'row' }, [pick, h('button', { textContent: '+ dodaj', onclick: () => { if (pick.value) { addLayer(m, pick.value); modelChanged('layers'); } } })]),
    field('własny PNG', up),
    h('div', { class: 'row' }, [h('button', { class: 'primary', textContent: 'eksportuj całą skocznię (1 PNG)', title: 'wszystkie widoczne warstwy złożone w jeden obraz (kamera w początku płótna)', disabled: !m.cfg.layers.length, onclick: () => void exportWholeHill() })]),
  );
  if (m.cfg.layers.length && !m.cfg.layers.some((l) => l.id === 'teren')) b.append(h('div', { class: 'warn', textContent: '⚠ brak warstwy „teren”: zmień nazwę id jednej z warstw na „teren” (plik z profilem)' }));
  for (const l of [...drawOrder(m.cfg.layers)].reverse()) b.append(layerBox(l));
}

/** every visible layer of the pack in one picture, at the largest k of the layers */
async function exportWholeHill(): Promise<void> {
  try {
    const shown = m.cfg.layers.filter((l) => !hiddenLayers.has(l.id));
    await Promise.all(shown.map((l) => images.load(l.file)));
    const canvas = m.built?.pack.imp.canvas ?? { w: 1024, h: 512 };
    const plan = planExport(shown, (f) => images.size(f), canvas, m.cfg.profileOffset);
    if (!plan.items.length) throw new Error('brak widocznych warstw z obrazem (dodaj własny PNG)');
    await downloadCanvas(composeLayers(plan, (f) => images.get(f)), `${m.cfg.id}-skocznia@k${plan.scale}.png`);
    status(`eksport: ${plan.width}×${plan.height} px (k = ${plan.scale}), warstw ${plan.items.length}${plan.missing.length ? `, pominięte (brak obrazu): ${plan.missing.join(', ')}` : ''}`, plan.missing.length ? 'warn' : 'ok');
  } catch (e) {
    status(`eksport nieudany: ${e instanceof Error ? e.message : String(e)}`, 'bad');
  }
}

// ---- guide lines (tab "Linie") ----
type ParamRow = [string, string, number];
const GUIDE_PARAMS: Record<GuideId, ParamRow[]> = {
  snow: [['start', 'start (px)', 1], ['max', 'max (px)', 1], ['endK', 'koniec (× K)', 0.05]],
  'base-hill': [['max', 'max (px)', 1], ['start', 'od progu (m)', 1], ['rise', 'narastanie (× K)', 0.05], ['fadeDeg', 'zanika od (°)', 0.5], ['flatDeg', 'płasko (°)', 0.5]],
  'base-ramp': [],
  bands: [['height', 'wysokość (px)', 1], ['maxDeg', 'max kąt (°)', 0.5]],
  'ramp-pylon': [],
  'hill-supports': [],
  'hill-ground': [],
};

/** a shape selector and the parameters each shape adds */
const SHAPES: Partial<Record<GuideId, { label: string; options: [string, string][]; params: Record<string, ParamRow[]> }>> = {
  'base-ramp': {
    label: 'najazd',
    options: [['solid', 'pełny (rozszerza się w dół)'], ['pylon', 'na betonowym słupie (Lahti)']],
    params: {
      solid: [['start', 'start (px)', 1], ['max', 'max (px)', 1]],
      pylon: [['deck', 'płyta (px)', 1], ['pylonAt', 'słup: miejsce (0–1)', 0.05], ['pylonW', 'szer. u góry (px)', 1], ['footW', 'szer. u dołu (px)', 1], ['head', 'nad torem (px)', 1], ['foot', 'stopa pod progiem (px)', 5], ['pierW', 'filar progu (px)', 1]],
    },
  },
  'base-hill': {
    label: 'zeskok',
    options: [['solid', 'pełna podbudowa'], ['hanging', 'częściowo wiszący (Oslo)']],
    params: {
      solid: [],
      hanging: [['hangFrom', 'wisi od (× K)', 0.05], ['hangTo', 'do (× K)', 0.05], ['deck', 'płyta (px)', 1], ['gap', 'prześwit (px)', 2], ['spacing', 'rozstaw filarów (px)', 2], ['pillarW', 'filar szer. (px)', 1]],
    },
  },
};
/** the lines that change when a shape changes: the ones already in the SVG are written again, so the art follows */
const SHAPE_LINES: Partial<Record<GuideId, GuideId[]>> = {
  'base-ramp': ['base-ramp', 'ramp-pylon'],
  'base-hill': ['base-hill', 'hill-supports', 'hill-ground'],
};

function renderSnow(): void {
  const b = $('guidesSide');
  clear(b);
  const g = guidesOf(m);
  const store = (): void => {
    m.cfg.guides = JSON.parse(JSON.stringify(g)) as typeof m.cfg.guides;
    delete m.cfg.snow;
    redrawProfiles();
    renderSnow();
    renderSave();
  };
  const inSvg = guidesIn(m.svg);
  // the picture of the hill reads a line from the SVG when it is there, while the preview shows the one from the parameters
  const stored = readSvgLines(m.svg, inSvg);
  const current = guideLines(m);
  const stale = new Set<GuideId>(inSvg.filter((id) => {
    const mine = current?.lines[id];
    const file = stored[id];
    return !!mine && !!file && !sameLine(file.pts, mine);
  }));
  b.append(
    h('div', { class: 'note', textContent: 'Cztery linie pomocnicze liczone z profilu, widoczne na żywo obok: dolna krawędź śniegu, podbudowa skoczni, podbudowa najazdu i bandy (do wariantów konstrukcji należą słup, filary i grunt). Do pliku SVG trafiają po „akceptuj zaznaczone”; grafika skoczni czyta je stamtąd, a gdy ich nie ma, liczy je sama. Każda linia ma w SVG własne id i kolor, więc w Inkscape / Affinity możesz je poprawić. Starsze linie (podział śniegu, choinki, trybuny, płotek) są usuwane z pliku przy otwarciu.' }),
  );
  const lines = guideLines(m);
  /** takes the chosen shape and brings the lines of that structure in the SVG up to date */
  const reshape = (id: GuideId): void => {
    const ids = SHAPE_LINES[id] ?? [id];
    const had = guidesIn(m.svg).some((x) => ids.includes(x));
    m.cfg.guides = JSON.parse(JSON.stringify(g)) as typeof m.cfg.guides;
    delete m.cfg.snow;
    if (had) {
      acceptGuides(m, ids);
      status('linie tej konstrukcji w SVG przeliczone (zapisz skocznię)', 'ok');
    }
    modelChanged('data');
    redrawProfiles();
    renderSnow();
  };
  const paramRow = (id: GuideId, rows: ParamRow[]): HTMLElement => {
    const row = h('div', { class: 'row' });
    for (const [key, label, step] of rows) {
      const p = g.params[id] as unknown as Record<string, number>;
      row.append(h('label', { style: { width: 'auto', color: '#8d9bb3' }, textContent: label }), numInput(p[key] as number, (v) => { p[key] = v; store(); }, { step, width: 56 }));
    }
    return row;
  };
  for (const meta of GUIDES) {
    if (VARIANT_GUIDES.includes(meta.id)) continue; // they follow the shape chosen in base-ramp / base-hill
    const box = h('div', { class: 'box' });
    box.append(
      h('div', { class: 'row' }, [
        h('label', { style: { width: 'auto', color: '#fff' } }, [h('input', { type: 'checkbox', checked: g.on[meta.id], onchange: (e: Event) => { g.on[meta.id] = (e.target as HTMLInputElement).checked; store(); } }), ` ${meta.label}`]),
        h('span', { textContent: '■', style: { color: meta.color } }),
        h('span', { class: inSvg.includes(meta.id) ? 'ok' : 'note', textContent: inSvg.includes(meta.id) ? 'jest w SVG' : 'nie ma w SVG' }),
      ]),
      h('div', { class: 'note', textContent: meta.info }),
    );
    if (stale.has(meta.id)) {
      box.append(h('div', { class: 'warn' }, [
        '⚠ W SVG jest inna wersja tej linii niż na podglądzie: grafika skoczni rysuje tę z SVG. ',
        h('button', { textContent: 'przelicz tę linię w SVG', onclick: () => { acceptGuides(m, [meta.id]); status(`linia „${meta.label}” w SVG przeliczona (zapisz skocznię)`, 'ok'); modelChanged('data'); renderSnow(); renderSave(); } }),
      ]));
    }
    if (GUIDE_PARAMS[meta.id].length) box.append(paramRow(meta.id, GUIDE_PARAMS[meta.id]));
    const shaped = SHAPES[meta.id];
    if (shaped) {
      const p = g.params[meta.id] as unknown as { shape: string };
      box.append(field(shaped.label, selectOf(shaped.options, p.shape, (v) => { p.shape = v; reshape(meta.id); })));
      const extra = shaped.params[p.shape] ?? [];
      if (extra.length) box.append(paramRow(meta.id, extra));
    }
    if (meta.id === 'bands' && g.on[meta.id] && lines && lines.bandStart === null) box.append(h('div', { class: 'warn', textContent: '⚠ odjazd nigdzie się nie wypłaszcza poniżej „max kąt”: brak linii' }));
    b.append(box);
  }
  const checked = (): GuideId[] => GUIDES.filter((x) => !VARIANT_GUIDES.includes(x.id) && g.on[x.id]).flatMap((x) => SHAPE_LINES[x.id] ?? [x.id]);
  b.append(
    h('div', { class: 'row' }, [
      h('button', { class: 'primary', textContent: 'akceptuj zaznaczone → SVG', disabled: !m.built, onclick: () => { const d = acceptGuides(m, checked()); status(d.length ? `w SVG: ${d.join(', ')} (zapisz plik)` : 'nic nie zaznaczono', d.length ? 'ok' : 'warn'); renderSnow(); renderSave(); } }),
      h('button', { textContent: 'zapisz SVG na dysk', disabled: !m.svgDirty, onclick: () => void saveSvgNow() }),
    ]),
    h('div', { class: 'row' }, [
      h('button', { textContent: 'usuń zaznaczone z SVG', onclick: () => { removeGuides(m, checked()); renderSnow(); renderSave(); } }),
      h('button', { textContent: 'domyślne parametry', onclick: () => { const d = cloneGuides(); g.params = d.params; store(); } }),
      h('label', {}, [h('input', { type: 'checkbox', checked: profile2.overlays.snow, onchange: (e: Event) => { profile2.overlays.snow = profile.overlays.snow = (e.target as HTMLInputElement).checked; redrawProfiles(); } }), ' pokaż linie']),
    ]),
  );
  if (m.svgDirty) b.append(h('div', { class: 'warn', textContent: '⚠ SVG zmieniony, jeszcze nie zapisany na dysk' }));
}

function redrawProfiles(): void {
  profile.draw();
  profile2.draw();
}

async function saveSvgNow(): Promise<void> {
  try {
    if (!dev) throw new Error('brak serwera dev');
    await saveProfileOnly(m);
    status(`zapisano profiles/${m.profileName}.svg`, 'ok');
  } catch (e) {
    download(`${m.profileName}.svg`, m.svg, 'image/svg+xml');
    status(`nie zapisano na dysk (${String(e)}); pobrano ${m.profileName}.svg`, 'warn');
  }
  renderSnow();
  renderSave();
}

// ---- performance ----
function layerSizes(): { sizes: LayerSize[]; missing: string[] } {
  const sizes: LayerSize[] = [];
  const missing: string[] = [];
  for (const l of m.cfg.layers) {
    const s = images.size(l.file);
    if (s) sizes.push({ id: l.id, w: s.w, h: s.h, k: l.k });
    else missing.push(l.id);
  }
  return { sizes, missing };
}

/** the view of the previews changed (FOV preset or window shape): every preview draws its frame again */
function viewChanged(): void {
  preview?.refresh();
  vectorTab?.refresh();
  colourTab?.refresh();
  glowTab?.refresh();
  layersTab?.refresh();
  renderPerf();
}

function renderPerf(): void {
  const b = S.perf.body;
  clear(b);
  const { sizes, missing } = layerSizes();
  const nOpts = [1, 2, 3, 4, 6, 8];
  b.append(
    field('FOV (16:10)', selectOf(FOVS.map((f) => [String(f.w), `${f.w}×${f.h}`] as [string, string]), String(previewView.base), (v) => { previewView.base = Number(v); viewChanged(); })),
    field('okno gry', selectOf([...PREVIEW_WINDOWS], previewView.window, (v) => { previewView.window = v as PreviewWindow; viewChanged(); }), h('span', { class: 'note', textContent: `podglądy i szacunek: kadr ${previewFov().w}×${previewFov().h}` })),
    field('N skoczka', selectOf(nOpts.map((v) => [String(v), `N = ${v}`] as [string, string]), String(n), (v) => { n = Number(v); renderPerf(); }), h('span', { class: 'note', textContent: 'bufor = FOV × N' })),
  );
  if (missing.length) b.append(h('div', { class: 'note', textContent: `Wczytuję obrazy: ${missing.join(', ')}…` }));
  const est = estimateStatic(sizes, previewFov(), n);
  if (sizes.length) {
    b.append(
      h('table', { class: 'stat' }, [
        h('tr', {}, [h('th', { textContent: 'pamięć warstw' }), h('td', { textContent: `${fmt(est.mb, 1)} MB`, style: { color: est.mb > PERF.memBadMB ? LEVEL_COLOR.bad : est.mb > PERF.memWarnMB ? LEVEL_COLOR.warn : LEVEL_COLOR.ok } }), h('td', { class: 'note', textContent: `(szer. × wys. × 4 B; uwaga > ${PERF.memWarnMB}, za dużo > ${PERF.memBadMB} MB)` })]),
        h('tr', {}, [h('th', { textContent: 'kafle' }), h('td', { textContent: String(est.tiles) }), h('td', { class: 'note', textContent: `po ${PERF.tilePx} px` })]),
        h('tr', {}, [h('th', { textContent: 'największy bok' }), h('td', { textContent: `${est.maxSide} px`, style: { color: est.maxSide > PERF.imageMaxPx ? LEVEL_COLOR.bad : est.maxSide > PERF.imageWarnPx ? LEVEL_COLOR.warn : LEVEL_COLOR.ok } }), h('td', { class: 'note', textContent: `(> ${PERF.imageWarnPx} uwaga, > ${PERF.imageMaxPx} błąd)` })]),
        h('tr', {}, [h('th', { textContent: 'pikseli / klatkę' }), h('td', { textContent: `${fmt(est.mpx, 1)} Mpx` }), h('td', { class: 'note', textContent: `×${fmt(est.overdraw, 1)} ekranu (${est.layers.length} warstw)` })]),
      ]),
    );
    for (const nt of est.notes) b.append(h('div', { style: { color: LEVEL_COLOR[nt.level] }, textContent: `${nt.level === 'bad' ? '✗' : '⚠'} ${nt.text}` }));
    if (!est.notes.length) b.append(h('div', { class: 'ok', textContent: '✓ szacunek w normie' }));
    for (const l of est.layers) b.append(h('div', { class: 'note', textContent: `${l.id}: ${l.w}×${l.h} px, ${fmt(l.bytes / 1048576, 1)} MB, ${l.tiles} kafli` }));
  }
  b.append(h('div', { class: 'row' }, [
    h('button', { class: 'primary', textContent: busy === 'bench' ? 'mierzę…' : `benchmark (${PERF.benchFrames} klatek)`, disabled: !!busy || !m.built, onclick: () => void runBench() }),
  ]));
  if (benchMsg) b.append(h('div', { class: 'note', textContent: benchMsg }));
  const p = m.cfg.perf;
  if (p) {
    const col = (v: Level): string => LEVEL_COLOR[v];
    b.append(h('div', { class: 'box' }, [
      h('b', { textContent: `Ostatni benchmark (${p.date.slice(0, 16).replace('T', ' ')})` }),
      h('div', { textContent: `średnia ${p.meanMs} ms · p95 ${p.p95Ms} · p99 ${p.p99Ms} · najgorsza ${p.worstMs} ms · wczytanie ${p.loadMs} ms` }),
      h('div', { textContent: `FOV ${p.fov}, N ${p.n}, ${p.layers} warstw, ${p.memMB} MB` }),
      h('div', { class: 'row' }, [
        h('span', { textContent: `60 Hz (${fmt(PERF.budget60)} ms): ${p.v60 === 'ok' ? 'ok' : p.v60 === 'warn' ? 'uwaga' : 'za wolno'}`, style: { color: col(p.v60) } }),
        h('span', { textContent: `144 Hz (${fmt(PERF.budget144)} ms): ${p.v144 === 'ok' ? 'ok' : p.v144 === 'warn' ? 'uwaga' : 'za wolno'}`, style: { color: col(p.v144) } }),
      ]),
    ]));
  }
  b.append(h('div', { class: 'note', textContent: 'Benchmark gra idealny skok tej skoczni w oknie „Skok testowy” (to samo wyjście co gra, bufor odczytywany po każdej klatce, więc czas obejmuje GPU). Wynik trafia do pola perf pliku skoczni przy zapisie.' }));
}

// ---- test jump ----
const frame = $<HTMLIFrameElement>('play');
function gameUrl(extra = ''): string {
  const heard = [['stands', soundTest.attendance], ['track', soundTest.inrun], ['precip', soundTest.precip]].map(([k, v]) => (v ? `&${k}=${v}` : '')).join('');
  return `index.html?hill=pack-${encodeURIComponent(m.cfg.id)}&draft=1&fov=${previewView.base}${previewArParam()}&pn=${n}&perf=1${lightStore.view ? `&light=${lightStore.view}` : ''}${heard}${extra}`;
}
function loadFrame(): boolean {
  if (!m.built) return false;
  if (!writeDraft(m)) {
    status('nie mogę zapisać szkicu (localStorage zablokowany): zapisz skocznię i otwórz grę', 'bad');
    return false;
  }
  frame.src = gameUrl();
  framedVersion = version;
  return true;
}
const playTop = section('Skok testowy');
const soundSec = section('Dźwięk w skoku testowym');
const contrastSec = section('Kontrast skoczka');
const coverSec = section('Zasłanianie skoczka (warstwy z przodu)');
$('playSide').append(playTop.el, soundSec.el, contrastSec.el, coverSec.el);

/** the running test jump takes the forced surroundings and the unsaved shared sounds */
function soundFrame(): void {
  (frame.contentWindow as (Window & { sjSetSound?: (t: SoundTest, f: SoundsFile) => void }) | null)?.sjSetSound?.(soundTest, soundStore.file);
}
function renderSoundTest(): void {
  const b = soundSec.body;
  clear(b);
  const row = <K extends keyof SoundTest>(label: string, key: K, list: readonly (readonly [string, string])[]): HTMLElement =>
    field(label, selectOf([['', 'jak w skoczni'], ...list.map(([v, l]) => [v, l] as [string, string])], soundTest[key] ?? '', (v) => {
      soundTest = { ...soundTest, [key]: (v || undefined) as SoundTest[K] };
      soundFrame();
      frame.focus();
    }));
  b.append(
    row('trybuny', 'attendance', ATTENDANCES),
    row('tor najazdu', 'inrun', INRUN_SURFACES),
    row('opad', 'precip', PRECIPS),
    h('div', { class: 'note', textContent: 'Tylko na próbę (nie zapisuje się). Dźwięk włącza się po pierwszym klawiszu lub kliknięciu w okno gry; M wycisza. Co gra w którym gnieździe, ustawiasz w karcie „4 · Dźwięk”.' }),
  );
}
function renderPlayBar(): void {
  const bar = playTop.body;
  clear(bar);
  bar.append(
    h('div', { class: 'row' }, [
      h('button', { class: 'primary', textContent: 'uruchom na bieżących ustawieniach', onclick: () => loadFrame() }),
      h('button', { textContent: 'otwórz grę w nowej karcie', onclick: () => { if (writeDraft(m)) window.open(gameUrl(), '_blank'); } }),
    ]),
    h('div', { class: 'note', textContent: 'Skok z klawiatury jak w grze (Enter/→ start, ↑ wybicie, ←/→ kąt, Spacja lądowanie). Licznik fps w rogu. Niezapisane zmiany są w szkicu.' }),
  );
  // jumper outfit and outline: stored for the whole site, passed to the running game without a reload
  const outfit = h('div', { style: { width: '100%', display: 'flex', flexWrap: 'wrap', alignItems: 'center' } });
  buildLookControls(outfit, loadPrefs(), (p) => {
    (frame.contentWindow as (Window & { sjSetLook?: (q: typeof p) => void }) | null)?.sjSetLook?.(p);
    contrastLive = null;
    renderContrast();
  });
  bar.append(lightRow(), outfit);
  renderSoundTest();
  renderContrast();
  renderCover();
}

/** the running test jump takes the chosen lighting (it may have been chosen in another tab) */
function lightFrame(): void {
  (frame.contentWindow as (Window & { sjSetLight?: (v: LightStyleId | null) => void }) | null)?.sjSetLight?.(lightStore.view);
}

/** the lighting of the test jump (and of the previews): changes in the running game, without a reload */
function lightRow(): HTMLElement {
  const put = (id: LightStyleId | null): void => {
    lightStore.view = id;
    lightFrame();
    contrastLive = null;
    renderPlayBar();
    frame.focus(); // the keys go back to the jump
  };
  const own = m.cfg.vector?.light?.style ?? 'day';
  return styleBar({ current: lightStore.view ?? own, set: put, own: { on: lightStore.view === null, set: () => put(null) } });
}

// ---- jumper contrast (contrast.ts in the game): the jump in the frame, live, and a test on the ideal jump ----
type ContrastResult = { frames: number; weak: number; fill: number; ring: number | null; warning: boolean | null };
type GameWin = Window & {
  sjContrast?: () => ContrastResult | null;
  sjContrastTest?: () => Promise<ContrastResult | null>;
  sjCover?: () => CoverSummary | null;
  sjTestedCover?: () => CoverSummary | null;
};
/** what the layers in front of the jumper hid in the jump in the frame, apart from the contrast */
let coverLive: CoverSummary | null = null;
function renderCover(): void {
  const b = coverSec.body;
  clear(b);
  b.append(h('div', { class: 'note', textContent: 'Osobno od kontrastu: ile skoczka chowa się pod warstwami przeciągniętymi nad „— skoczek —” (karta „9 · Inne warstwy”), w locie i przy lądowaniu (przyziemienie i 1,5 s wybiegu). Warstwy świateł tylko rozjaśniają i nie są liczone. Ten sam przycisk co przy kontraście sprawdza skok idealny.' }));
  if (!coverLive) b.append(h('div', { class: 'note', textContent: 'jeszcze nie było lotu' }));
  else b.append(h('div', { class: coverLive.warning ? 'warn' : 'ok', textContent: coverText(coverLive), style: { whiteSpace: 'pre-line' } }));
}
let contrastLive: ContrastResult | null = null;
const contrastTests: { at: string; what: string; r: ContrastResult }[] = [];
const pct = (v: number): string => `${Math.round(v * 100)}%`;
function contrastLine(r: ContrastResult): HTMLElement {
  if (r.warning === null) return h('div', { class: 'note', textContent: `za mało klatek lotu (${r.frames})` });
  return h('div', { class: r.warning ? 'warn' : 'ok', textContent: `${r.warning ? '⚠ słaba widoczność' : '✓ widoczny'} · słabe klatki ${pct(r.weak / Math.max(1, r.frames))} (${r.weak}/${r.frames}) · wyraźne piksele ${pct(r.fill)}${r.ring === null ? '' : ` · kontur ${pct(r.ring)}`}` });
}
function renderContrast(): void {
  const b = contrastSec.body;
  clear(b);
  b.append(
    h('div', { class: 'note', textContent: 'W każdej klatce lotu gra porównuje jasność skoczka (bez obwódki) z tłem pod nim: klatka jest słaba, gdy mniej niż połowa pikseli skoczka różni się o ≥ 20 (L*), a kontur nie ratuje; ostrzeżenie, gdy słabych jest ponad połowa klatek lotu.' }),
    h('div', { class: 'row' }, [
      h('button', { class: 'primary', textContent: busy === 'contrast' ? 'mierzę…' : 'test kontrastu (skok idealny)', disabled: !!busy || !m.built, onclick: () => void runContrast() }),
    ]),
    h('b', { textContent: 'Ostatni skok w oknie' }),
    contrastLive ? contrastLine(contrastLive) : h('div', { class: 'note', textContent: 'jeszcze nie było lotu (skocz albo uruchom test)' }),
  );
  if (contrastTests.length) {
    b.append(h('b', { textContent: 'Testy' }));
    for (const t of contrastTests.slice(-8).reverse()) b.append(h('div', { class: 'note', textContent: `${t.at} · ${t.what}` }), contrastLine(t.r));
  }
}
async function runContrast(): Promise<void> {
  if (!m.built || busy) return;
  busy = 'contrast';
  renderContrast();
  selectSub('jump');
  if (framedVersion !== version || !(frame.contentWindow as GameWin | null)?.sjContrastTest) loadFrame();
  try {
    for (let i = 0; i < 100 && !(frame.contentWindow as GameWin | null)?.sjContrastTest; i++) await new Promise((r) => setTimeout(r, 100));
    const fn = (frame.contentWindow as GameWin | null)?.sjContrastTest;
    if (!fn) throw new Error('gra się nie wczytała');
    const r = await fn();
    coverLive = (frame.contentWindow as GameWin | null)?.sjTestedCover?.() ?? null;
    renderCover();
    if (r) {
      const look = loadPrefs();
      contrastTests.push({ at: new Date().toLocaleTimeString(), what: `${m.cfg.name} · ${LIGHT_STYLES.find((s) => s.id === (lightStore.view ?? m.cfg.vector?.light?.style ?? 'day'))!.label} · strój ${kitOfLook(look.look) ?? 'własny'}${look.outline ? ` · kontur ${look.outline}` : ''}`, r });
      contrastLive = r;
    }
    status(r ? (r.warning ? 'test kontrastu: skoczek słabo widoczny' : 'test kontrastu: skoczek widoczny') : 'test kontrastu: brak wyniku', r?.warning ? 'warn' : 'ok');
  } catch (e) {
    status(`test kontrastu nieudany: ${String(e)}`, 'bad');
  }
  busy = '';
  renderContrast();
}
// the jump flown by hand in the frame: polled while the tab is open
window.setInterval(() => {
  if (tabName !== 'play' || shownSub.play !== 'jump' || busy) return;
  const cover = (frame.contentWindow as GameWin | null)?.sjCover?.() ?? null;
  if (cover && cover.flight.frames > 0 && JSON.stringify(cover) !== JSON.stringify(coverLive)) {
    coverLive = cover;
    renderCover();
  }
  const r = (frame.contentWindow as GameWin | null)?.sjContrast?.() ?? null;
  if (r && r.frames > 0 && JSON.stringify(r) !== JSON.stringify(contrastLive)) {
    contrastLive = r;
    renderContrast();
  }
}, 700);

async function runBench(): Promise<void> {
  if (!m.built || busy) return;
  busy = 'bench';
  benchMsg = 'ładuję grę…';
  renderPerf();
  selectSub('jump');
  loadFrame();
  const win = frame.contentWindow as (Window & { sjBench?: (n?: number) => Promise<unknown> }) | null;
  try {
    for (let i = 0; i < 100 && !(frame.contentWindow as { sjBench?: unknown } | null)?.sjBench; i++) await new Promise((r) => setTimeout(r, 100));
    const fn = (frame.contentWindow as typeof win)?.sjBench;
    if (!fn) throw new Error('gra się nie wczytała (sprawdź błędy w karcie „Skok testowy”)');
    benchMsg = 'mierzę…';
    renderPerf();
    const r = (await fn()) as { stats: { frames: number; mean: number; p95: number; p99: number; worst: number }; loadMs: number; fov: number; n: number; layers: number; memMB: number };
    m.cfg.perf = makePerfRecord(new Date().toISOString(), r.loadMs, r.stats, { fov: r.fov, n: r.n, layers: r.layers, memMB: r.memMB });
    benchMsg = 'Gotowe: wynik zapisze się w pliku skoczni (pole perf) przy „zapisz skocznię”.';
  } catch (e) {
    benchMsg = `Błąd benchmarku: ${String(e)}`;
  }
  busy = '';
  selectTab('perf');
  renderPerf();
  renderSave();
}

// ---- save ----
let saveMsg: string[] = [];
function renderSave(): void {
  const b = S.save.body;
  clear(b);
  b.append(
    h('div', { class: 'row' }, [
      h('button', { class: 'primary', textContent: 'zapisz skocznię', disabled: !m.built || !dev, title: 'public/hills/pack/<id>.json + index.json (+ profil SVG, PNG)', onclick: () => void doSave() }),
      h('button', { textContent: 'pobierz JSON', onclick: () => download(`${m.cfg.id}.json`, configJson(m)) }),
      h('button', { textContent: 'pobierz SVG', onclick: () => download(`${m.profileName}.svg`, m.svg, 'image/svg+xml') }),
    ]),
    h('div', { class: 'note', textContent: dev ? `Zapis: public/hills/pack/${m.cfg.id}.json, wpis w pack/index.json${m.svgDirty ? `, profiles/${m.profileName}.svg (zmieniony)` : ''}. Skocznia jest od razu w grze (?hill=pack-${m.cfg.id}).` : 'Brak serwera dev (npm run dev): zapis na dysk niedostępny, pobierz pliki i wstaw je do repozytorium.' }),
  );
  const saved = hillList.includes(m.cfg.id);
  b.append(h('div', { class: 'row' }, [
    h('button', { textContent: 'usuń skocznię z dysku', disabled: !dev || !saved, title: saved ? 'kasuje plik skoczni i wpis w liście (po potwierdzeniu)' : 'ta skocznia nie jest zapisana', onclick: () => void doDelete() }),
    h('label', {}, [h('input', { type: 'checkbox', checked: alsoProfile, onchange: (ev: Event) => { alsoProfile = (ev.target as HTMLInputElement).checked; } }), ' razem z profilem SVG']),
  ]));
  if (m.svgDirty) b.append(h('div', { class: 'warn', textContent: `⚠ profil SVG zmieniony (${m.snowAccepted ? 'linia śniegu' : 'nowy plik'}): zapisze się razem ze skocznią` }));
  for (const w of saveMsg) b.append(h('div', { class: 'ok', textContent: `✓ ${w}` }));
}

let alsoProfile = false;
async function doDelete(): Promise<void> {
  const id = m.cfg.id;
  if (!hillList.includes(id)) return;
  if (!window.confirm(`Usunąć skocznię „${m.cfg.name}” (${id}) z dysku?

Usuwa public/hills/pack/${id}.json i wpis w pack/index.json${alsoProfile ? `, a gdy nikt inny z niego nie korzysta, także profil ${m.cfg.profile}` : ''}. Obrazy PNG zostają. Tego nie da się cofnąć (poza gitem).`)) return;
  try {
    const r = await deleteHill(id, alsoProfile);
    hillList = await listHills();
    status(`usunięto ${id}${r.profile ? ` i ${r.profile}` : ''}`, 'ok');
    const next = hillList[0];
    if (next) await openHill(next);
    else renderAll();
  } catch (err) {
    status(`nie usunięto: ${String(err)}`, 'bad');
  }
}

async function doSave(): Promise<void> {
  if (!m.built) return;
  try {
    const warn = await tuneBeforeSave();
    const r = await saveModel(m, images.custom);
    saveMsg = r.written;
    hillList = await listHills();
    loadedPhysics = physicsSignature();
    status(warn ? `zapisano ${m.cfg.id}; ${warn}` : `zapisano ${m.cfg.id}`, warn ? 'warn' : 'ok');
  } catch (e) {
    saveMsg = [];
    status(`błąd zapisu: ${String(e)}`, 'bad');
  }
  renderHill();
  renderSave();
}

// ---- loading ----
let hillList: string[] = [];
let loadedInfo = '';
let profileList: string[] = [];

function reset(): void {
  jumps = [];
  simStats = null;
  tuneResult = null;
  profile.jumps = [];
  profile2.jumps = [];
  loadedInfo = '';
  selectedLayer = null;
  hiddenLayers.clear();
  saveMsg = [];
  benchMsg = '';
  loadedPhysics = '';
  handTuned = false;
}

function adopt(next: Model): void {
  m = next;
  // C: guide lines of older files sat inside the transformed profile group (and xmlns:inkscape was missing): move them out
  const lifted = liftGuides(m.svg);
  const liftedGuides = lifted !== m.svg;
  if (liftedGuides) {
    m.svg = lifted;
    m.svgDirty = true;
  }
  reset();
  version++;
  for (const l of m.cfg.layers) void images.load(l.file);
  renderAll();
  profile.fit();
  profile2.fit();
  lightStore.view = null; // another hill: its own style again
  status(m.error ? `Błąd importu: ${m.error}` : `Wczytano „${m.cfg.name}”${liftedGuides ? ' · linie pomocnicze w SVG uporządkowane: stare (podział śniegu, choinki, trybuny, płotek) usunięte, reszta poza grupą profilu — zapisz SVG' : ''}`, m.error ? 'bad' : liftedGuides ? 'warn' : '');
  vectorTab?.reset();
  colourTab?.reset();
  glowTab?.reset();
  layersTab?.reset();
  arenaTab?.reset();
  soundTab?.reset();
  slopesTab.reset();
  mountainsTab.reset();
  hillsTab.reset();
  skyTab.reset();
  sceneStyle.refresh();
}

async function openHill(id: string): Promise<void> {
  try {
    const { cfg, svg, profileName } = await fetchHill(id);
    adopt(modelFrom(cfg, svg, profileName));
    loadedPhysics = physicsSignature();
  } catch (e) {
    status(`nie można otworzyć ${id}: ${String(e)}`, 'bad');
  }
}

/** a profile SVG from disk becomes a NEW hill (id from the file name) that keeps the data and layers of the hill that is open now */
function loadSvgText(name: string, svg: string): void {
  const profileName = slug(name) || 'nowa';
  const cfg = m.built ? (JSON.parse(JSON.stringify(m.cfg)) as typeof m.cfg) : emptyConfig(profileName, name, profileName);
  cfg.id = profileName;
  cfg.name = name;
  cfg.profile = `profiles/${profileName}.svg`;
  delete cfg.perf;
  delete cfg.tuned;
  const next = modelFrom(cfg, svg, profileName);
  next.svgDirty = true; // not in profiles/ yet
  adopt(next);
  const imp = next.built?.pack.imp;
  loadedInfo = imp ? `Wczytano ${name}.svg z dysku: płótno ${imp.canvas.w}×${imp.canvas.h} px, ${imp.profilePx.length} punktów profilu, próg w kolumnie ${imp.def.takeoffEdgeX}. Dane (K, pk, plsave, vxfinal) i warstwy wzięte z poprzedniej skoczni — dopasuj je.` : '';
  renderHill();
  status(next.error ? `Błąd importu ${name}.svg: ${next.error}` : `Wczytano ${name}.svg z dysku jako nową skocznię „${profileName}”`, next.error ? 'bad' : 'ok');
}

async function newFromProfile(name: string): Promise<void> {
  try {
    const svg = await fetchProfile(name);
    const cfg = emptyConfig(slug(name), name, name);
    const next = modelFrom(cfg, svg, name);
    adopt(next);
  } catch (e) {
    status(`nie można wczytać profilu ${name}: ${String(e)}`, 'bad');
  }
}

// ---- change handling ----
type Change = 'markers' | 'layers' | 'data' | 'profile' | 'physics';
let draftTimer = 0;
function modelChanged(what: Change): void {
  version++;
  redrawProfiles();
  redrawHist();
  preview?.refresh();
  if (what === 'markers' || what === 'profile' || what === 'physics') {
    jumps = what === 'markers' ? jumps : [];
    profile.jumps = jumps;
    if (what !== 'markers') {
      simStats = null;
      tuneResult = null;
    }
    renderMarks();
    renderSafety();
    renderSim();
    renderSnow();
    if (what === 'profile') profile.fit();
  }
  if (what === 'layers') {
    for (const l of m.cfg.layers) void images.load(l.file);
    renderLayers();
    renderPerf();
  }
  if (what === 'data') renderHill();
  renderSave();
  vectorTab?.refresh();
  window.clearTimeout(draftTimer);
  draftTimer = window.setTimeout(() => writeDraft(m), 400);
}

function renderAll(): void {
  renderHill();
  renderMarks();
  renderSafety();
  renderSim();
  renderLayers();
  renderSnow();
  renderPerf();
  renderSave();
  renderPlayBar();
  redrawHist();
  redrawProfiles();
  preview?.refresh();
}

// ---- tabs ----
/** the views that share a tab: 1 = the hill | the profile generator, 12 = the whole picture | the test jump */
type Sub = 'hill' | 'gen' | 'whole' | 'jump';
const SUBS: Record<string, [Sub, Sub]> = { data: ['hill', 'gen'], play: ['whole', 'jump'] };
const shownSub: Record<string, Sub> = { data: 'hill', play: 'whole' };
let tabName = 'data';

/** switches the view inside its tab (and opens that tab) */
function selectSub(sub: Sub): void {
  const tab = SUBS.data!.includes(sub) ? 'data' : 'play';
  shownSub[tab] = sub;
  selectTab(tab);
}

function selectTab(name: string): void {
  tabName = name;
  for (const [tab, subs] of Object.entries(SUBS)) {
    for (const s of subs) {
      $(`sub-${s}`).classList.toggle('on', shownSub[tab] === s);
      document.querySelector(`#tabs ~ section [data-sub="${s}"]`)?.classList.toggle('on', shownSub[tab] === s);
    }
  }
  const view = SUBS[name] ? shownSub[name]! : null;
  document.querySelectorAll<HTMLElement>('#tabs button').forEach((b) => b.classList.toggle('on', b.dataset.tab === name));
  document.querySelectorAll<HTMLElement>('.tab').forEach((t) => t.classList.toggle('on', t.id === `tab-${name}`));
  preview?.show(view === 'whole');
  colourTab?.show(name === 'colours');
  glowTab?.show(name === 'glows');
  layersTab?.show(name === 'layers');
  arenaTab?.show(name === 'arena');
  soundTab?.show(name === 'sound');
  slopesTab.show(name === 'slopes');
  mountainsTab.show(name === 'mountains');
  hillsTab.show(name === 'hills');
  skyTab.show(name === 'sky');
  if (view === 'jump') {
    renderPlayBar();
    lightFrame();
    soundFrame();
  }
  if (view === 'hill') requestAnimationFrame(() => profile.fit());
  if (name === 'guides') requestAnimationFrame(() => profile2.fit());
  if (view === 'gen') fisTab.shown();
  if (view === 'jump' && framedVersion !== version) loadFrame();
  vectorTab?.show(name === 'vector');
}
document.querySelectorAll<HTMLElement>('#tabs button').forEach((b) => b.addEventListener('click', () => selectTab(b.dataset.tab as string)));
document.querySelectorAll<HTMLElement>('[data-sub]').forEach((b) => b.addEventListener('click', () => selectSub(b.dataset.sub as Sub)));
// the style of this hill in the style editor, in its own tab of the browser so nothing here is lost
window.name = 'sjw-hill';
$<HTMLAnchorElement>('toStyle').addEventListener('click', (e) => {
  const q = new URLSearchParams({ hill: m.cfg.id, ...(m.cfg.vector?.style ? { style: m.cfg.vector.style } : {}) });
  (e.currentTarget as HTMLAnchorElement).href = `style-editor.html?${q.toString()}`;
});

// ---- Modern step A: the FIS profile generator tab ----
const fisTab = new FisTab($('fisSide'), $<HTMLCanvasElement>('prof3'), $('readout3'), {
  current: () => m,
  adopt: (next) => {
    adopt(next);
    selectSub('hill');
    loadedInfo = 'Profil z generatora: SVG i przepis jeszcze nie zapisane na dysk (sekcja „Zapis”); plsave / vxfinal już dostrojone (idealny skok w K).';
    renderHill();
  },
  status: (t, level) => status(t, level ?? ''),
  savedIds: () => hillList,
});

// ---- start ----
async function start(): Promise<void> {
  await userStore();
  $('toStyle').before(...bundleButtons({
    kind: 'hill',
    id: () => m.cfg.id,
    status: (t, isBad) => status(t, isBad ? 'bad' : ''),
    imported: (id) => { window.location.search = `?hill=${encodeURIComponent(id)}`; },
  }));
  [dev, files, hillList, profileList] = await Promise.all([canSave(), listPngs(), listHills(), listProfiles()]);
  await Promise.all([lightStore.load(), soundStore.load()]);
  renderAll();
  const q = new URLSearchParams(window.location.search).get('hill');
  const first = q && hillList.includes(q) ? q : hillList[0];
  if (first) await openHill(first);
  // tools/build-hills.mjs (headless): ?hill=<id>&buildStyle=1 builds the scene of the hill from its style and saves it (dev server only)
  if (dev && q === first && new URLSearchParams(window.location.search).get('buildStyle') === '1') {
    const w = window as { __sceneBuild?: { done: boolean; ok: boolean; text: string } };
    w.__sceneBuild = { done: false, ok: false, text: '' };
    // &style=<id>: the hill takes that style first (the tab "Skocznie" of the style editor)
    const style = new URLSearchParams(window.location.search).get('style');
    if (style) await sceneStyle.use(style);
    const r = await sceneStyle.buildAll();
    w.__sceneBuild = { done: true, ...r };
  }
  if (!dev) status('Tryb podglądu: bez serwera dev zapis na dysk jest wyłączony (pobierz pliki).', 'warn');
}
void start();
void startAliveClient();

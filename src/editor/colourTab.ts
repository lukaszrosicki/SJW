// The editor tab "Kolory": the lighting styles. Left: the style, its rule and the palette (every colour of the generator or of
// the hill's SVG files, in the four styles, each of them editable); right: the picture in the chosen style.
import { previewBase, previewFov } from './previewView';
import { cameraAt, composeFrame } from '../vector/compose';
import { hillLines, type SceneFrame } from '../vector/frame';
import { frameFrom } from '../vector/hillScene';
import { sceneColours, sceneFiles, svgColours, type ColourCount } from '../vector/light/apply';
import { summerScene } from '../vector/light/season';
import { styleBar } from './styleBar';
import { colourRows, differs, paletteSheet, removeEntry, setEntry, type ColourRow } from '../vector/light/rows';
import {
  DEFAULT_RULES, LIGHT_STYLES, normalizeHillLight, ruleOf, seasonOf, styleLabel, stylesOfSeason, weatherOf,
  type ColourScope, type ColourTable, type HillLight, type Lighting, type LightRule, type LightStyleId, type RuleStyleId, type ValueSource,
} from '../vector/light/styles';
import { manualFile, normalizeVector, vectorSeed, type VectorRecipe } from '../vector/recipe';
import { layerList, pickVariant } from '../vector/layerModel';
import { buildScene } from '../vector/scene';
import type { VecLayerId, VecScene } from '../vector/types';
import { clear, field, h, selectOf } from './dom';
import type { Images } from './images';
import type { LightStore } from './lightStore';
import type { Model } from './state';
import type { SvgStore } from './svgStore';

export interface ColourOpts {
  model: () => Model;
  images: Images;
  svg: SvgStore;
  light: LightStore;
  dev: () => boolean;
  status: (text: string, level?: 'ok' | 'warn' | 'bad') => void;
  /** the hill's recipe changed here */
  changed: () => void;
  /** the shared palette changed: the test jump has to be loaded again */
  paletteChanged: () => void;
  saveHill: () => Promise<void>;
  download: (name: string, text: string, type?: string) => void;
}

const MAX_N = 8;
const HIGHLIGHT = '#FF00FF';
const SOURCE_TEXT: Record<ValueSource, string> = {
  drawing: 'jak w rysunku', rule: 'wyliczony z reguły stylu', glow: 'świeci: jak w dzień', default: 'wartość domyślna generatora', user: 'ustawiony ręcznie',
};

export class ColourTab {
  visible = false;
  private scope: ColourScope = 'gen';
  private layer: VecLayerId | null = null;
  private along = 0.35;
  private whole = false;
  /** the row shown in magenta in the picture */
  private shown: ColourRow | null = null;
  private cache: { key: string; scene: VecScene; frame: SceneFrame; recipe: VectorRecipe } | null = null;
  private readonly texts = new Map<string, string | null>();
  /** files of the recipe that could not be read */
  private missing: string[] = [];
  private timer = 0;
  private readonly canvas = h('canvas', { style: { display: 'block', margin: '0 auto' } });
  private readonly wrap = h('div', { style: { flex: '1', minHeight: '0', overflow: 'auto', background: '#151a24', padding: '8px' } }, [this.canvas]);
  private readonly info = h('div', { class: 'note', style: { padding: '4px 10px' } });

  constructor(
    private readonly side: HTMLElement,
    view: HTMLElement,
    private readonly o: ColourOpts,
  ) {
    const slider = h('input', { type: 'range', min: '0', max: '1', step: '0.002', value: String(this.along), style: { flex: '1' } });
    slider.addEventListener('input', () => {
      this.along = Number(slider.value);
      this.draw();
    });
    view.append(
      h('div', { class: 'row', style: { padding: '4px 10px', gap: '16px' } }, [
        h('label', { style: { display: 'flex', gap: '6px', alignItems: 'center', flex: '1', width: 'auto' } }, ['kamera', slider]),
        h('label', { style: { width: 'auto' } }, [h('input', { type: 'checkbox', onchange: (e: Event) => { this.whole = (e.target as HTMLInputElement).checked; this.draw(); } }), ' cała skocznia']),
      ]),
      this.wrap,
      this.info,
    );
    window.addEventListener('resize', () => this.draw());
  }

  show(on: boolean): void {
    this.visible = on;
    if (on) {
      this.cache = null;
      this.texts.clear();
      this.missing = [];
      this.render();
      this.draw();
    }
  }

  /** another hill was opened */
  reset(): void {
    this.shown = null;
    this.layer = null;
    this.cache = null;
    this.texts.clear();
    this.missing = [];
    if (this.visible) {
      this.render();
      this.draw();
    }
  }

  /** a picture arrived */
  refresh(): void {
    this.draw();
  }

  // ---- data ----
  private scene(): NonNullable<ColourTab['cache']> | null {
    const m = this.o.model();
    const imp = m.built?.pack.imp;
    if (!imp || !m.cfg.vector) return null;
    const recipe = normalizeVector(m.cfg.vector, vectorSeed(m.cfg.id));
    const frame = frameFrom(imp, m.svg, m.cfg, previewFov(), previewBase());
    if (!frame) return null;
    const drawing = { ...recipe, light: undefined };
    const key = JSON.stringify([m.cfg.id, drawing, frame.input.w, frame.input.h, m.svg.length]);
    if (this.cache?.key !== key) this.cache = { key, frame, recipe, scene: buildScene(recipe, frame) };
    this.cache.recipe = recipe;
    return this.cache;
  }

  /** the style being looked at */
  private style(recipe: VectorRecipe): LightStyleId {
    return this.o.light.view ?? recipe.light?.style ?? 'day';
  }

  private lighting(style: LightStyleId): Lighting {
    return this.o.light.lighting(this.cache!.recipe, style);
  }

  /** the colours of the scope, per layer; the files are read once (null = could not be read) */
  private counts(): Map<VecLayerId, ColourCount> {
    const c = this.cache!;
    // summer is looked at: its drawing, and its own files where there are any
    const summer = seasonOf(this.style(c.recipe)) === 'summer';
    if (this.scope === 'gen') return sceneColours(summer ? summerScene(c.scene) : c.scene);
    const out = new Map<VecLayerId, ColourCount>();
    for (const l of c.scene.layers) {
      // the picture the layer shows in the style that is looked at
      const variant = pickVariant(c.recipe, l.id, this.style(c.recipe));
      const file = variant ? variant.file : manualFile(c.recipe, l.id);
      if (!file) continue;
      const text = this.texts.get(file);
      if (text) out.set(l.id, svgColours(text));
      else if (text === undefined) {
        this.texts.set(file, null);
        void this.o.svg.text(file).then((t) => {
          if (t === undefined) {
            if (!this.missing.includes(file)) this.missing.push(file);
          } else this.texts.set(file, t);
          if (this.visible) this.render();
        });
      }
    }
    return out;
  }

  private rows(counts = this.counts()): ColourRow[] {
    // summer changes the same white differently from layer to layer: one row per layer then
    return colourRows(counts, this.scope === 'gen' && seasonOf(this.style(this.cache!.recipe)) === 'winter', this.layer);
  }

  // ---- changes ----
  private table(): ColourTable {
    if (this.scope === 'gen') return this.o.light.file.colours;
    const light = this.hillLight();
    return (light.colours ??= {});
  }

  private hillLight(): HillLight {
    const v = this.o.model().cfg.vector!;
    return (v.light ??= {});
  }

  /** after a change of colours: `where` says which file it belongs to */
  private commit(where: 'shared' | 'hill', rerender: boolean): void {
    if (where === 'shared') {
      this.o.light.touched();
      this.o.paletteChanged();
    } else {
      const v = this.o.model().cfg.vector!;
      const clean = normalizeHillLight(v.light);
      if (rerender) {
        if (clean) v.light = clean;
        else delete v.light;
      }
      this.o.changed();
    }
    if (rerender) this.render();
    this.soon();
  }

  private soon(): void {
    window.clearTimeout(this.timer);
    this.timer = window.setTimeout(() => this.draw(), 60);
  }

  // ---- the picture ----
  private draw(): void {
    if (!this.visible) return;
    const cc = this.scene();
    const c = this.canvas;
    if (!cc) {
      c.width = c.height = 1;
      this.info.textContent = 'Potrzebna skocznia z przepisem wektorowym (karta „3 · Wektor skoczni” → „zapisz przepis do skoczni”).';
      return;
    }
    const { frame, scene, recipe } = cc;
    const style = this.style(recipe);
    let light = this.lighting(style);
    const hl = this.shown;
    if (hl) {
      const base = light;
      const scope = this.scope;
      light = {
        ...base,
        key: `${base.key}|hl ${scope} ${hl.key} ${hl.hex}`,
        identity: () => false,
        resolve: (layer, hex, s) => (s === scope && hex === hl.hex && (hl.key === '*' || hl.key === layer) ? { hex: HIGHLIGHT, from: 'user' } : base.resolve(layer, hex, s)),
      };
    }
    const m = this.o.model();
    const dpr = window.devicePixelRatio || 1;
    const room = { w: (this.wrap.clientWidth - 16) * dpr, h: (this.wrap.clientHeight - 16) * dpr };
    const view = this.whole ? { w: frame.input.w, h: frame.input.h } : { w: frame.fovW, h: frame.fovH };
    const n = this.whole ? Math.max(0.2, Math.min(MAX_N, room.w / view.w, room.h / view.h)) : Math.max(1, Math.min(MAX_N, Math.floor(Math.min(room.w / view.w, room.h / view.h))));
    const lines = hillLines(frame.input);
    const x = lines.start + this.along * (lines.end - lines.start);
    const { gx, gy } = this.whole ? { gx: 0, gy: 0 } : cameraAt(x, lines.profile(x), frame.input, view);
    c.width = Math.max(1, Math.round(view.w * n));
    c.height = Math.max(1, Math.round(view.h * n));
    c.style.width = `${c.width / dpr}px`;
    c.style.height = `${c.height / dpr}px`;
    const styled = this.o.light.scene(scene, recipe, light, this.o.model().cfg.attendance);
    composeFrame(c.getContext('2d')!, styled, {
      n, gx, gy,
      pngLayers: m.cfg.layers,
      grid: frame.input,
      png: (f) => this.o.images.get(f) ?? undefined,
      pics: this.o.svg.lit(recipe, light, sceneFiles(styled)),
      offset: m.cfg.profileOffset,
    });
    this.info.textContent = `styl: ${styleLabel(style)}${hl ? ` · na różowo ${hl.hex}` : ''}${m.cfg.layers.length ? ' · własne warstwy PNG nie zmieniają kolorów' : ''}`;
  }

  // ---- the panel ----
  render(): void {
    if (!this.visible) return;
    const b = this.side;
    const scroll = b.scrollTop;
    clear(b);
    const cc = this.scene();
    if (!cc) {
      b.append(h('div', { class: 'box important', textContent: 'Style działają na grafice wektorowej: wczytaj skocznię z przepisem (karta „3 · Wektor skoczni”).' }));
      return;
    }
    const style = this.style(cc.recipe);
    b.append(this.styleBox(cc.recipe, style));
    const weather = weatherOf(style);
    if (weather !== 'day') b.append(this.ruleBox(weather));
    b.append(this.saveBox(), this.paletteBox(style));
    b.scrollTop = scroll;
  }

  private styleBox(recipe: VectorRecipe, style: LightStyleId): HTMLElement {
    return h('div', { class: 'box' }, [
      styleBar({ current: style, label: 'podgląd', set: (id) => { this.o.light.view = id; this.shown = null; this.render(); this.draw(); } }),
      field('styl skoczni', selectOf(LIGHT_STYLES.map((s) => [s.id, s.label] as [string, string]), recipe.light?.style ?? 'day', (v) => {
        this.hillLight().style = v as LightStyleId;
        this.o.light.view = v as LightStyleId;
        this.commit('hill', true);
      }), h('span', { class: 'note', textContent: 'z nim skocznia startuje w grze (?light= i F1 go zmieniają)' })),
    ]);
  }

  private ruleBox(style: RuleStyleId): HTMLElement {
    const file = this.o.light.file;
    const rule = ruleOf(file, style);
    const put = <K extends keyof LightRule>(k: K, v: LightRule[K], done: boolean): void => {
      file.rules[style] = { ...file.rules[style], [k]: v };
      this.commit('shared', done);
    };
    const colour = (k: 'light' | 'shadow' | 'air', label: string, note: string): HTMLElement => {
      const i = h('input', { type: 'color', value: rule[k].toLowerCase(), style: { width: '44px', padding: '0' } });
      i.addEventListener('input', () => put(k, i.value.toUpperCase(), false));
      i.addEventListener('change', () => put(k, i.value.toUpperCase(), true));
      return field(label, i, h('span', { class: 'note', textContent: note }));
    };
    const amount = (k: 'airAmount' | 'saturation' | 'mist', label: string, max: number): HTMLElement => {
      const out = h('span', { class: 'note', textContent: `${Math.round(rule[k] * 100)}%`, style: { width: '38px' } });
      const i = h('input', { type: 'range', min: '0', max: String(max), step: '1', value: String(Math.round(rule[k] * 100)) });
      i.addEventListener('input', () => {
        out.textContent = `${i.value}%`;
        put(k, Number(i.value) / 100, false);
      });
      i.addEventListener('change', () => put(k, Number(i.value) / 100, true));
      return field(label, i, out);
    };
    const changed = !!file.rules[style];
    return h('div', { class: 'box' }, [
      h('b', { textContent: `Reguła: „${styleLabel(style)}” (wspólna dla skoczni, zimą i latem)` }),
      colour('light', 'światło', 'barwi jasne części'),
      colour('shadow', 'cień', 'barwi ciemne części'),
      colour('air', 'powietrze', 'kolor, w który wtapiają się dalekie plany'),
      amount('airAmount', 'ile powietrza', 100),
      amount('saturation', 'nasycenie', 150),
      amount('mist', 'gęstość pasm mgły', 400),
      h('div', { class: 'row' }, [h('button', { textContent: 'przywróć domyślną regułę', disabled: !changed, title: JSON.stringify(DEFAULT_RULES[style]), onclick: () => { delete file.rules[style]; this.commit('shared', true); } })]),
    ]);
  }

  private saveBox(): HTMLElement {
    const dev = this.o.dev();
    const m = this.o.model();
    return h('div', { class: 'box important' }, [
      h('div', { class: 'row' }, [
        h('button', { class: this.o.light.dirty ? 'primary' : '', textContent: `zapisz paletę wspólną${this.o.light.dirty ? ' *' : ''}`, disabled: !dev, onclick: () => void this.saveShared() }),
        h('button', { textContent: 'zapisz skocznię', disabled: !dev || !m.built, onclick: () => void this.o.saveHill().then(() => this.o.status(`zapisano ${m.cfg.id}`, 'ok')) }),
        h('button', { textContent: 'arkusz palety SVG', title: 'próbki z listy niżej, w czterech stylach', onclick: () => this.sheet() }),
      ]),
      h('div', { class: 'note', textContent: `Paleta wspólna (${this.o.light.path}): reguły stylów i kolory generatora. Skocznia: jej styl i kolory jej plików SVG.` }),
    ]);
  }

  private async saveShared(): Promise<void> {
    try {
      await this.o.light.save();
      this.o.status(`zapisano ${this.o.light.path}`, 'ok');
    } catch (e) {
      this.o.status(`nie zapisano palety: ${String(e)}`, 'bad');
    }
    this.render();
  }

  private sheet(): void {
    const m = this.o.model();
    const name = this.scope === 'gen' ? 'generator' : m.cfg.id;
    const season = seasonOf(this.style(this.cache!.recipe));
    const svg = paletteSheet(this.rows(), (s) => this.lighting(s), this.scope, `Paleta: ${name}${this.layer ? ` · ${this.layer}` : ''}${season === 'summer' ? ' · lato' : ''}`, season);
    this.o.download(`paleta-${name}${this.layer ? `-${this.layer}` : ''}${season === 'summer' ? '-lato' : ''}.svg`, svg, 'image/svg+xml');
  }

  private paletteBox(style: LightStyleId): HTMLElement {
    const counts = this.counts();
    if (this.layer && !counts.has(this.layer)) this.layer = null;
    const rows = this.rows(counts);
    const names = new Map(layerList(this.cache!.recipe).map((l) => [l.id, l.label]));
    const label = (id: VecLayerId): string => names.get(id) ?? id;
    const box = h('div', { class: 'box' }, [
      h('b', { textContent: 'Paleta' }),
      field('kolory z', selectOf([['gen', 'generatora (wspólne dla skoczni)'], ['file', 'plików SVG tej skoczni']], this.scope, (v) => { this.scope = v as ColourScope; this.layer = null; this.shown = null; this.render(); this.draw(); })),
      field('warstwa', selectOf([['', 'wszystkie'], ...[...counts.keys()].map((id) => [id, label(id)] as [string, string])], this.layer ?? '', (v) => { this.layer = (v || null) as VecLayerId | null; this.shown = null; this.render(); this.draw(); })),
      h('div', { class: 'note', textContent: 'Kliknij próbkę, by ustawić kolor. Niebieska ramka = ustawiony ręcznie, przerywana = domyślna wartość generatora; bez ramki = z reguły. „świeci” zostawia kolor dzienny we wszystkich stylach. 👁 pokazuje kolor na różowo w podglądzie, ↺ cofa ręczne ustawienia.' }),
    ]);
    if (this.scope === 'file' && this.missing.length) {
      box.append(h('div', { class: 'warn', textContent: `⚠ Nie ma plików: ${this.missing.join(', ')}. Gra nie rysuje tych warstw (karta „9 · Inne warstwy”: wgraj plik albo wróć do generatora).` }));
    }
    if (!rows.length) {
      box.append(h('div', { class: 'note', textContent: this.scope === 'file' ? 'Skocznia nie ma wczytanych warstw z plików SVG (karta „9 · Inne warstwy”).' : 'Brak warstw z generatora.' }));
      return box;
    }
    // the columns: the six weathers of the season that is looked at
    const lights = stylesOfSeason(seasonOf(style)).map((s) => ({ ...s, light: this.lighting(s.id) }));
    const body = h('tbody');
    for (const row of rows) body.append(this.rowOf(row, lights, style));
    box.append(
      h('div', { class: 'note', textContent: `${rows.length} pozycji` }),
      h('table', { class: 'palette' }, [
        h('thead', {}, [h('tr', {}, [h('th', { textContent: '' }), ...lights.map((s) => h('th', { textContent: s.label, class: s.id === style ? 'now' : '' })), h('th', { textContent: 'świeci' }), h('th', { textContent: '' })])]),
        body,
      ]),
    );
    return box;
  }

  private rowOf(row: ColourRow, lights: { id: LightStyleId; label: string; light: Lighting }[], style: LightStyleId): HTMLElement {
    const main = row.layers[0]!;
    const where = this.scope === 'gen' ? 'shared' : 'hill';
    const table = this.scope === 'gen' ? this.o.light.file.colours : (this.o.model().cfg.vector!.light?.colours ?? {});
    const mixed = row.key === '*' && differs(row, (s) => this.lighting(s), this.scope);
    const names = row.layers.join(', ');
    const cells = lights.map((s) => {
      const r = s.light.resolve(main, row.hex, this.scope);
      const i = h('input', { type: 'color', value: r.hex.toLowerCase(), class: `sw from-${r.from}`, title: `${s.label}: ${r.hex} · ${SOURCE_TEXT[r.from]}` });
      const put = (done: boolean): void => {
        setEntry(this.table(), row.key, row.hex, s.id, i.value.toUpperCase());
        this.o.light.view = s.id;
        this.commit(where, done);
      };
      i.addEventListener('input', () => put(false));
      i.addEventListener('change', () => put(true));
      return h('td', { class: s.id === style ? 'now' : '' }, [i]);
    });
    const glows = lights[0]!.light.glows(main, row.hex, this.scope);
    const glow = h('input', {
      type: 'checkbox', checked: glows, title: 'źródło światła: kolor jak w dzień we wszystkich stylach',
      onchange: (e: Event) => {
        const on = (e.target as HTMLInputElement).checked;
        const t = this.table();
        setEntry(t, row.key, row.hex, 'glow', on ? true : undefined);
        // a built-in "glows" has to be switched off explicitly
        if (!on && this.lighting('night').glows(main, row.hex, this.scope)) setEntry(t, row.key, row.hex, 'glow', false);
        this.commit(where, true);
      },
    });
    const own = !!table[row.key]?.[row.hex];
    const on = this.shown?.hex === row.hex && this.shown.key === row.key;
    return h('tr', { title: `${row.hex} · ${names} · ${row.uses}×` }, [
      h('td', {}, [
        h('div', { class: 'hex', textContent: row.hex }),
        h('div', { class: 'note', textContent: `${main}${row.layers.length > 1 ? ` +${row.layers.length - 1}` : ''} · ${row.uses}×${mixed ? ' · ⚠ różne w warstwach' : ''}` }),
      ]),
      ...cells,
      h('td', {}, [glow]),
      h('td', { style: { whiteSpace: 'nowrap' } }, [
        h('button', { textContent: '👁', class: on ? 'primary' : '', onclick: () => { this.shown = on ? null : row; this.render(); this.draw(); } }),
        h('button', { textContent: '↺', title: 'cofnij ręczne ustawienia tego koloru', disabled: !own, onclick: () => { removeEntry(this.table(), row.key, row.hex); this.commit(where, true); } }),
      ]),
    ]);
  }
}

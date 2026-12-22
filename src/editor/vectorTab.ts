// The editor tab "Wektor skoczni": the recipe of the vector scene, a preview at the screen's real resolution (drawn straight from the
// shapes, the camera follows a point of the profile like in the game), a bake measurement and "save into the pack".
import { previewBase, previewFov } from './previewView';
import type { Level } from '../game/render/pack/perf';
import { clear, h, selectOf } from './dom';
import type { Images } from './images';
import type { Model } from './state';
import { bakeVector } from '../vector/bake';
import { hillLines, type SceneFrame } from '../vector/frame';
import { frameFrom } from '../vector/hillScene';
import { normalizeVector, vectorSeed, type VectorRecipe } from '../vector/recipe';
import { bandBox, type BoxCtx } from './structureBox';
import { knollBox } from './knollBox';
import { cameraAt, composeFrame } from '../vector/compose';
import { sceneFiles } from '../vector/light/apply';
import type { SvgStore } from './svgStore';
import type { LightStore } from './lightStore';
import { buildScene } from '../vector/scene';
import type { VecScene } from '../vector/types';

export interface VectorTabOpts {
  model: () => Model;
  images: Images;
  dev: () => boolean;
  status: (text: string, level?: Level | '') => void;
  changed: (what: 'data') => void;
  saveHill: () => Promise<void>;
  /** the manual SVG layers (texts, pictures, upload) */
  svg: SvgStore;
  light: LightStore;
  download: (name: string, text: string, type?: string) => void;
}

const MAX_N = 8;
/** the fields of the recipe that the tabs "Kolory", "Światła" and "Inne warstwy" write */
const EDITED_ELSEWHERE = ['light', 'glows', 'glowStyles', 'files', 'place', 'layers', 'extra', 'order', 'parallax', 'variants', 'clips', 'motion', 'theme', 'seed', 'horizon', 'peaks', 'clouds', 'forest', 'trees'] as const;

export class VectorTab {
  visible = false;
  private recipe: VectorRecipe;
  /** where along the profile the previewed jumper is, 0..1 */
  private along = 0.5;
  private nWanted = 0;
  private timer = 0;
  private msg = '';
  private bakeMsg = '';
  private readonly openBoxes = new Set<string>();
  private cache: { key: string; scene: VecScene; frame: SceneFrame; ms: number } | null = null;
  private readonly canvas = h('canvas', { style: { display: 'block', margin: '0 auto' } });
  private readonly wrap = h('div', { style: { flex: '1', minHeight: '0', overflow: 'auto', background: '#151a24', padding: '8px' } }, [this.canvas]);
  private readonly info = h('div', { class: 'note', style: { padding: '4px 10px' } });

  constructor(
    private side: HTMLElement,
    view: HTMLElement,
    private o: VectorTabOpts,
  ) {
    this.recipe = this.stored();
    const slider = h('input', { type: 'range', min: '0', max: '1', step: '0.002', value: String(this.along), style: { flex: '1' } });
    slider.addEventListener('input', () => {
      this.along = Number(slider.value);
      this.draw();
    });
    const bar = h('div', { class: 'row', style: { padding: '4px 10px', gap: '16px' } }, [
      h('label', { style: { display: 'flex', gap: '6px', alignItems: 'center', flex: '1', width: 'auto' } }, ['kamera: skoczek od belki do końca wybiegu', slider]),
      selectOf([['0', 'skala: do okna'], ...[2, 3, 4, 5, 6, 8].map((v) => [String(v), `N = ${v}`] as [string, string])], '0', (v) => {
        this.nWanted = Number(v);
        this.draw();
      }),
    ]);
    view.append(bar, this.wrap, this.info);
    window.addEventListener('resize', () => this.visible && this.draw());
  }

  private stored(): VectorRecipe {
    const m = this.o.model();
    return normalizeVector(m.cfg.vector, vectorSeed(m.cfg.id));
  }

  reset(): void {
    this.recipe = this.stored();
    this.msg = '';
    this.bakeMsg = '';
    this.cache = null;
    this.render();
    this.schedule();
  }

  refresh(): void {
    if (this.visible) this.schedule();
  }

  /** the lighting, the lights and the layers are edited in other tabs: this tab's copy takes them from the hill */
  private takeLight(): void {
    const stored = this.o.model().cfg.vector;
    if (!stored) return;
    const mine = this.recipe as unknown as Record<string, unknown>;
    for (const key of EDITED_ELSEWHERE) {
      if (stored[key] === undefined) delete mine[key];
      else mine[key] = stored[key];
    }
  }

  show(on: boolean): void {
    this.visible = on;
    if (on) {
      if (this.o.model().cfg.vector) this.recipe = this.stored();
      this.render();
      this.schedule(0);
    }
  }

  /** a changed knob: a hill that already has a recipe takes it at once (test jump included), another one only on "save" */
  private store(): void {
    this.takeLight();
    this.recipe = normalizeVector(this.recipe);
    const m = this.o.model();
    this.msg = '';
    this.bakeMsg = '';
    if (m.cfg.vector) {
      m.cfg.vector = JSON.parse(JSON.stringify(this.recipe)) as VectorRecipe;
      this.o.changed('data');
    }
    this.render();
    this.schedule();
  }

  private schedule(ms = 150): void {
    window.clearTimeout(this.timer);
    this.timer = window.setTimeout(() => this.preview(), ms);
  }

  private preview(): void {
    if (!this.visible) return;
    const m = this.o.model();
    const imp = m.built?.pack.imp;
    const frame = imp ? frameFrom(imp, m.svg, m.cfg, previewFov(), previewBase()) : null;
    if (!frame) {
      this.canvas.width = this.canvas.height = 1;
      this.info.textContent = 'Brak profilu: wczytaj skocznię.';
      return;
    }
    const key = JSON.stringify([this.recipe, frame]);
    if (this.cache?.key !== key) {
      const t0 = performance.now();
      this.cache = { key, frame, scene: buildScene(this.recipe, frame), ms: performance.now() - t0 };
    }
    this.draw();
  }

  /** N: device px per grid px of the preview */
  private scale(frame: SceneFrame): number {
    if (this.nWanted) return this.nWanted;
    const dpr = window.devicePixelRatio || 1;
    const w = (this.wrap.clientWidth - 16) * dpr;
    const hh = (this.wrap.clientHeight - 16) * dpr;
    return Math.max(1, Math.min(MAX_N, Math.floor(Math.min(w / frame.fovW, hh / frame.fovH))));
  }

  private draw(): void {
    const cc = this.cache;
    if (!cc || !this.visible) return;
    const t0 = performance.now();
    const { frame, scene } = cc;
    const n = this.scale(frame);
    const dpr = window.devicePixelRatio || 1;
    const lines = hillLines(frame.input);
    const x = lines.start + this.along * (lines.end - lines.start);
    const { gx, gy } = cameraAt(x, lines.profile(x), frame.input, { w: frame.fovW, h: frame.fovH });
    const c = this.canvas;
    c.width = frame.fovW * n;
    c.height = frame.fovH * n;
    c.style.width = `${c.width / dpr}px`;
    c.style.height = `${c.height / dpr}px`;
    const ctx = c.getContext('2d')!;
    const m = this.o.model();
    const light = this.o.light.lighting(this.recipe);
    const styled = this.o.light.scene(scene, this.recipe, light, this.o.model().cfg.attendance);
    composeFrame(ctx, styled, {
      n, gx, gy,
      pngLayers: m.cfg.layers,
      grid: frame.input,
      png: (f) => this.o.images.get(f) ?? undefined,
      pics: this.o.svg.lit(this.recipe, light, sceneFiles(styled)),
      offset: m.cfg.profileOffset,
    });
    const shapes = scene.layers.reduce((a, l) => a + l.shapes.length, 0);
    this.info.textContent = `podgląd N = ${n} (${c.width}×${c.height} px ekranu) · kamera (${gx.toFixed(0)}, ${gy.toFixed(0)}) · ${shapes} kształtów · opis sceny ${cc.ms.toFixed(0)} ms, rysowanie kadru ${(performance.now() - t0).toFixed(0)} ms${this.bakeMsg ? ` · ${this.bakeMsg}` : ''}`;
  }

  private measureBake(): void {
    const cc = this.cache;
    if (!cc) return;
    const n = this.scale(cc.frame);
    const { stats } = bakeVector(cc.scene, n);
    this.bakeMsg = `pełny wypiek N = ${n}: ${stats.ms.toFixed(0)} ms, ${(stats.bytes / 1048576).toFixed(0)} MB, ${stats.tiles} kafli`;
    this.draw();
  }

  // ---- side panel ----
  render(): void {
    const b = this.side;
    clear(b);
    const r = this.recipe;
    const m = this.o.model();
    const manual = r.mode === 'manual';
    const modeBtn = (on: boolean, label: string, set: () => void): HTMLElement =>
      h('button', { class: on ? 'primary' : '', textContent: label, onclick: () => { set(); this.store(); } });
    // files drawn by hand come from the style; the switch shows only on a hill that was set to them
    if (manual) b.append(
      h('div', { class: 'row' }, [
        modeBtn(!manual, 'Automatyczny', () => { delete this.recipe.mode; }),
        modeBtn(manual, 'Ręczny (pliki SVG)', () => { this.recipe.mode = 'manual'; }),
      ]),
    );
    b.append(
      h('div', { class: m.cfg.vector ? 'ok' : 'warn', textContent: m.cfg.vector ? 'Ta skocznia ma przepis wektorowy: zmiany działają od razu w skoku testowym (na dysk po zapisie).' : 'Ta skocznia nie ma jeszcze przepisu: poniżej jest tylko podgląd, gra rysuje ją jak dotąd.' }),
    );
    const auto = h('div', { class: 'col', style: { display: 'flex', flexDirection: 'column', gap: '6px' } });
    b.append(auto);
    this.renderAuto(auto);
    b.append(this.saveBox());
  }

  private renderAuto(b: HTMLElement): void {
    b.append(
      h('div', { class: 'note', textContent: 'Tu tylko napisy tej skoczni. Cały wygląd (krajobraz, najazd, barierki, światła, dźwięk, bandy) ustawia edytor stylów: „Edytuj styl” u góry.' }),
      bandBox(this.boxCtx()),
      this.keptOpen('knoll', knollBox(this.boxCtx())),
    );
  }

  private frameNow(): SceneFrame | null {
    const m = this.o.model();
    const imp = m.built?.pack.imp;
    return imp ? frameFrom(imp, m.svg, m.cfg, previewFov(), previewBase()) : null;
  }

  private boxCtx(): BoxCtx {
    return {
      recipe: this.recipe,
      hillId: this.o.model().cfg.id,
      frame: this.frameNow(),
      svg: this.o.svg,
      dev: this.o.dev(),
      commit: () => this.store(),
      peek: () => this.schedule(60),
      status: (text, level) => this.o.status(text, level === 'ok' ? '' : level),
      download: this.o.download,
    };
  }

  /** a folding box stays open when the panel is drawn again */
  private keptOpen(key: string, box: HTMLElement): HTMLElement {
    const det = box as HTMLDetailsElement;
    det.open = this.openBoxes.has(key);
    det.addEventListener('toggle', () => { if (det.open) this.openBoxes.add(key); else this.openBoxes.delete(key); });
    return det;
  }

  private saveBox(): HTMLElement {
    const m = this.o.model();
    const dev = this.o.dev();
    return h('div', { class: 'box important' }, [
      h('div', { class: 'row' }, [
        h('button', { class: 'primary', textContent: 'zapisz przepis do skoczni', disabled: !dev || !m.built, onclick: () => void this.save() }),
        h('button', { textContent: 'zmierz wypiek', disabled: !m.built, onclick: () => this.measureBake() }),
        h('button', { textContent: 'usuń przepis', disabled: !dev || !m.cfg.vector, title: 'skocznia wraca do warstw PNG', onclick: () => void this.remove() }),
      ]),
      h('div', { class: 'note', textContent: dev ? 'Zapis: pole vector w public/hills/pack/<id>.json. Żadnych plików PNG; własne warstwy PNG zostają w paczce.' : 'Bez serwera dev nie da się zapisać.' }),
      ...(this.msg ? [h('div', { class: 'ok', textContent: this.msg })] : []),
    ]);
  }

  private async save(): Promise<void> {
    const m = this.o.model();
    if (!m.built) return;
    this.takeLight();
    m.cfg.vector = JSON.parse(JSON.stringify(this.recipe)) as VectorRecipe;
    this.o.changed('data');
    await this.o.saveHill();
    this.msg = `zapisano przepis wektorowy (${m.cfg.id}.json)`;
    this.render();
  }

  private async remove(): Promise<void> {
    const m = this.o.model();
    delete m.cfg.vector;
    this.o.changed('data');
    await this.o.saveHill();
    this.msg = 'przepis usunięty: gra rysuje warstwy PNG';
    this.render();
  }
}

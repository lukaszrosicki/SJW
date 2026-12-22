// The editor tab "Podgląd całości": the whole hill as the game composes it — vector layers (generated or manual SVG) with their
// parallax, the hill's own PNG layers, optionally the physics lines — with the game camera following a point of the profile, or
// the whole canvas at once. Every layer can be hidden here (editor only); the selected PNG layer is moved by dragging.
import { previewBase, previewFov } from './previewView';
import { composeFrame, cameraAt, drawPhysicsLines } from '../vector/compose';
import { frameFrom } from '../vector/hillScene';
import { hillLines, type SceneFrame } from '../vector/frame';
import { manualFile, normalizeVector, vectorSeed } from '../vector/recipe';
import { layerList } from '../vector/layerModel';
import { buildScene } from '../vector/scene';
import { referenceLayer, scenesToSvg } from '../vector/svgExport';
import { LIGHT_STYLES, isLightStyle } from '../vector/light/styles';
import { sceneFiles } from '../vector/light/apply';
import type { LightStore } from './lightStore';
import { GUIDES } from '../vector/guides';
import type { VecScene } from '../vector/types';
import { clear, h, selectOf } from './dom';
import type { Images } from './images';
import type { Model } from './state';
import type { SvgStore } from './svgStore';

export interface PreviewOpts {
  model: () => Model;
  images: Images;
  svg: SvgStore;
  light: LightStore;
  /** PNG layers switched off with the eye (shared with the layer list) */
  hidden: Set<string>;
  selected: () => string | null;
  moved: (id: string, dx: number, dy: number) => void;
}

const MAX_N = 8;

export class PreviewTab {
  visible = false;
  private along = 0.35;
  private nWanted = 0;
  private whole = false;
  private lines = false;
  private cache: { key: string; scene: VecScene | null; frame: SceneFrame } | null = null;
  private readonly canvas = h('canvas', { style: { display: 'block', margin: '0 auto', cursor: 'move', touchAction: 'none' } });
  private readonly wrap = h('div', { style: { flex: '1', minHeight: '0', overflow: 'auto', background: '#151a24', padding: '8px' } }, [this.canvas]);
  private readonly info = h('div', { class: 'note', style: { padding: '4px 10px' } });
  private view = { n: 1, scale: 1 };
  private readonly lightSelect = selectOf([['', 'światło: ze skoczni'], ...LIGHT_STYLES.map((s) => [s.id, s.label] as [string, string])], '', (v) => {
    this.o.light.view = isLightStyle(v) ? v : null;
    this.draw();
  });
  /** the camera of the frame on screen, grid px */
  private cam = { gx: 0, gy: 0 };
  /** the SVG export carries the lines of the hill as a layer to draw over */
  private exportLines = true;

  constructor(
    private side: HTMLElement,
    view: HTMLElement,
    private o: PreviewOpts,
  ) {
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
      h('label', { style: { width: 'auto' } }, [h('input', { type: 'checkbox', onchange: (e: Event) => { this.whole = (e.target as HTMLInputElement).checked; this.draw(); } }), ' cała skocznia']),
      h('label', { style: { width: 'auto' } }, [h('input', { type: 'checkbox', onchange: (e: Event) => { this.lines = (e.target as HTMLInputElement).checked; this.draw(); } }), ' linie fizyki']),
      this.lightSelect,
      h('button', { textContent: 'zapisz kadr PNG', onclick: () => this.savePng() }),
      h('button', { textContent: 'zapisz warstwy SVG', title: 'widoczne warstwy wektora w jednym pliku, każda jako osobna warstwa (Affinity / Inkscape), w układzie skoczni', onclick: () => void this.saveSvg() }),
      h('label', { style: { width: 'auto' } }, [h('input', { type: 'checkbox', checked: true, onchange: (e: Event) => { this.exportLines = (e.target as HTMLInputElement).checked; } }), ' z liniami pomocniczymi']),
    ]);
    view.append(bar, this.wrap, this.info);
    window.addEventListener('resize', () => this.visible && this.draw());
    this.dragging();
  }

  show(on: boolean): void {
    this.visible = on;
    if (on) {
      this.lightSelect.value = this.o.light.view ?? '';
      this.renderSide();
      this.refresh();
    }
  }

  /** the model or the pictures changed */
  refresh(): void {
    if (!this.visible) return;
    this.cache = null;
    this.draw();
  }

  private sceneOf(): { scene: VecScene | null; frame: SceneFrame } | null {
    const m = this.o.model();
    const imp = m.built?.pack.imp;
    const frame = imp ? frameFrom(imp, m.svg, m.cfg, previewFov(), previewBase()) : null;
    if (!frame) return null;
    const key = JSON.stringify([m.cfg.vector ?? null, frame.input.w, frame.input.h, frame.input.inrun.length, frame.input.landing.length, m.svg.length]);
    if (this.cache?.key !== key) {
      this.cache = { key, frame, scene: m.cfg.vector ? buildScene(normalizeVector(m.cfg.vector, vectorSeed(m.cfg.id)), frame) : null };
    }
    return this.cache;
  }

  private draw(): void {
    if (!this.visible) return;
    const t0 = performance.now();
    const cc = this.sceneOf();
    const c = this.canvas;
    if (!cc) {
      c.width = c.height = 1;
      this.info.textContent = 'Brak profilu: wczytaj skocznię (karta „Dane skoczni”).';
      return;
    }
    const { frame, scene } = cc;
    const m = this.o.model();
    const dpr = window.devicePixelRatio || 1;
    const room = { w: (this.wrap.clientWidth - 16) * dpr, h: (this.wrap.clientHeight - 16) * dpr };
    // whole canvas: the camera at the origin and the view as large as the canvas (parallax layers show their first part)
    const view = this.whole ? { w: frame.input.w, h: frame.input.h } : { w: frame.fovW, h: frame.fovH };
    const n = this.whole ? Math.min(MAX_N, room.w / view.w, room.h / view.h) : this.nWanted || Math.max(1, Math.min(MAX_N, Math.floor(Math.min(room.w / view.w, room.h / view.h))));
    const lines = hillLines(frame.input);
    const x = lines.start + this.along * (lines.end - lines.start);
    const { gx, gy } = this.whole ? { gx: 0, gy: 0 } : cameraAt(x, lines.profile(x), frame.input, view);
    this.cam = { gx, gy };
    c.width = Math.max(1, Math.round(view.w * n));
    c.height = Math.max(1, Math.round(view.h * n));
    c.style.width = `${c.width / dpr}px`;
    c.style.height = `${c.height / dpr}px`;
    const ctx = c.getContext('2d')!;
    const recipe = normalizeVector(m.cfg.vector, vectorSeed(m.cfg.id));
    const light = this.o.light.lighting(recipe);
    const styled = scene ? this.o.light.scene(scene, recipe, light, m.cfg.attendance) : null;
    composeFrame(ctx, styled, {
      n, gx, gy,
      pngLayers: m.cfg.layers,
      grid: frame.input,
      png: (f) => this.o.images.get(f) ?? undefined,
      pics: styled ? this.o.svg.lit(recipe, light, sceneFiles(styled)) : undefined,
      hidden: (id) => this.o.hidden.has(id),
      offset: m.cfg.profileOffset,
    });
    const profile = m.built?.hill.profile;
    if (this.lines && profile) drawPhysicsLines(ctx, profile, m.built?.pack.imp.report ?? null, Math.round(gx * n), Math.round(gy * n), n);
    this.view = { n, scale: n / dpr };
    const shapes = scene?.layers.reduce((a, l) => a + l.shapes.length, 0) ?? 0;
    this.info.textContent = `${this.whole ? 'cała skocznia' : `kadr gry FOV ${frame.fovW}×${frame.fovH}`} · N = ${n.toFixed(this.whole ? 2 : 0)} (${c.width}×${c.height} px) · ${scene ? `${shapes} kształtów wektora` : 'bez przepisu wektorowego'} · warstw PNG ${m.cfg.layers.length} · rysowanie ${(performance.now() - t0).toFixed(0)} ms`;
  }

  /** the side panel: what is drawn (vector layers and PNG layers can be hidden here) */
  renderSide(): void {
    const b = this.side;
    clear(b);
    const m = this.o.model();
    const r = m.cfg.vector ? normalizeVector(m.cfg.vector) : null;
    const box = h('div', { class: 'box' }, [h('b', { textContent: 'Co widać' })]);
    if (!r) box.append(h('div', { class: 'note', textContent: 'Skocznia bez przepisu wektorowego (karta „3 · Wektor skoczni”): tylko warstwy PNG.' }));
    for (const L of r ? layerList(r) : []) {
      if (!r || r.layers?.[L.id] === false) continue;
      const id = `vec-${L.id}`;
      const own = manualFile(r, L.id);
      const src = own ? `SVG ${own}` : L.custom || L.id === 'stadium' ? 'tylko plik SVG' : 'generator';
      box.append(h('label', { style: { width: 'auto' } }, [
        h('input', { type: 'checkbox', checked: !this.o.hidden.has(id), onchange: (e: Event) => { if ((e.target as HTMLInputElement).checked) this.o.hidden.delete(id); else this.o.hidden.add(id); this.draw(); } }),
        ` ${L.label} `,
        h('span', { class: 'note', textContent: src }),
      ]));
    }
    box.append(h('div', { class: 'note', textContent: 'Ukrywanie działa tylko w tym podglądzie (nie zapisuje się). Warstwy PNG skoczni niżej; zaznaczoną przesuwasz myszą po podglądzie.' }));
    b.append(box);
  }

  private dragging(): void {
    let last: { x: number; y: number } | null = null;
    const acc = { x: 0, y: 0 };
    this.canvas.addEventListener('pointerdown', (e) => {
      if (!this.o.selected()) return;
      last = { x: e.clientX, y: e.clientY };
      acc.x = acc.y = 0;
      this.canvas.setPointerCapture(e.pointerId);
    });
    this.canvas.addEventListener('pointermove', (e) => {
      const id = this.o.selected();
      if (!last || !id) return;
      acc.x += (e.clientX - last.x) / this.view.scale;
      acc.y += (e.clientY - last.y) / this.view.scale;
      last = { x: e.clientX, y: e.clientY };
      const dx = Math.trunc(acc.x);
      const dy = Math.trunc(acc.y);
      if (dx || dy) {
        acc.x -= dx;
        acc.y -= dy;
        this.o.moved(id, dx, dy);
      }
    });
    const stop = (): void => {
      last = null;
    };
    this.canvas.addEventListener('pointerup', stop);
    this.canvas.addEventListener('pointercancel', stop);
  }

  /**
   * The visible vector layers as one SVG with a layer per plane, in the coordinates of the hill (the viewBox = the size of the
   * world layers W0 … front, so such a layer exported alone from this document fits back as it is). Parallax planes lie where
   * the camera of the frame on screen shows them. The hill's PNG layers are not included.
   */
  private async saveSvg(): Promise<void> {
    const cc = this.sceneOf();
    const m = this.o.model();
    if (!cc?.scene) {
      this.info.textContent = 'Ta skocznia nie ma przepisu wektorowego: nie ma czego zapisać do SVG.';
      return;
    }
    const { frame, scene } = cc;
    const layers = scene.layers.filter((l) => !this.o.hidden.has(`vec-${l.id}`));
    const files = new Map<string, string>();
    await Promise.all(
      sceneFiles({ ...scene, layers }).map(async (f) => {
        const t = await this.o.svg.text(f);
        if (t !== undefined) files.set(f, t);
      }),
    );
    const { gx, gy } = this.cam;
    const svg = scenesToSvg(layers, {
      w: Math.ceil(frame.input.w),
      h: Math.ceil(frame.input.h),
      note: `SJ2027 · ${m.cfg.id} · warstwy z podglądu, kamera (${gx.toFixed(0)}, ${gy.toFixed(0)}) dla planów z paralaksą`,
      label: (id) => (m.cfg.vector ? layerList(normalizeVector(m.cfg.vector)).find((l) => l.id === id)?.label : undefined) ?? id,
      offset: (l) => [gx * (1 - l.parallax), gy * (1 - l.parallaxY)],
      file: (f) => files.get(f),
      overlay: this.exportLines ? referenceLayer(frame.input, (id) => GUIDES.find((g) => g.id === id)?.color ?? '#888888') : undefined,
    });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
    a.download = `${m.cfg.id}-warstwy.svg`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    this.info.textContent = `zapisano ${m.cfg.id}-warstwy.svg (kolory dzienne): ${layers.length} warstw${this.exportLines ? ' + linie pomocnicze' : ''} (${(svg.length / 1048576).toFixed(1)} MB)`;
  }

  private savePng(): void {
    const m = this.o.model();
    this.canvas.toBlob((blob) => {
      if (!blob) return;
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `${m.cfg.id}-podglad${this.whole ? '-calosc' : ''}.png`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    }, 'image/png');
  }
}

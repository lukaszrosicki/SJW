// The editor tab "Światła": the lights of the light layers: beams, rows of lamps and floodlights. Left: the light layers, the
// lights of the chosen one and the chosen light's settings; right: the picture in a lighting style, the lights placed and
// moved with the mouse. The layers themselves (order, parallax, motion, own SVG) are set in the tab "Warstwy".
import { previewBase, previewFov } from './previewView';
import { cameraAt, composeFrame } from '../vector/compose';
import { hillLines, type SceneFrame } from '../vector/frame';
import { newBeam, newLamps, newMatrix, type Glow, type Housing, type LampsGlow, type MatrixGlow } from '../vector/glow';
import { inrunPoints, inrunReach, type InrunLine } from '../vector/glowAlong';
import { addPoint, copyGlow, handlesOf, moveGlow, nearestPart, removePoint, type Handle, type HandleId } from '../vector/glowEdit';
import { lampPlaces, matrixPlaces, rowLine } from '../vector/glowShapes';
import { readHill } from '../vector/hill2/adapter';
import { frameFrom } from '../vector/hillScene';
import { addLightLayer, layerInfo, layerList, type LayerInfo } from '../vector/layerModel';
import { WEATHERS, styleLabel, weatherOf, type LightStyleId } from '../vector/light/styles';
import { styleBar } from './styleBar';
import { normalizeVector, vectorSeed, type VectorRecipe } from '../vector/recipe';
import { buildScene } from '../vector/scene';
import { sceneFiles } from '../vector/light/apply';
import type { VecLayerId, VecScene } from '../vector/types';
import { clear, field, h, numInput, selectOf, type Kid } from './dom';
import { checkBox, lightForm, rangeField, type FormCtx } from './glowForms';
import type { Images } from './images';
import type { LightStore } from './lightStore';
import type { Model } from './state';
import type { SvgStore } from './svgStore';

export interface GlowOpts {
  model: () => Model;
  images: Images;
  svg: SvgStore;
  light: LightStore;
  dev: () => boolean;
  status: (text: string, level?: 'ok' | 'warn' | 'bad') => void;
  /** the hill's recipe changed here */
  changed: () => void;
  saveHill: () => Promise<void>;
  /** the settings of a layer in the tab "Warstwy" */
  openLayer: (id: VecLayerId) => void;
}

const MAX_N = 8;
/** how close the pointer has to be to a handle or a line, CSS px */
const GRAB = 9;

interface Hit {
  index: number;
  handle: Handle;
}

const nameOf = (g: Glow, i: number): string => {
  const what = g.kind === 'beam' ? 'snop' : g.kind === 'matrix' ? `reflektor ${g.rows}×${g.cols}` : lampPlaces(g).length > 1 ? `rząd ${lampPlaces(g).length} lamp` : 'światełko';
  return `${i + 1} · ${what}`;
};

export class GlowTab {
  visible = false;
  private selected = -1;
  /** the light layer new lights go to */
  private active: VecLayerId = 'glow-back';
  private point = 0;
  private along = 0.7;
  private whole = false;
  private handlesOn = true;
  private alongInrun = { from: 0, to: 30, height: 1.5 };
  /** the camera moved by dragging the picture, layer px */
  private pan = { x: 0, y: 0 };
  private cache: { key: string; scene: VecScene; frame: SceneFrame; recipe: VectorRecipe } | null = null;
  /** the view of the last drawing: device px per layer px and the camera */
  private at = { n: 1, gx: 0, gy: 0 };
  private drag: { px: number; py: number; hit: { index: number; id: HandleId } | null; from: Glow | null; pan: { x: number; y: number } } | null = null;
  private readonly canvas = h('canvas', { style: { display: 'block', margin: '0 auto', touchAction: 'none' } });
  private readonly wrap = h('div', { style: { flex: '1', minHeight: '0', overflow: 'auto', background: '#151a24', padding: '8px' } }, [this.canvas]);
  private readonly info = h('div', { class: 'note', style: { padding: '4px 10px' } });

  constructor(
    private readonly side: HTMLElement,
    view: HTMLElement,
    private readonly o: GlowOpts,
  ) {
    const slider = h('input', { type: 'range', min: '0', max: '1', step: '0.002', value: String(this.along), style: { flex: '1' } });
    slider.addEventListener('input', () => {
      this.along = Number(slider.value);
      this.pan = { x: 0, y: 0 };
      this.draw();
    });
    const check = (label: string, on: boolean, set: (v: boolean) => void): HTMLElement => checkBox(label, on, (v) => { set(v); this.draw(); });
    view.append(
      h('div', { class: 'row', style: { padding: '4px 10px', gap: '16px' } }, [
        h('label', { style: { display: 'flex', gap: '6px', alignItems: 'center', flex: '1', width: 'auto' } }, ['kamera', slider]),
        check('cała skocznia', this.whole, (v) => { this.whole = v; }),
        check('uchwyty', this.handlesOn, (v) => { this.handlesOn = v; }),
      ]),
      this.wrap,
      this.info,
    );
    this.mouse();
    window.addEventListener('resize', () => this.draw());
  }

  show(on: boolean): void {
    this.visible = on;
    if (on) {
      this.cache = null;
      this.render();
      this.draw();
    }
  }

  reset(): void {
    this.selected = -1;
    this.active = 'glow-back';
    this.pan = { x: 0, y: 0 };
    this.cache = null;
    if (this.visible) {
      this.render();
      this.draw();
    }
  }

  /** the lights of this layer are edited next */
  openLayer(id: VecLayerId): void {
    if (this.active !== id) this.selected = -1;
    this.active = id;
  }

  refresh(): void {
    this.draw();
  }

  // ---- data ----
  private recipe(): VectorRecipe | null {
    const m = this.o.model();
    return m.cfg.vector ? normalizeVector(m.cfg.vector, vectorSeed(m.cfg.id)) : null;
  }

  private list(): Glow[] {
    return this.recipe()?.glows ?? [];
  }

  private scene(): NonNullable<GlowTab['cache']> | null {
    const m = this.o.model();
    const imp = m.built?.pack.imp;
    const recipe = this.recipe();
    if (!imp || !recipe) return null;
    const frame = frameFrom(imp, m.svg, m.cfg, previewFov(), previewBase());
    if (!frame) return null;
    // the lights and the lighting are put on afterwards, so the drawing is built again only when it changes itself
    const drawing = { ...recipe, light: undefined, glows: undefined, glowStyles: undefined };
    const key = JSON.stringify([m.cfg.id, drawing, frame.input.w, frame.input.h, m.svg.length]);
    if (this.cache?.key !== key) this.cache = { key, frame, recipe, scene: buildScene(recipe, frame) };
    this.cache.recipe = recipe;
    return this.cache;
  }

  private style(): LightStyleId {
    return this.o.light.view ?? this.o.model().cfg.vector?.light?.style ?? 'day';
  }

  /** a change of the recipe: stored in the hill at once (on disk with "zapisz skocznię") */
  private edit(change: (r: VectorRecipe) => void): void {
    const r = this.recipe();
    if (!r) return;
    change(r);
    this.o.model().cfg.vector = JSON.parse(JSON.stringify(normalizeVector(r))) as VectorRecipe;
  }

  private put(list: Glow[]): void {
    this.edit((r) => {
      if (list.length) r.glows = list;
      else delete r.glows;
    });
  }

  private update(index: number, g: Glow): void {
    this.put(this.list().map((x, i) => (i === index ? g : x)));
  }

  /** after a change; `done` = the gesture ended (the panel is drawn again, the test jump has to be loaded again) */
  private commit(done = true): void {
    if (done) {
      this.o.changed();
      this.render();
    }
    this.draw();
  }

  // ---- layers and coordinates ----
  private lightLayers(): LayerInfo[] {
    const r = this.recipe();
    return r ? layerList(r).filter((l) => l.light).reverse() : [];
  }

  private layerOf(id: VecLayerId): LayerInfo {
    return layerInfo(this.recipe()!, id);
  }

  /** where the layer's origin is on the canvas of the preview, in layer px from its top left corner */
  private origin(id: VecLayerId): { x: number; y: number } {
    const L = this.layerOf(id);
    const world = L.parallax === 1 && L.parallaxY === 1;
    const off = world ? this.o.model().cfg.profileOffset : undefined;
    const { n, gx, gy } = this.at;
    // the same rounding as composeFrame, so that the handles sit on the lights
    return { x: (off?.dx ?? 0) - Math.round(L.parallax * gx * n) / n, y: (off?.dy ?? 0) - Math.round(L.parallaxY * gy * n) / n };
  }

  private screen(id: VecLayerId, x: number, y: number): [number, number] {
    const o = this.origin(id);
    return [(x + o.x) * this.at.n, (y + o.y) * this.at.n];
  }

  /** the point of the layer under a point of the canvas */
  private onLayer(id: VecLayerId, px: number, py: number): [number, number] {
    const o = this.origin(id);
    return [px / this.at.n - o.x, py / this.at.n - o.y];
  }

  /** a light moved to another layer stays where it is seen */
  private toLayer(g: Glow, id: VecLayerId): Glow {
    const a = this.origin(g.layer);
    const b = this.origin(id);
    return { ...moveGlow(g, 'all', a.x - b.x, a.y - b.y), layer: id };
  }

  /** a layer that is in front of the hill, for the lights that stand on it: the chosen one if it is */
  private overHill(): VecLayerId {
    const r = this.recipe()!;
    const z = (id: VecLayerId): number => layerInfo(r, id).z;
    const world = (id: VecLayerId): boolean => this.layerOf(id).parallax === 1 && this.layerOf(id).parallaxY === 1;
    return z(this.active) > z('hill') && world(this.active) ? this.active : 'glow-front';
  }

  private inrunLine(frame: SceneFrame): InrunLine {
    const geo = readHill(frame);
    return { start: geo.start, edge: geo.edge, inrun: geo.inrun, mPerPx: geo.mPerPx };
  }

  /** the part of a layer the preview shows: its top left corner and size, layer px */
  private seen(id: VecLayerId): { x: number; y: number; w: number; h: number } {
    const [x, y] = this.onLayer(id, 0, 0);
    return { x, y, w: this.canvas.width / this.at.n, h: this.canvas.height / this.at.n };
  }

  private add(g: Glow): void {
    // a new light has to be seen: in a style where it is off (the day) the preview goes to the night
    if (!g.styles.includes(weatherOf(this.style()))) this.o.light.view = 'night';
    this.put([...this.list(), g]);
    this.edit((r) => { if (r.layers?.[g.layer] === false) delete r.layers[g.layer]; });
    this.selected = this.list().length - 1;
    this.active = g.layer;
    this.point = 0;
    this.commit();
  }

  /** a new light in the middle of what is seen of the chosen layer */
  private addHere(make: (at: (fx: number, fy: number) => [number, number], layer: VecLayerId) => Glow): void {
    if (!this.scene()) return;
    const layer = this.active;
    const v = this.seen(layer);
    this.add(make((fx, fy) => [Math.round(v.x + v.w * fx), Math.round(v.y + v.h * fy)], layer));
  }

  private addAlongInrun(replace: boolean): void {
    const cc = this.scene();
    if (!cc) return;
    const { from, to, height } = this.alongInrun;
    const points = inrunPoints(this.inrunLine(cc.frame), from, to, height);
    if (!points) {
      this.o.status('wzdłuż najazdu: za krótki odcinek', 'warn');
      return;
    }
    const old = this.list()[this.selected];
    if (replace && old?.kind === 'lamps') {
      const layer = this.overHill();
      this.update(this.selected, { ...old, layer, points, curve: 'smooth' });
      this.active = layer;
      this.point = 0;
      this.commit();
      return;
    }
    const row = newLamps(0, 0, 1, 1, 2, this.overHill());
    const length = points.slice(1).reduce((a, p, i) => a + Math.hypot(p[0] - points[i]![0], p[1] - points[i]![1]), 0);
    this.add({ ...row, points, curve: 'smooth', count: Math.max(2, Math.min(80, Math.round(length / 14) + 1)), radius: 5 });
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
    const light = this.o.light.lighting(recipe, this.style());
    const m = this.o.model();
    const dpr = window.devicePixelRatio || 1;
    const room = { w: (this.wrap.clientWidth - 16) * dpr, h: (this.wrap.clientHeight - 16) * dpr };
    const view = this.whole ? { w: frame.input.w, h: frame.input.h } : { w: frame.fovW, h: frame.fovH };
    const n = this.whole ? Math.max(0.2, Math.min(MAX_N, room.w / view.w, room.h / view.h)) : Math.max(1, Math.min(MAX_N, Math.floor(Math.min(room.w / view.w, room.h / view.h))));
    const lines = hillLines(frame.input);
    const x = lines.start + this.along * (lines.end - lines.start);
    let { gx, gy } = this.whole ? { gx: 0, gy: 0 } : cameraAt(x, lines.profile(x), frame.input, view);
    if (!this.whole) {
      gx = Math.max(0, Math.min(frame.input.w - view.w, gx + this.pan.x));
      gy = Math.max(0, Math.min(frame.input.h - view.h, gy + this.pan.y));
    }
    this.at = { n, gx, gy };
    c.width = Math.max(1, Math.round(view.w * n));
    c.height = Math.max(1, Math.round(view.h * n));
    c.style.width = `${c.width / dpr}px`;
    c.style.height = `${c.height / dpr}px`;
    const ctx = c.getContext('2d')!;
    const styled = this.o.light.scene(scene, recipe, light, this.o.model().cfg.attendance);
    composeFrame(ctx, styled, {
      n, gx, gy,
      pngLayers: m.cfg.layers,
      grid: frame.input,
      png: (f) => this.o.images.get(f) ?? undefined,
      pics: this.o.svg.lit(recipe, light, sceneFiles(styled)),
      offset: m.cfg.profileOffset,
    });
    if (this.handlesOn) this.drawHandles(ctx, dpr);
    this.info.textContent = `styl: ${styleLabel(light.style)} · przeciągnij uchwyt (kwadrat = punkt źródła, kółko = cel, mała kropka = całość); przeciągnięcie tła przesuwa widok`;
  }

  private drawHandles(ctx: CanvasRenderingContext2D, dpr: number): void {
    const weather = weatherOf(this.style());
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    const list = this.list();
    list.forEach((g, i) => {
      const sel = i === this.selected;
      // the lights of the other layers are only hinted at
      ctx.globalAlpha = sel || g.layer === this.active ? 1 : 0.4;
      ctx.strokeStyle = sel ? '#ff4fd8' : g.styles.includes(weather) ? 'rgba(255,255,255,0.55)' : 'rgba(255,255,255,0.3)';
      ctx.lineWidth = (sel ? 1.5 : 1) * dpr;
      ctx.setLineDash(g.styles.includes(weather) ? [] : [5 * dpr, 4 * dpr]);
      const path = (pts: readonly (readonly [number, number])[]): void => {
        ctx.beginPath();
        pts.forEach((p, k) => ctx[k ? 'lineTo' : 'moveTo'](...this.screen(g.layer, p[0], p[1])));
        ctx.stroke();
      };
      if (g.kind === 'beam') path([[g.x, g.y], [g.tx, g.ty]]);
      else if (g.kind === 'lamps') path(rowLine(g.points, g.curve));
      else {
        if (g.beam) path([[g.x, g.y], [g.beam.tx, g.beam.ty]]);
        const corner = { ...g, rows: 2, cols: 2, gapX: (g.cols - 1) * g.gapX + 2 * g.size + 3, gapY: (g.rows - 1) * g.gapY + 2 * g.size + 3 };
        const [a, b, c, d] = matrixPlaces(corner).map((p) => [p.x, p.y] as const);
        path([a!, b!, d!, c!, a!]);
      }
      ctx.setLineDash([]);
      if (sel && g.kind === 'lamps') {
        for (const p of lampPlaces(g)) {
          const [sx, sy] = this.screen(g.layer, p.x, p.y);
          ctx.strokeRect(sx - 1.5 * dpr, sy - 1.5 * dpr, 3 * dpr, 3 * dpr);
        }
      }
      for (const hd of handlesOf(g)) {
        const [x, y] = this.screen(g.layer, hd.x, hd.y);
        const square = hd.id === 'source' || typeof hd.id === 'number' || (hd.id === 'all' && g.kind === 'matrix');
        const r = (hd.id === 'all' && !square ? 3 : g.kind === 'lamps' ? 4 : 5) * dpr;
        ctx.fillStyle = sel ? (hd.id === this.point && g.kind === 'lamps' ? '#ffe23f' : '#ff4fd8') : '#ffffff';
        ctx.strokeStyle = '#000000';
        ctx.lineWidth = dpr;
        ctx.beginPath();
        if (square) ctx.rect(x - r, y - r, 2 * r, 2 * r);
        else ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    });
    ctx.restore();
  }

  /** the handle under a point of the canvas; where they lie on each other the chosen light and layer win */
  private hitAt(px: number, py: number): Hit | null {
    let hit: Hit | null = null;
    let best = GRAB * (window.devicePixelRatio || 1);
    this.list().forEach((g, index) => {
      for (const handle of handlesOf(g)) {
        const [x, y] = this.screen(g.layer, handle.x, handle.y);
        const d = Math.hypot(x - px, y - py) - (index === this.selected ? 2 : g.layer === this.active ? 1 : 0);
        if (d < best) {
          best = d;
          hit = { index, handle };
        }
      }
    });
    return hit;
  }

  private choose(index: number): void {
    if (index !== this.selected) this.point = 0;
    this.selected = index;
    this.active = this.list()[index]?.layer ?? this.active;
  }

  private mouse(): void {
    const c = this.canvas;
    const pos = (e: MouseEvent): [number, number] => {
      const r = c.getBoundingClientRect();
      return [((e.clientX - r.left) / r.width) * c.width, ((e.clientY - r.top) / r.height) * c.height];
    };
    c.addEventListener('pointerdown', (e) => {
      if (!this.cache) return;
      const [px, py] = pos(e);
      const hit = this.handlesOn ? this.hitAt(px, py) : null;
      if (hit) {
        const before = `${this.selected}/${this.point}`;
        this.choose(hit.index);
        if (typeof hit.handle.id === 'number') this.point = hit.handle.id;
        if (before !== `${this.selected}/${this.point}`) this.render();
      }
      this.drag = { px, py, hit: hit ? { index: hit.index, id: hit.handle.id } : null, from: hit ? copyGlow(this.list()[hit.index]!) : null, pan: { ...this.pan } };
      c.setPointerCapture(e.pointerId);
      this.draw();
    });
    c.addEventListener('pointermove', (e) => {
      const d = this.drag;
      if (!d) return;
      const [px, py] = pos(e);
      const dx = (px - d.px) / this.at.n;
      const dy = (py - d.py) / this.at.n;
      if (d.hit && d.from) this.update(d.hit.index, moveGlow(d.from, d.hit.id, dx, dy));
      else this.pan = { x: d.pan.x - dx, y: d.pan.y - dy };
      this.draw();
    });
    const end = (): void => {
      const d = this.drag;
      this.drag = null;
      if (d?.hit && d.from && JSON.stringify(this.list()[d.hit.index]) !== JSON.stringify(d.from)) this.commit();
    };
    c.addEventListener('pointerup', end);
    c.addEventListener('pointercancel', end);
    // a double click: on a point of a row takes it out, on the line of the chosen row puts one in
    c.addEventListener('dblclick', (e) => {
      if (!this.cache || !this.handlesOn) return;
      const [px, py] = pos(e);
      const hit = this.hitAt(px, py);
      if (hit && typeof hit.handle.id === 'number') {
        const g = this.list()[hit.index] as LampsGlow;
        if (g.points.length <= (g.gap || g.count > 1 ? 2 : 1)) return;
        this.update(hit.index, removePoint(g, hit.handle.id));
        this.point = 0;
        this.commit();
        return;
      }
      const g = this.list()[this.selected];
      if (g?.kind !== 'lamps' || g.points.length < 2) return;
      const [x, y] = this.onLayer(g.layer, px, py);
      const part = nearestPart(g, x, y);
      if (part.distance * this.at.n > GRAB * (window.devicePixelRatio || 1)) return;
      const next = addPoint(g, part.after, [x, y]);
      this.point = next.index;
      this.update(this.selected, next.glow);
      this.commit();
    });
  }

  // ---- the panel ----
  render(): void {
    if (!this.visible) return;
    const b = this.side;
    const scroll = b.scrollTop;
    clear(b);
    const cc = this.scene();
    if (!cc) {
      b.append(h('div', { class: 'box important', textContent: 'Światła działają na grafice wektorowej: wczytaj skocznię z przepisem (karta „3 · Wektor skoczni”).' }));
      return;
    }
    const list = this.list();
    if (this.selected >= list.length) this.selected = list.length - 1;
    const layers = this.lightLayers();
    if (!layers.some((l) => l.id === this.active)) this.active = 'glow-back';
    const style = this.style();
    const m = this.o.model();
    b.append(
      h('div', { class: 'box' }, [styleBar({ current: style, label: 'podgląd', set: (id) => { this.o.light.view = id; this.render(); this.draw(); } })]),
      this.layerBox(cc.recipe, layers, list),
      this.addBox(cc.frame),
      this.listBox(list, style),
    );
    const g = list[this.selected];
    if (g) b.append(this.editBox(this.selected, g, layers));
    b.append(h('div', { class: 'box important' }, [
      h('div', { class: 'row' }, [h('button', { textContent: 'zapisz skocznię', disabled: !this.o.dev() || !m.built, onclick: () => void this.o.saveHill().then(() => this.o.status(`zapisano ${m.cfg.id}`, 'ok')) })]),
      h('div', { class: 'note', textContent: 'Światła są częścią skoczni (pole vector.glows). Pliki SVG obudów trafiają do public/assets/svg/hills/ od razu po wgraniu.' }),
    ]));
    b.scrollTop = scroll;
  }

  private layerBox(r: VectorRecipe, layers: LayerInfo[], list: Glow[]): HTMLElement {
    return h('div', { class: 'box' }, [
      h('b', { textContent: 'Warstwy świateł (u góry najbliżej widza)' }),
      ...layers.map((L) => {
        const count = list.filter((g) => g.layer === L.id).length;
        const notes = [`świateł ${count}`, r.files?.[L.id] ? 'plik SVG' : '', L.parallax !== 1 || L.parallaxY !== 1 ? `paralaksa ${L.parallax} / ${L.parallaxY}` : '', r.layers?.[L.id] === false ? 'ukryta' : ''].filter(Boolean).join(' · ');
        return h('div', { class: 'row' }, [
          h('button', { class: L.id === this.active ? 'primary' : '', textContent: L.label, onclick: () => { this.openLayer(L.id); this.render(); this.draw(); } }),
          h('span', { class: 'note', textContent: notes }),
        ]);
      }),
      h('div', { class: 'row' }, [
        h('button', { textContent: '+ warstwa świateł', title: 'nowa warstwa tuż przed zaznaczoną', onclick: () => {
          this.edit((x) => {
            const n = (x.extra?.filter((l) => l.lights).length ?? 0) + 1;
            this.active = addLightLayer(x, `Światła ${n}`, this.active);
          });
          this.selected = -1;
          this.commit();
        } }),
        h('button', { textContent: 'ustawienia warstwy…', title: 'kolejność, paralaksa, ruch, własny SVG i usuwanie: karta „9 · Inne warstwy”', onclick: () => this.o.openLayer(this.active) }),
      ]),
      h('div', { class: 'note', textContent: 'Nowe światła trafiają do zaznaczonej warstwy. Światło rozjaśnia wszystko, co leży pod jego warstwą.' }),
    ]);
  }

  private addBox(frame: SceneFrame): HTMLElement {
    const reach = Math.floor(inrunReach(this.inrunLine(frame)));
    const a = this.alongInrun;
    const chosen = this.list()[this.selected];
    return h('div', { class: 'box' }, [
      h('b', { textContent: `Dodaj do warstwy „${this.layerOf(this.active).label}”` }),
      h('div', { class: 'row' }, [
        h('button', { textContent: '+ snop', onclick: () => this.addHere((at, layer) => newBeam(...at(0.7, 0.25), ...at(0.45, 0.7), layer)) }),
        h('button', { textContent: '+ reflektor matrycowy', onclick: () => this.addHere((at, layer) => newMatrix(...at(0.5, 0.3), layer)) }),
        h('button', { textContent: '+ rząd', title: 'lampy wzdłuż linii z przeciąganymi punktami', onclick: () => this.addHere((at, layer) => ({ ...newLamps(...at(0.35, 0.5), ...at(0.65, 0.5), 8, layer), points: [at(0.35, 0.55), at(0.5, 0.45), at(0.65, 0.55)], curve: 'smooth' })) }),
        h('button', { textContent: '+ światełko', onclick: () => this.addHere((at, layer) => ({ ...newLamps(...at(0.5, 0.5), 0, 0, 1, layer), points: [at(0.5, 0.5)] })) }),
        h('button', { textContent: '+ rząd na progu', title: 'światełka wzdłuż stołu, nad torem (na warstwie przed skocznią)', onclick: () => {
          const lines = hillLines(frame.input);
          const from = lines.edge - 36;
          const to = lines.edge - 1;
          this.add(newLamps(Math.round(from), Math.round(lines.inrun(from) - 7), Math.round(to), Math.round(lines.inrun(to) - 7), 9, this.overHill()));
        } }),
      ]),
      h('b', { textContent: 'Wzdłuż najazdu' }),
      field('od – do, m od progu', numInput(a.from, (v) => { a.from = Math.max(0, v); }, { step: 1, min: 0, max: reach, width: 64 }), numInput(a.to, (v) => { a.to = Math.max(0, v); }, { step: 1, min: 0, max: reach, width: 64 }), h('span', { class: 'note', textContent: `najazd ma ${reach} m` })),
      field('wysokość nad torem, m', numInput(a.height, (v) => { a.height = v; }, { step: 0.1, width: 64 })),
      h('div', { class: 'row' }, [
        h('button', { textContent: '+ rząd wzdłuż najazdu', onclick: () => this.addAlongInrun(false) }),
        h('button', { textContent: 'przełóż zaznaczony rząd', disabled: chosen?.kind !== 'lamps', onclick: () => this.addAlongInrun(true) }),
      ]),
      h('div', { class: 'note', textContent: 'Przycisk stawia zwykłe punkty, które potem można przeciągać (po zmianie profilu trzeba użyć go jeszcze raz). Rząd trafia na warstwę przed skocznią o paralaksie 1.' }),
    ]);
  }

  private listBox(list: Glow[], style: LightStyleId): HTMLElement {
    const mine = list.map((g, i) => [g, i] as const).filter(([g]) => g.layer === this.active);
    return h('div', { class: 'box' }, [
      h('b', { textContent: `Światła tej warstwy (${mine.length})` }),
      ...(mine.length
        ? mine.map(([g, i]) => h('div', { class: 'row' }, [
            h('button', { class: i === this.selected ? 'primary' : '', textContent: nameOf(g, i), onclick: () => { this.choose(i); this.render(); this.draw(); } }),
            h('span', { class: 'note', textContent: g.styles.includes(weatherOf(style)) ? '' : 'w tych warunkach zgaszone' }),
          ]))
        : [h('div', { class: 'note', textContent: 'Nie ma jeszcze żadnego.' })]),
    ]);
  }

  /** the picture of a floodlight's housing: upload, size and place */
  private housingRows(index: number, g: MatrixGlow): Kid[] {
    const now = (): MatrixGlow => this.list()[index] as MatrixGlow;
    const set = (housing: Housing | undefined): void => {
      const next = { ...now() };
      if (housing) next.housing = housing;
      else delete next.housing;
      this.update(index, next);
      this.commit();
    };
    const hs = g.housing;
    /** the width over the lamps, the height from the proportions of the file */
    const sized = (w: number, box: { w: number; h: number } | null | undefined): number => Math.round((box ? (w * box.h) / box.w : w * 0.75) * 10) / 10;
    const input = h('input', { type: 'file', accept: '.svg,image/svg+xml', style: { display: 'none' } });
    input.addEventListener('change', async () => {
      const f = input.files?.[0];
      input.value = '';
      if (!f) return;
      const stem = f.name.replace(/\.svg$/i, '').toLowerCase().replace(/[^\w-]+/g, '-').replace(/^-+|-+$/g, '') || 'obudowa';
      const name = `${this.o.model().cfg.id}-housing-${stem}.svg`;
      const res = await this.o.svg.put(name, await f.text(), undefined, this.o.dev());
      if (!res.check.ok) {
        this.o.status(`SVG odrzucony: ${res.check.errors.join(', ')}`, 'bad');
        return;
      }
      this.o.status(`${name}: ${res.saved ? 'zapisano w public/assets/svg/hills' : 'wczytano'}${res.error ? ` · nie zapisano na dysk: ${res.error}` : ''}`, res.error ? 'warn' : 'ok');
      const m = now();
      const w = m.housing?.w ?? Math.round(((m.cols - 1) * m.gapX + 2 * m.size) * 1.35);
      set({ file: name, w, h: sized(w, res.check.size), dx: m.housing?.dx ?? 0, dy: m.housing?.dy ?? 0 });
    });
    const upload = h('span', {}, [h('button', { textContent: hs ? 'podmień plik' : 'wgraj SVG', onclick: () => input.click() }), input]);
    if (!hs) {
      return [h('div', { class: 'row' }, [upload]), h('div', { class: 'note', textContent: 'Obudowa leży pod lampami, jest widoczna we wszystkich warunkach (także gdy lampy nie świecą) i zmienia kolory ze stylem jak inne pliki SVG.' })];
    }
    const note = this.o.svg.note(hs.file);
    const box = this.o.svg.size(hs.file);
    return [
      h('div', { class: 'row' }, [h('a', { href: this.o.svg.url(hs.file), target: '_blank', textContent: hs.file, class: 'note' }), upload, h('button', { textContent: 'odłącz', onclick: () => set(undefined) })]),
      ...(note ? [h('div', { class: 'bad', textContent: `✗ ${note}` })] : []),
      field('szerokość, wysokość', numInput(hs.w, (w) => set({ ...now().housing!, w }), { step: 1, min: 1 }), numInput(hs.h, (v) => set({ ...now().housing!, h: v }), { step: 1, min: 1 }),
        h('button', { textContent: 'proporcje pliku', disabled: !box, onclick: () => set({ ...now().housing!, h: sized(now().housing!.w, box) }) })),
      field('przesunięcie x, y', numInput(hs.dx, (dx) => set({ ...now().housing!, dx }), { step: 0.5 }), numInput(hs.dy, (dy) => set({ ...now().housing!, dy }), { step: 0.5 })),
      h('div', { class: 'note', textContent: 'Środek obrazu leży w środku matrycy (plus przesunięcie) i obraca się razem z nią.' }),
    ];
  }

  private editBox(index: number, g: Glow, layers: LayerInfo[]): HTMLElement {
    const now = (): Glow => this.list()[index]!;
    const put = (next: Glow, done = true): void => {
      this.update(index, next);
      this.commit(done);
    };
    const set = (patch: Partial<Glow>, done = true): void => put({ ...now(), ...patch } as Glow, done);
    const colour = h('input', { type: 'color', value: g.color.toLowerCase(), style: { width: '44px', padding: '0' } });
    colour.addEventListener('input', () => set({ color: colour.value.toUpperCase() }, false));
    colour.addEventListener('change', () => set({ color: colour.value.toUpperCase() }));
    const ctx: FormCtx = {
      now,
      put,
      point: this.point,
      setPoint: (i) => { this.point = i; },
      housing: (m) => this.housingRows(index, m),
    };
    return h('div', { class: 'box' }, [
      h('b', { textContent: nameOf(g, index) }),
      field('warstwa', selectOf(layers.map((l) => [l.id, l.label] as [string, string]), g.layer, (v) => {
        this.active = v as VecLayerId;
        put(this.toLayer(now(), v as VecLayerId));
      })),
      field('kolor', colour),
      rangeField(g.kind === 'matrix' ? 'siła lamp' : 'siła', g.strength * 100, 0, 100, '%', (v, done) => set({ strength: v / 100 }, done)),
      ...lightForm(ctx, g),
      h('div', { class: 'row' }, [h('span', { class: 'note', textContent: 'świeci (zimą i latem):' }), ...WEATHERS.map((s) => checkBox(s.label, g.styles.includes(s.id), (on) => {
        set({ styles: WEATHERS.map((x) => x.id).filter((id) => (id === s.id ? on : now().styles.includes(id))) });
      }))]),
      h('div', { class: 'row' }, [h('button', { textContent: 'ustaw te warunki dla całej warstwy', onclick: () => {
        const { styles, layer } = now();
        this.put(this.list().map((x) => (x.layer === layer ? { ...x, styles: [...styles] } : x)));
        this.edit((r) => { if (r.files?.[layer]) r.glowStyles = { ...r.glowStyles, [layer]: [...styles] }; });
        this.commit();
        this.o.status('warunki ustawione dla wszystkich świateł tej warstwy', 'ok');
      } })]),
      h('div', { class: 'row' }, [
        h('button', { textContent: 'powiel', title: 'kopia przesunięta w prawo', onclick: () => {
          this.put([...this.list(), moveGlow(copyGlow(now()), 'all', 30, 0)]);
          this.selected = this.list().length - 1;
          this.commit();
        } }),
        h('button', { textContent: 'usuń', onclick: () => { this.put(this.list().filter((_x, i) => i !== index)); this.selected = -1; this.commit(); } }),
      ]),
    ]);
  }
}

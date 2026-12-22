// The editor tab "Warstwy": every layer of the hill in one list (front on top): order, visibility, parallax, own layers,
// the default picture file and its variants for seasons and weathers, animation of files and motion of whole layers.
// Right: the picture in a style, moving when something in it moves.
import { previewBase, previewFov } from './previewView';
import { rangeField } from './glowForms';
import { cameraAt, composeFrame } from '../vector/compose';
import { NO_FIT, hillLines, layerFit, layerSize, type LayerFit, type SceneFrame } from '../vector/frame';
import { frameFrom } from '../vector/hillScene';
import { bakeVector } from '../vector/bake';
import { loadSceneMedia } from '../vector/anim/clips';
import { DEFAULT_MOTIONS, MOTION_FIELDS, MOTION_KINDS, type Motion, type MotionKind } from '../vector/anim/motion';
import { sceneFiles, styledScene } from '../vector/light/apply';
import { recolourFile } from '../vector/light/load';
import { SEASONS, WEATHERS, styleLabel, seasonOf, weatherOf, type LightStyleId, type SeasonId, type WeatherId } from '../vector/light/styles';
import {
  JUMPER, LOCKED_PARALLAX, addCrowdLayer, arenaLayers, crowdHost, crowdOf, mayHostCrowd, addCustomLayer, addLightLayer, isCustomLayer, layerIds, layerInfo, layerList, layerStack, mayCoverJumper, moveInStack, pickVariant, removeCustomLayer, usesFiles, type LayerInfo, type StackItem,
} from '../vector/layerModel';
import {
  DEFAULT_FPS, DEFAULT_PLACE, LAYER_SCALE_MIN, LEGACY_LAYERS, MAX_SPRITES, dropLegacyLayers, scaleOf, fitPlace, nativePlace, normalizeVector, placeOf, spritesOf, vectorSeed, type Clip, type LayerPlace, type LayerVariant, type Sprite, type SunCfg, type VectorRecipe,
} from '../vector/recipe';
import { glowStylesOf } from '../vector/glow';
import { buildScene } from '../vector/scene';
import { scenesToSvg } from '../vector/svgExport';
import { checkSvgLayer } from '../vector/svgLayers';
import type { VecLayerId, VecScene } from '../vector/types';
import { clear, field, h, numInput, selectOf } from './dom';
import { landscapeBox } from './landscapeBox';
import { crowdBox, newCrowdUi, reactionRuns } from './crowdBox';
import { arenaBox, newLibraryUi } from './arenaBox';
import { standsRect } from '../vector/crowd/scene';
import { normalizeAttendance } from '../audio/settings';
import type { Attendance } from '../audio/catalogue';
import type { XY } from '../vector/crowd/model';
import type { Images } from './images';
import type { LightStore } from './lightStore';
import { styleBar } from './styleBar';
import type { Model } from './state';
import type { SvgStore } from './svgStore';

export interface LayersOpts {
  model: () => Model;
  images: Images;
  svg: SvgStore;
  light: LightStore;
  dev: () => boolean;
  status: (text: string, level?: 'ok' | 'warn' | 'bad') => void;
  /** the hill's recipe changed here */
  changed: () => void;
  saveHill: () => Promise<void>;
  download: (name: string, text: string, type?: string) => void;
  /** the lights of a layer in the tab "Światła" */
  editLights: (id: VecLayerId) => void;
  /** 'arena': the tab "Za skocznią" — only the layers of the zone, the sprite library of the generator */
  mode?: 'arena';
}

const MAX_N = 8;
/** how often an animated preview is drawn, per second */
const PREVIEW_FPS = 30;

const GENERATED: readonly VecLayerId[] = ['sky', 'clouds', 'mtn-far', 'fog-far', 'ridges', 'fog-mid', 'valley', 'fog-valley', 'forest', 'ground', 'hill', 'bands', 'front'];

export const variantLabel = (v: LayerVariant): string =>
  [v.season ? SEASONS.find((s) => s.id === v.season)!.label : null, v.weather ? WEATHERS.find((w) => w.id === v.weather)!.label : null].filter(Boolean).join(' · ');

/** the name of a variant's file: <hill>-<layer>-<season>-<weather>.svg */
export const variantFileName = (hill: string, layer: string, v: Pick<LayerVariant, 'season' | 'weather'>): string =>
  `${hill}-${layer}-${[v.season, v.weather].filter(Boolean).join('-')}.svg`;

export class LayersTab {
  visible = false;
  private selected: VecLayerId = 'clouds';
  private along = 0.5;
  private whole = false;
  private playing = true;
  /** only the chosen layer is shown */
  private solo = false;
  private dragPicture = false;
  private lockScale = true;
  /** the sprite picked in the preview (of the chosen layer) */
  private sprite: number | null = null;
  private add: { season: SeasonId | ''; weather: WeatherId | '' } = { season: 'summer', weather: '' };
  private cache: { key: string; scene: VecScene; frame: SceneFrame; recipe: VectorRecipe } | null = null;
  private at = { n: 1 };
  /** where the camera of the picture stands, grid px */
  private cam = { gx: 0, gy: 0, w: 320, h: 200 };
  private readonly crowdUi = newCrowdUi();
  private readonly library = newLibraryUi();
  private loop = 0;
  private last = 0;
  private bakeMsg = '';
  private readonly canvas = h('canvas', { style: { display: 'block', margin: '0 auto', touchAction: 'none' } });
  private readonly wrap = h('div', { style: { flex: '1', minHeight: '0', overflow: 'auto', background: '#151a24', padding: '8px' } }, [this.canvas]);
  private readonly info = h('div', { class: 'note', style: { padding: '4px 10px' } });

  constructor(
    private readonly side: HTMLElement,
    view: HTMLElement,
    private readonly o: LayersOpts,
  ) {
    const slider = h('input', { type: 'range', min: '0', max: '1', step: '0.002', value: String(this.along), style: { flex: '1' } });
    slider.addEventListener('input', () => {
      this.along = Number(slider.value);
      this.draw();
    });
    const check = (label: string, on: boolean, set: (v: boolean) => void): HTMLElement =>
      h('label', { style: { width: 'auto' } }, [h('input', { type: 'checkbox', checked: on, onchange: (e: Event) => { set((e.target as HTMLInputElement).checked); this.draw(); } }), ` ${label}`]);
    view.append(
      h('div', { class: 'row', style: { padding: '4px 10px', gap: '16px' } }, [
        h('label', { style: { display: 'flex', gap: '6px', alignItems: 'center', flex: '1', width: 'auto' } }, ['kamera', slider]),
        check('animacja', this.playing, (v) => { this.playing = v; }),
        check('tylko wybrana warstwa', this.solo, (v) => { this.solo = v; }),
        check('cała skocznia', this.whole, (v) => { this.whole = v; }),
        h('button', { textContent: 'zmierz wypiek', title: 'pamięć i czas przygotowania tej skoczni w grze, w skali podglądu', onclick: () => void this.measure() }),
      ]),
      this.wrap,
      this.info,
    );
    this.mouse();
    window.addEventListener('resize', () => this.draw());
  }

  /** the layer shown when the tab opens next */
  openLayer(id: VecLayerId): void {
    this.selected = id;
  }

  show(on: boolean): void {
    this.visible = on;
    window.cancelAnimationFrame(this.loop);
    if (!on) return;
    this.cache = null;
    this.render();
    this.draw();
    this.tick(0);
  }

  reset(): void {
    this.cache = null;
    this.bakeMsg = '';
    this.dragPicture = false;
    if (this.visible) {
      this.render();
      this.draw();
    }
  }

  /** a picture arrived */
  refresh(): void {
    if (!this.visible) return;
    this.render();
    this.draw();
  }

  /** redraws while something in the picture moves */
  private tick(now: number): void {
    this.loop = window.requestAnimationFrame((t) => this.tick(t));
    if (!this.playing || now - this.last < 1000 / PREVIEW_FPS) return;
    const cc = this.cache;
    if (!cc) return;
    const crowds = !!cc.recipe.extra?.some((l) => l.crowd?.anim && l.crowd.anim.during !== 'none') || reactionRuns(this.crowdUi.reaction);
    const moves = crowds || !!cc.recipe.motion || this.o.svg.animating(Object.keys(cc.recipe.clips ?? {}).concat(this.shownFiles.filter((f) => !f.startsWith('crowd-builtin'))));
    if (!moves) return;
    this.last = now;
    this.draw();
  }
  private shownFiles: string[] = [];

  // ---- data ----
  private recipe(): VectorRecipe | null {
    const m = this.o.model();
    return m.cfg.vector ? normalizeVector(m.cfg.vector, vectorSeed(m.cfg.id)) : null;
  }

  private frame(): SceneFrame | null {
    const m = this.o.model();
    const imp = m.built?.pack.imp;
    return imp ? frameFrom(imp, m.svg, m.cfg, previewFov(), previewBase()) : null;
  }

  private scene(): NonNullable<LayersTab['cache']> | null {
    const m = this.o.model();
    const frame = this.frame();
    const recipe = this.recipe();
    if (!frame || !recipe) return null;
    // the lighting, the lights and the variants are put on afterwards
    const drawing = { ...recipe, light: undefined, glows: undefined, glowStyles: undefined, clips: undefined };
    const key = JSON.stringify([m.cfg.id, drawing, frame.input.w, frame.input.h, m.svg.length]);
    if (this.cache?.key !== key) this.cache = { key, frame, recipe, scene: buildScene(recipe, frame) };
    this.cache.recipe = recipe;
    return this.cache;
  }

  private style(): LightStyleId {
    return this.o.light.view ?? this.o.model().cfg.vector?.light?.style ?? 'day';
  }

  /** a change of the recipe: stored in the hill at once (on disk with "zapisz skocznię") */
  private edit(change: (r: VectorRecipe) => void, redraw = true): void {
    const r = this.recipe();
    if (!r) return;
    change(r);
    this.o.model().cfg.vector = JSON.parse(JSON.stringify(normalizeVector(r))) as VectorRecipe;
    this.bakeMsg = '';
    this.o.changed();
    if (redraw) {
      this.render();
      this.draw();
    }
  }

  private size(frame: SceneFrame, L: LayerInfo): { w: number; h: number } {
    return L.parallax === 1 && L.parallaxY === 1 ? { w: Math.ceil(frame.input.w), h: Math.ceil(frame.input.h) } : layerSize(frame, L.parallax, L.parallaxY);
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
    const m = this.o.model();
    const dpr = window.devicePixelRatio || 1;
    const room = { w: (this.wrap.clientWidth - 16) * dpr, h: (this.wrap.clientHeight - 16) * dpr };
    const view = this.whole ? { w: frame.input.w, h: frame.input.h } : { w: frame.fovW, h: frame.fovH };
    const n = this.whole ? Math.max(0.2, Math.min(MAX_N, room.w / view.w, room.h / view.h)) : Math.max(1, Math.min(MAX_N, Math.floor(Math.min(room.w / view.w, room.h / view.h))));
    this.at = { n };
    const lines = hillLines(frame.input);
    const x = lines.start + this.along * (lines.end - lines.start);
    const { gx, gy } = this.whole ? { gx: 0, gy: 0 } : cameraAt(x, lines.profile(x), frame.input, view);
    this.cam = { gx, gy, w: view.w, h: view.h };
    const width = Math.max(1, Math.round(view.w * n));
    const height = Math.max(1, Math.round(view.h * n));
    if (c.width !== width || c.height !== height) {
      c.width = width;
      c.height = height;
      c.style.width = `${width / dpr}px`;
      c.style.height = `${height / dpr}px`;
    }
    const light = this.o.light.lighting(recipe, this.style());
    const styled = this.o.light.scene(scene, recipe, light, this.stands());
    const time = performance.now() / 1000;
    this.shownFiles = sceneFiles(styled);
    composeFrame(c.getContext('2d')!, styled, {
      n, gx, gy,
      pngLayers: m.cfg.layers,
      grid: frame.input,
      png: (f) => this.o.images.get(f) ?? undefined,
      pics: this.o.svg.lit(recipe, light, this.shownFiles, this.playing ? time : 0),
      offset: m.cfg.profileOffset,
      ...(this.playing || reactionRuns(this.crowdUi.reaction) ? { time, reaction: this.crowdUi.reaction } : {}),
      ...(this.solo ? { hidden: (id: string) => id !== `vec-${this.selected}` } : {}),
    });
    this.drawHandles(recipe, frame);
    this.info.textContent = `styl: ${styleLabel(light.style)}${this.bakeMsg ? ` · ${this.bakeMsg}` : ''}`;
  }

  /** how full the stands are in the pictures of this tab */
  private stands(): Attendance {
    return this.crowdUi.stands ?? normalizeAttendance(this.o.model().cfg.attendance);
  }

  /** where a point of a crowd layer's places lies on the preview canvas, and back */
  private crowdView(r: VectorRecipe, frame: SceneFrame): { rect: { x: number; y: number; w: number; h: number }; to: (p: XY) => [number, number] } | null {
    const crowd = crowdOf(r, this.selected);
    if (!crowd) return null;
    const L = layerInfo(r, this.selected);
    const rect = standsRect(r, crowd, this.size(frame, L));
    const offset = this.o.model().cfg.profileOffset;
    const world = L.parallax === 1 && L.parallaxY === 1;
    const fit = this.fitOf(r, L);
    const n = this.at.n;
    const ox = (world ? (offset?.dx ?? 0) * n : Math.round(fit.ox * n)) - Math.round(L.parallax * this.cam.gx * n);
    const oy = (world ? (offset?.dy ?? 0) * n : Math.round(fit.oy * n)) - Math.round(L.parallaxY * this.cam.gy * n);
    const s = n * fit.e;
    return { rect, to: ([u, v]) => [ox + (rect.x + u * rect.w) * s, oy + (rect.y + v * rect.h) * s] };
  }

  /** the outlines of the places of the chosen crowd, with their corners */
  private drawHandles(r: VectorRecipe, frame: SceneFrame): void {
    this.drawSprites(r, frame);
    const view = this.crowdUi.handles ? this.crowdView(r, frame) : null;
    if (!view) return;
    const g = this.canvas.getContext('2d')!;
    const dpr = window.devicePixelRatio || 1;
    g.save();
    g.setTransform(1, 0, 0, 1, 0, 0);
    for (const b of crowdOf(r, this.selected)!.blocks) {
      const chosen = b.id === this.crowdUi.block;
      const pts = b.points.map(view.to);
      g.beginPath();
      pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
      if (b.kind === 'area') g.closePath();
      g.lineWidth = (chosen ? 2 : 1) * dpr;
      g.setLineDash([6 * dpr, 4 * dpr]);
      g.strokeStyle = chosen ? '#ffd23f' : 'rgba(255,210,63,0.6)';
      g.stroke();
      g.setLineDash([]);
      for (const [x, y] of pts) {
        g.beginPath();
        g.arc(x, y, (chosen ? 6 : 4) * dpr, 0, 2 * Math.PI);
        g.fillStyle = chosen ? '#ffd23f' : 'rgba(255,210,63,0.7)';
        g.fill();
        g.strokeStyle = '#1b1622';
        g.lineWidth = dpr;
        g.stroke();
      }
    }
    g.restore();
  }

  /** where a point of the chosen layer lies on the preview canvas (canvas px), and back */
  private layerView(r: VectorRecipe): { to: (x: number, y: number) => [number, number]; back: (x: number, y: number) => [number, number] } {
    const L = layerInfo(r, this.selected);
    const offset = this.o.model().cfg.profileOffset;
    const world = L.parallax === 1 && L.parallaxY === 1;
    const fit = this.fitOf(r, L);
    const n = this.at.n;
    const ox = (world ? (offset?.dx ?? 0) * n : Math.round(fit.ox * n)) - Math.round(L.parallax * this.cam.gx * n);
    const oy = (world ? (offset?.dy ?? 0) * n : Math.round(fit.oy * n)) - Math.round(L.parallaxY * this.cam.gy * n);
    const s = n * fit.e;
    return { to: (x, y) => [ox + x * s, oy + y * s], back: (x, y) => [(x - ox) / s, (y - oy) / s] };
  }

  /** how the chosen far layer lies in a view wider than its design view (frame.ts layerFit); the world layers are not moved */
  private fitOf(r: VectorRecipe, L: { parallax: number; parallaxY: number }): LayerFit {
    const frame = this.frame();
    return !frame || (L.parallax === 1 && L.parallaxY === 1) ? NO_FIT : layerFit(frame, L.parallax, L.parallaxY, r.horizon);
  }
  /** layer px per CSS px of the chosen layer in the preview */
  private perCss(): number {
    const r = this.recipe();
    const e = r ? this.fitOf(r, layerInfo(r, this.selected)).e : 1;
    return (window.devicePixelRatio || 1) / (this.at.n * e);
  }

  /** the frames of the sprites of the chosen layer; the picked one has a handle in its bottom right corner */
  private drawSprites(r: VectorRecipe, _frame: SceneFrame): void {
    const list = spritesOf(r, this.selected);
    if (!list.length) return;
    const view = this.layerView(r);
    const g = this.canvas.getContext('2d')!;
    const dpr = window.devicePixelRatio || 1;
    g.save();
    g.setTransform(1, 0, 0, 1, 0, 0);
    for (const sp of list) {
      const chosen = sp.id === this.sprite;
      const [x0, y0] = view.to(sp.x, sp.y);
      const [x1, y1] = view.to(sp.x + sp.w, sp.y + sp.h);
      g.setLineDash([5 * dpr, 4 * dpr]);
      g.lineWidth = (chosen ? 2 : 1) * dpr;
      g.strokeStyle = chosen ? '#ffd23f' : 'rgba(255,255,255,0.45)';
      g.strokeRect(x0, y0, x1 - x0, y1 - y0);
      g.setLineDash([]);
      if (chosen) {
        g.fillStyle = '#ffd23f';
        g.fillRect(x1 - 5 * dpr, y1 - 5 * dpr, 10 * dpr, 10 * dpr);
      }
    }
    g.restore();
  }

  /** the sprite of the chosen layer under the pointer (canvas px), the topmost first; `corner`: its scaling handle */
  private grabSprite(x: number, y: number): { id: number; corner: boolean } | null {
    const r = this.recipe();
    if (!r) return null;
    const list = spritesOf(r, this.selected);
    if (!list.length) return null;
    const view = this.layerView(r);
    const reach = 10 * (window.devicePixelRatio || 1);
    const picked = list.find((sp) => sp.id === this.sprite);
    if (picked) {
      const [cx, cy] = view.to(picked.x + picked.w, picked.y + picked.h);
      if (Math.hypot(cx - x, cy - y) <= reach) return { id: picked.id, corner: true };
    }
    const [lx, ly] = view.back(x, y);
    const hit = [...list].reverse().find((sp) => lx >= sp.x && lx <= sp.x + sp.w && ly >= sp.y && ly <= sp.y + sp.h);
    return hit ? { id: hit.id, corner: false } : null;
  }

  /** the corner or the whole block of the chosen crowd under the pointer (canvas px) */
  private grab(x: number, y: number): { block: number; point: number | null } | null {
    const r = this.recipe();
    const frame = this.frame();
    const view = r && frame && this.crowdUi.handles ? this.crowdView(r, frame) : null;
    if (!view) return null;
    const reach = 10 * (window.devicePixelRatio || 1);
    // the chosen block is tried first, then from the top of the list down
    const blocks = [...crowdOf(r!, this.selected)!.blocks].reverse().sort((a, b) => Number(b.id === this.crowdUi.block) - Number(a.id === this.crowdUi.block));
    for (const b of blocks) {
      const at = b.points.map(view.to);
      const point = at.findIndex(([px, py]) => Math.hypot(px - x, py - y) <= reach);
      if (point >= 0) return { block: b.id, point };
    }
    for (const b of blocks) {
      const at = b.points.map(view.to);
      if (b.kind === 'line' ? nearSegment(x, y, at[0]!, at[1]!) <= reach : inside(x, y, at)) return { block: b.id, point: null };
    }
    return null;
  }

  /** bakes the hill as the game would, at the scale of the preview, and says what it costs */
  private async measure(): Promise<void> {
    const cc = this.scene();
    if (!cc) return;
    this.bakeMsg = 'mierzę…';
    this.draw();
    const light = this.o.light.lighting(cc.recipe, this.style());
    const styled = styledScene(cc.scene, cc.recipe, light, this.stands());
    const media = await loadSceneMedia(sceneFiles(styled), cc.recipe, import.meta.env.BASE_URL, (f) => this.o.svg.texts.get(f), (f, t) => recolourFile(cc.recipe, light, f, t));
    const n = Math.max(1, Math.round(this.at.n));
    const { stats } = bakeVector(styled, n, undefined, (f) => media.pics.get(f), media.clips);
    this.bakeMsg = `wypiek N = ${n}: ${stats.ms.toFixed(0)} ms, ${(stats.bytes / 1048576).toFixed(0)} MB (z tego animacje ${(stats.animBytes / 1048576).toFixed(0)} MB, ${stats.frames} klatek; ruszający się kibice ${(stats.crowdBytes / 1048576).toFixed(1)} MB, ${stats.crowdGroups} grup)${[...media.notes, ...stats.notes].map((t) => ` · ${t}`).join('')}`;
    this.draw();
  }

  /** dragging the places of a crowd, the picture of the chosen layer or the sun */
  private mouse(): void {
    const c = this.canvas;
    let drag: { x: number; y: number; place: LayerPlace; sun: SunCfg | null } | null = null;
    let crowdDrag: { x: number; y: number; block: number; point: number | null; points: XY[] } | null = null;
    let spriteDrag: { x: number; y: number; id: number; scale: boolean; at: Sprite } | null = null;
    c.addEventListener('pointerdown', (e) => {
      const r = this.recipe();
      const box = c.getBoundingClientRect();
      const grabbed = r ? this.grabSprite(((e.clientX - box.left) * c.width) / box.width, ((e.clientY - box.top) * c.height) / box.height) : null;
      if (r && grabbed) {
        spriteDrag = { x: e.clientX, y: e.clientY, id: grabbed.id, scale: grabbed.corner, at: { ...spritesOf(r, this.selected).find((s) => s.id === grabbed.id)! } };
        this.sprite = grabbed.id;
        this.draw();
        c.setPointerCapture(e.pointerId);
        return;
      }
      const hit = r ? this.grab(((e.clientX - box.left) * c.width) / box.width, ((e.clientY - box.top) * c.height) / box.height) : null;
      if (r && hit) {
        const b = crowdOf(r, this.selected)!.blocks.find((x) => x.id === hit.block)!;
        crowdDrag = { x: e.clientX, y: e.clientY, block: hit.block, point: hit.point, points: b.points.map(([u, v]) => [u, v] as XY) };
        this.crowdUi.block = hit.block;
        this.draw();
        c.setPointerCapture(e.pointerId);
        return;
      }
      if (!r || !this.dragPicture) return;
      const sun = r.extra?.find((l) => l.id === this.selected)?.sun ?? null;
      drag = { x: e.clientX, y: e.clientY, place: { ...placeOf(r, this.selected) }, sun: sun ? { ...sun } : null };
      c.setPointerCapture(e.pointerId);
    });
    c.addEventListener('pointermove', (e) => {
      if (spriteDrag) {
        const k = this.perCss();
        const d = spriteDrag;
        const dx = (e.clientX - d.x) * k;
        const dy = (e.clientY - d.y) * k;
        const w = Math.max(4, d.at.w + dx);
        this.edit((x) => {
          x.sprites = x.sprites?.map((s) => (s.id !== d.id ? s : d.scale ? { ...s, w, h: (w * d.at.h) / d.at.w } : { ...s, x: Math.round(d.at.x + dx), y: Math.round(d.at.y + dy) }));
        }, false);
        this.draw();
        return;
      }
      if (crowdDrag) {
        const r = this.recipe();
        const frame = this.frame();
        const view = r && frame ? this.crowdView(r, frame) : null;
        if (!view) return;
        const k = this.perCss();
        const du = ((e.clientX - crowdDrag.x) * k) / view.rect.w;
        const dv = ((e.clientY - crowdDrag.y) * k) / view.rect.h;
        const d = crowdDrag;
        this.edit((x) => {
          const b = crowdOf(x, this.selected)?.blocks.find((q) => q.id === d.block);
          if (b) b.points = d.points.map(([u, v], i) => (d.point === null || d.point === i ? [u + du, v + dv] : [u, v]));
        }, false);
        this.draw();
        return;
      }
      if (!drag) return;
      const k = this.perCss(); // layer px per CSS px
      const dx = Math.round((e.clientX - drag.x) * k);
      const dy = Math.round((e.clientY - drag.y) * k);
      const d = drag;
      this.edit((r) => {
        if (d.sun && !r.files?.[this.selected]) this.setSun(r, { ...d.sun, x: d.sun.x + dx, y: d.sun.y + dy });
        else r.place = { ...r.place, [this.selected]: { ...d.place, x: d.place.x + dx, y: d.place.y + dy } };
      }, false);
      this.draw();
    });
    const end = (): void => {
      if (!drag && !crowdDrag && !spriteDrag) return;
      spriteDrag = null;
      drag = null;
      crowdDrag = null;
      this.render();
    };
    c.addEventListener('pointerup', end);
    c.addEventListener('pointercancel', end);
  }

  private setSun(r: VectorRecipe, sun: SunCfg | undefined): void {
    r.extra = r.extra?.map((l) => (l.id === this.selected ? { id: l.id, label: l.label, ...(sun ? { sun } : {}) } : l));
  }

  // ---- the panel ----
  render(): void {
    if (!this.visible) return;
    const b = this.side;
    const scroll = b.scrollTop;
    clear(b);
    const r = this.recipe();
    const frame = this.frame();
    if (!r || !frame) {
      b.append(h('div', { class: 'box important', textContent: 'Warstwy działają na grafice wektorowej: wczytaj skocznię z przepisem (karta „3 · Wektor skoczni”).' }));
      return;
    }
    if (!layerIds(r).includes(this.selected)) this.selected = 'clouds';
    const m = this.o.model();
    b.append(h('div', { class: 'box' }, [styleBar({ current: this.style(), label: 'podgląd', set: (id) => { this.o.light.view = id; this.render(); this.draw(); } })]));
    if (this.o.mode === 'arena') {
      this.renderArena(b, r, frame);
      b.scrollTop = scroll;
      return;
    }
    if (r.mode !== 'manual') {
      b.append(h('div', { class: 'box important' }, [
        h('div', { class: 'warn', textContent: 'Skocznia jest w trybie automatycznym: pliki SVG warstw wbudowanych są pomijane (własne warstwy działają zawsze).' }),
        h('div', { class: 'row' }, [h('button', { textContent: 'włącz pliki SVG (tryb ręczny)', onclick: () => this.edit((x) => { x.mode = 'manual'; }) })]),
      ]));
    }
    b.append(this.listBox(r), this.layerBox(r, frame, layerInfo(r, this.selected)), landscapeBox(r, (change) => this.edit(change)));
    b.append(h('div', { class: 'box important' }, [
      h('div', { class: 'row' }, [h('button', { textContent: 'zapisz skocznię', disabled: !this.o.dev() || !m.built, onclick: () => void this.o.saveHill().then(() => this.o.status(`zapisano ${m.cfg.id}`, 'ok')) })]),
      h('div', { class: 'note', textContent: 'Układ warstw jest częścią skoczni (pole vector). Pliki SVG trafiają do public/assets/svg/hills/ od razu po wgraniu.' }),
    ]));
    b.scrollTop = scroll;
  }

  /** the panel of the tab "Za skocznią" */
  private renderArena(b: HTMLElement, r: VectorRecipe, frame: SceneFrame): void {
    const m = this.o.model();
    const zone = arenaLayers(r);
    if (zone.length && !zone.includes(this.selected)) this.selected = zone.find((id) => spritesOf(r, id).length) ?? zone[0]!;
    const redraw = (): void => {
      this.render();
      this.draw();
    };
    b.append(...arenaBox({
      r,
      hill: m.cfg.id,
      selected: this.selected,
      sprite: this.sprite,
      // (also called inside an edit: the panel is drawn again once the change is in)
      select: (id) => { this.selected = id; this.sprite = null; queueMicrotask(redraw); },
      pick: (id) => { this.sprite = id; queueMicrotask(redraw); },
      edit: (change) => this.edit(change),
      upload: (name, text, overwrite) => this.upload(name, text, undefined, overwrite),
      size: (f) => this.o.svg.size(f),
      preview: (f) => this.o.svg.preview(f),
      centre: (id) => {
        const L = layerInfo(r, id);
        return { x: L.parallax * this.cam.gx + this.cam.w / 2, y: L.parallaxY * this.cam.gy + this.cam.h * 0.62 };
      },
      status: this.o.status,
    }, this.library, redraw));
    const L = layerInfo(r, this.selected);
    if (zone.includes(this.selected) && crowdOf(r, this.selected)) b.append(h('div', { class: 'box' }, [h('b', { textContent: L.label }), this.crowdPanel(r, L, this.size(frame, L))]));
    b.append(h('div', { class: 'box important' }, [
      h('div', { class: 'row' }, [h('button', { textContent: 'zapisz skocznię', disabled: !this.o.dev() || !m.built, onclick: () => void this.o.saveHill().then(() => this.o.status(`zapisano ${m.cfg.id}`, 'ok')) })]),
      h('div', { class: 'note', textContent: 'Układ strefy jest częścią skoczni (pole vector). Pliki sprite\'ów są w public/assets/sprites/; podmieniony tam plik (ta sama nazwa) gra pokaże sama.' }),
    ]));
  }

  private listBox(r: VectorRecipe): HTMLElement {
    const style = this.style();
    const list = layerList(r).slice().reverse();
    let dragged: StackItem | null = null;
    /** moves a layer or the jumper to the place `to` of the stack, unless that would put the hill or the background in front */
    const place = (item: StackItem, to: (stack: StackItem[]) => number): void => {
      let ok = true;
      this.edit((x) => { ok = moveInStack(x, item, to(layerStack(x))); });
      if (!ok) this.o.status('Przed skoczkiem mogą stać tylko własne warstwy, warstwy świateł i „Przedni plan”: skocznia i tło zostają za nim.', 'warn');
    };
    const step = (item: StackItem, by: number): void => place(item, (s) => s.indexOf(item) + by);
    const dragTarget = (row: HTMLElement, item: StackItem): void => {
      row.addEventListener('dragstart', (e) => {
        dragged = item;
        e.dataTransfer?.setData('text/plain', item);
      });
      row.addEventListener('dragover', (e) => e.preventDefault());
      row.addEventListener('drop', (e) => {
        e.preventDefault();
        const from = (e.dataTransfer?.getData('text/plain') || dragged) as StackItem | null;
        if (from && from !== item) place(from, () => layerStack(this.recipe()!).indexOf(item));
      });
    };
    const rows = list.map((L) => {
      const v = pickVariant(r, L.id, style);
      const badges = [
        usesFiles(r, L.id) && r.files?.[L.id] ? 'plik' : '',
        r.variants?.[L.id]?.length ? `warianty ${r.variants[L.id]!.length}` : '',
        v ? (v.file ? `teraz: ${variantLabel(v)}` : 'teraz ukryta') : '',
        r.motion?.[L.id] ? 'ruch' : '',
        L.light ? `światła ${r.glows?.filter((g) => g.layer === L.id).length ?? 0}` : '',
        L.crowd ? `kibice: miejsca ${crowdOf(r, L.id)!.blocks.length}` : '',
        L.parallax !== L.base.parallax || L.parallaxY !== L.base.parallaxY ? `paralaksa ${L.parallax} / ${L.parallaxY}` : '',
      ].filter(Boolean).join(' · ');
      const row = h('div', { class: `layerRow${L.id === this.selected ? ' on' : ''}`, draggable: true }, [
        h('input', { type: 'checkbox', title: 'widoczna', checked: r.layers?.[L.id] !== false, onchange: (e: Event) => this.edit((x) => {
          const layers = { ...x.layers };
          if ((e.target as HTMLInputElement).checked) delete layers[L.id];
          else layers[L.id] = false;
          if (Object.keys(layers).length) x.layers = layers;
          else delete x.layers;
        }) }),
        h('button', { class: 'name', textContent: L.label, onclick: () => { this.selected = L.id; this.render(); this.draw(); } }),
        h('span', { class: 'note', textContent: badges }),
        h('button', { textContent: '▲', title: 'bliżej widza', onclick: () => step(L.id, 1) }),
        h('button', { textContent: '▼', title: 'dalej od widza', onclick: () => step(L.id, -1) }),
      ]);
      dragTarget(row, L.id);
      return row;
    });
    const jumper = h('div', { class: 'layerRow jumperRow', draggable: true, title: 'warstwy nad tym wierszem są przed skoczkiem i mogą go zasłaniać', style: { borderTop: '2px solid #ffd23f', borderBottom: '2px solid #ffd23f' } }, [
      h('b', { textContent: '— skoczek —', style: { flex: '1', textAlign: 'center', color: '#ffd23f', cursor: 'grab' } }),
      h('button', { textContent: '▲', title: 'skoczek bliżej widza', onclick: () => step(JUMPER, 1) }),
      h('button', { textContent: '▼', title: 'skoczek dalej od widza: więcej warstw przed nim', onclick: () => step(JUMPER, -1) }),
    ]);
    dragTarget(jumper, JUMPER);
    rows.splice(layerStack(r).slice().reverse().indexOf(JUMPER), 0, jumper);
    const front = list.filter((L) => L.ahead);
    return h('div', { class: 'box' }, [
      h('b', { textContent: 'Warstwy (u góry najbliżej widza)' }),
      h('div', { class: 'row' }, [
        h('button', { textContent: '+ warstwa', onclick: () => this.edit((x) => { this.selected = addCustomLayer(x, `Moja warstwa ${(x.extra?.length ?? 0) + 1}`, this.selected); }) }),
        h('button', { textContent: '+ warstwa świateł', title: 'warstwa na snopy, reflektory i lampy (karta „10 · Światła”)', onclick: () => this.edit((x) => { this.selected = addLightLayer(x, `Światła ${(x.extra?.filter((l) => l.lights).length ?? 0) + 1}`, this.selected); }) }),
        h('button', { textContent: '+ słońce', title: 'własna warstwa z pulsującą poświatą', onclick: () => this.addSun() }),
        h('button', { textContent: '+ kibice', title: 'kibice na trybunach: na warstwie „Teren za skocznią”, a gdy zaznaczona jest twoja warstwa z plikiem, to na niej; staje tuż przed trybunami', onclick: () => this.addCrowd() }),
        ...(r.order || r.ahead ? [h('button', { textContent: 'domyślna kolejność', onclick: () => this.edit((x) => { delete x.order; delete x.ahead; }) })] : []),
        ...(LEGACY_LAYERS.some((id) => r.layers?.[id] !== false) || r.trees !== 0 ? [h('button', { textContent: 'wyłącz stare warstwy', title: `stare plany sprzed generatorów (${LEGACY_LAYERS.map((id) => layerInfo(r, id).label).join(', ')}) i choinki przedniego planu; zostają w przepisie, można je włączyć z powrotem`, onclick: () => this.edit(dropLegacyLayers) })] : []),
      ]),
      h('div', { class: 'layerList' }, rows),
      h('div', { class: 'note', textContent: 'Nowa warstwa staje tuż przed zaznaczoną. Kolejność zmieniasz strzałkami albo przeciągając wiersz. Warstwy nad „— skoczek —” zasłaniają skoczka i padający śnieg; mogą tam stać własne warstwy, warstwy świateł i „Przedni plan”.' }),
      ...(front.length ? [h('div', { class: 'warn', textContent: `Przed skoczkiem: ${front.map((L) => L.label).join(', ')}. Ile go zasłaniają, pokazuje „13 · Podgląd i skok testowy” → „Skok testowy” → „Zasłanianie skoczka”.` })] : []),
    ]);
  }

  /** a crowd on the chosen own layer when it has a picture, else on the stands layer */
  private addCrowd(): void {
    this.edit((x) => {
      const host = isCustomLayer(this.selected) && x.files?.[this.selected] && mayHostCrowd(x, this.selected) ? this.selected : 'stadium';
      this.selected = addCrowdLayer(x, `Kibice ${(x.extra?.filter((l) => l.crowd).length ?? 0) + 1}`, host);
    });
    // with empty stands in the hill the new crowd would be invisible while it is being placed
    if (normalizeAttendance(this.o.model().cfg.attendance) === 'empty' && !this.crowdUi.stands) {
      this.crowdUi.stands = 'full';
      this.render();
      this.draw();
    }
  }

  /** a ready-made sun: an own layer far away, right above the sky, with a slow pulse, off at night */
  private addSun(): void {
    const frame = this.frame();
    if (!frame) return;
    this.edit((x) => {
      const id = addCustomLayer(x, 'Słońce', 'sky');
      const size = layerSize(frame, 0.02, 0.01);
      x.extra = x.extra!.map((l) => (l.id === id ? { ...l, sun: { x: Math.round(size.w * 0.7), y: Math.round(frame.fovH * 0.22), r: 60, color: '#FFE7A8' } } : l));
      x.parallax = { ...x.parallax, [id]: { x: 0.02, y: 0.01 } };
      x.motion = { ...x.motion, [id]: { kind: 'pulse', min: 0.75, period: 6 } };
      x.variants = { ...x.variants, [id]: [{ weather: 'night' }, { weather: 'overcast' }, { weather: 'fog' }] };
      this.selected = id;
    });
  }

  private layerBox(r: VectorRecipe, frame: SceneFrame, L: LayerInfo): HTMLElement {
    const m = this.o.model();
    const size = this.size(frame, L);
    const file = r.files?.[L.id];
    const sun = r.extra?.find((l) => l.id === L.id)?.sun;
    const lights = r.glows?.filter((g) => g.layer === L.id).length ?? 0;
    const box = h('div', { class: 'box' }, [
      h('b', { textContent: L.label }),
      h('div', { class: 'note', textContent: `${L.id} · rozmiar ${size.w}×${size.h} px · ${L.ahead ? 'przed skoczkiem' : mayCoverJumper(r, L.id) ? 'za skoczkiem' : 'zawsze za skoczkiem'}` }),
    ]);
    if (L.custom) {
      const name = h('input', { type: 'text', value: L.label, style: { width: '220px' } });
      name.addEventListener('change', () => this.edit((x) => { x.extra = x.extra!.map((l) => (l.id === L.id ? { ...l, label: name.value } : l)); }));
      box.append(field('nazwa', name, h('button', { textContent: lights ? `usuń warstwę (i światła: ${lights})` : 'usuń warstwę', title: 'pliki SVG zostają na dysku', onclick: () => this.edit((x) => { removeCustomLayer(x, L.id); this.selected = 'clouds'; }) })));
    }
    if (L.light) {
      box.append(
        h('div', { class: 'note', textContent: 'Warstwa świateł: rozjaśnia (tryb „screen”) wszystko, co leży pod nią. Obudowy reflektorów rysują się normalnie, tuż pod światłem.' }),
        h('div', { class: 'row' }, [h('button', { textContent: `edytuj światła (${lights})`, onclick: () => this.o.editLights(L.id) })]),
      );
    }
    // ---- a crowd has no picture, parallax or motion of its own
    const crowd = crowdOf(r, L.id);
    if (crowd) {
      box.append(h('div', { class: 'note', textContent: `Paralaksa ${L.parallax} / ${L.parallaxY} i ruch jak warstwa „${layerInfo(r, crowdHost(r, crowd)).label}”.` }), this.crowdPanel(r, L, size));
      return box;
    }
    // ---- parallax
    if (LOCKED_PARALLAX.includes(L.id)) box.append(h('div', { class: 'note', textContent: 'Paralaksa 1 / 1, bez zmian: ta warstwa musi pokrywać się z profilem.' }));
    else {
      const put = (x: number, y: number): void => this.edit((v) => { v.parallax = { ...v.parallax, [L.id]: { x, y } }; });
      box.append(
        field('paralaksa X, Y', numInput(L.parallax, (v) => put(v, L.parallaxY), { step: 0.01, min: 0, max: 2 }), numInput(L.parallaxY, (v) => put(L.parallax, v), { step: 0.01, min: 0, max: 2 }),
          h('button', { textContent: 'domyślna', disabled: L.parallax === L.base.parallax && L.parallaxY === L.base.parallaxY, onclick: () => this.edit((v) => { delete v.parallax?.[L.id]; }) })),
        h('div', { class: 'note', textContent: '0 = stoi w miejscu (daleko), 1 = rusza się ze skocznią, powyżej 1 = bliżej niż skocznia.' }),
        ...(L.light && lights ? [h('div', { class: 'note', textContent: 'Miejsca świateł są w pikselach warstwy: po zmianie paralaksy przesuną się w kadrze względem skoczni.' })] : []),
        ...(['ground', 'bands', 'front'].includes(L.id) && (L.parallax !== 1 || L.parallaxY !== 1) ? [h('div', { class: 'warn', textContent: 'Uwaga: ta warstwa jest rysowana pod profil skoczni; z inną paralaksą rozjedzie się z nim.' })] : []),
      );
    }
    // ---- the drawing scale of a far layer (recipe.scale): the panorama gets wider and higher, the hill stays 1:1
    if (L.parallax < 1 || L.parallaxY < 1) {
      const put = (pct: number, done: boolean): void => {
        this.edit((v) => {
          const s = pct / 100;
          if (s >= 1) delete v.scale?.[L.id];
          else v.scale = { ...v.scale, [L.id]: s };
        }, done);
        if (!done) this.draw();
      };
      box.append(
        rangeField('skala (dalekie)', Math.round(scaleOf(r, L.id) * 100), LAYER_SCALE_MIN * 100, 100, '%', put, 5),
        h('div', { class: 'note', textContent: 'Poniżej 100% warstwa jest rysowana mniejsza: widać szerszą i wyższą panoramę, a skocznia, skoczek i bliski teren zostają 1:1. Warstwa z generatora rysuje więcej krajobrazu; obraz SVG zostaje w swoim rozmiarze, stoi na horyzoncie, a po bokach ma lustrzane kopie.' }),
      );
    }
    box.append(this.spritesBox(r, L, size));
    // ---- the default picture
    const files = usesFiles(r, L.id);
    const base = `${m.cfg.id}-${L.id}.svg`;
    box.append(h('b', { textContent: 'Obraz domyślny' }));
    box.append(h('div', { class: 'note', textContent: files && file ? `plik ${file}` : sun ? 'poświata słońca z generatora' : GENERATED.includes(L.id) ? 'generator' : 'pusta' }));
    box.append(h('div', { class: 'row' }, [
      this.uploader(file ? 'podmień plik' : 'wgraj SVG', size, base, (x) => {
        x.files = { ...x.files, [L.id]: base };
        if (!isCustomLayer(L.id)) x.mode = 'manual';
      }),
      ...(file ? [h('a', { href: this.o.svg.url(file), target: '_blank', textContent: 'otwórz', class: 'note' }), h('button', { textContent: GENERATED.includes(L.id) ? 'wróć do generatora' : 'odłącz plik', onclick: () => this.edit((x) => { delete x.files?.[L.id]; }) })] : []),
      ...(GENERATED.includes(L.id) ? [h('button', { textContent: 'szablon SVG', title: 'pobierz to, co rysuje generator, jako SVG w rozmiarze warstwy', onclick: () => this.template(L.id, base) })] : []),
    ]));
    if (file && files) box.append(this.fileBox(r, file, size), this.placeBox(r, L.id, file, size));
    if (sun && !file) box.append(this.sunBox(sun));
    if (L.light && file) box.append(this.glowStylesBox(r, L.id));
    // ---- variants
    if (!L.light) box.append(this.variantsBox(r, L, size));
    // ---- motion
    box.append(this.motionBox(r, L.id));
    return box;
  }

  /** the sprites of a layer: pictures put on it by hand, dragged and scaled in the preview */
  private spritesBox(r: VectorRecipe, L: LayerInfo, size: { w: number; h: number }): HTMLElement {
    const list = spritesOf(r, L.id);
    const input = h('input', { type: 'file', accept: '.svg,.png,.webp,.jpg,.jpeg,image/svg+xml,image/png,image/webp,image/jpeg', multiple: true, style: { display: 'none' } });
    input.addEventListener('change', () => {
      const picked = [...(input.files ?? [])];
      input.value = '';
      void this.addSprites(picked, L, size);
    });
    const picked = list.find((s) => s.id === this.sprite);
    const rows = list.map((sp) => h('div', { class: `layerRow${sp.id === this.sprite ? ' on' : ''}` }, [
      h('img', { src: this.o.svg.preview(sp.file), style: { height: '28px', maxWidth: '48px', objectFit: 'contain', background: '#2a3142' } }),
      h('button', { class: 'name', textContent: `${sp.file.replace(/\.svg$/i, '')}`, title: `${Math.round(sp.w)}×${Math.round(sp.h)} px`, onclick: () => { this.sprite = sp.id; this.render(); this.draw(); } }),
      h('button', { textContent: '▲', title: 'przed pozostałymi sprite\'ami warstwy', onclick: () => this.moveSprite(sp.id, 1) }),
      h('button', { textContent: '▼', title: 'za pozostałymi sprite\'ami warstwy', onclick: () => this.moveSprite(sp.id, -1) }),
      h('button', { textContent: 'duplikuj', onclick: () => this.edit((x) => { this.sprite = this.copySprite(x, sp); }) }),
      h('button', { textContent: 'usuń', onclick: () => this.edit((x) => { x.sprites = x.sprites?.filter((s) => s.id !== sp.id); if (this.sprite === sp.id) this.sprite = null; }) }),
    ]));
    const native = picked ? this.o.svg.size(picked.file) : undefined;
    const put = (patch: Partial<Sprite>): void => this.edit((x) => { x.sprites = x.sprites?.map((s) => (s.id === picked?.id ? { ...s, ...patch } : s)); });
    const ratio = picked ? picked.h / picked.w : 1;
    return h('div', { class: 'col', style: { display: 'flex', flexDirection: 'column', gap: '4px' } }, [
      h('b', { textContent: `Sprite'y na warstwie (${list.length})` }),
      h('div', { class: 'note', textContent: 'Osobne obrazki (SVG lub PNG) układane ręcznie: przeciągnij w podglądzie, róg zaznaczonego skaluje. Mają paralaksę tej warstwy; rysują się nad jej własnym obrazem, ostatni na wierzchu. Pozycja jest w pikselach warstwy.' }),
      ...rows,
      h('div', { class: 'row' }, [
        h('button', { textContent: '+ dodaj sprite do warstwy', disabled: (r.sprites?.length ?? 0) >= MAX_SPRITES, onclick: () => input.click() }),
        input,
      ]),
      ...(picked ? [
        field('położenie x, y', numInput(Math.round(picked.x), (v) => put({ x: v }), { step: 1 }), numInput(Math.round(picked.y), (v) => put({ y: v }), { step: 1 })),
        field('szerokość, px', numInput(Math.round(picked.w), (v) => put({ w: Math.max(1, v), h: Math.max(1, v) * ratio }), { step: 1, min: 1 }),
          ...(native ? [numInput(Math.round((picked.w / native.w) * 100), (v) => put({ w: Math.max(1, (native.w * v) / 100), h: Math.max(1, (native.w * v * ratio) / 100) }), { step: 5, min: 1 }), h('span', { class: 'note', textContent: '% pliku' })] : [])),
        h('div', { class: 'note', textContent: `${Math.round(picked.w)}×${Math.round(picked.h)} px${native ? ` · plik ${Math.round(native.w)}×${Math.round(native.h)}` : ''} · warstwa ${size.w}×${size.h} px` }),
      ] : []),
    ]);
  }

  private copySprite(x: VectorRecipe, sp: Sprite): number {
    const id = Math.max(-1, ...(x.sprites ?? []).map((s) => s.id)) + 1;
    x.sprites = [...(x.sprites ?? []), { ...sp, id, x: sp.x + 12, y: sp.y }];
    return id;
  }

  /** a sprite one place in front of or behind its neighbours on the same layer */
  private moveSprite(id: number, by: 1 | -1): void {
    this.edit((x) => {
      const all = [...(x.sprites ?? [])];
      const i = all.findIndex((s) => s.id === id);
      const same = all.map((s, k) => [s, k] as const).filter(([s]) => s.layer === all[i]?.layer).map(([, k]) => k);
      const at = same.indexOf(i);
      const to = same[at + by];
      if (i < 0 || to === undefined) return;
      [all[i], all[to]] = [all[to]!, all[i]!];
      x.sprites = all;
    });
  }

  /** puts the files on the layer as sprites in the middle of the preview: an SVG as it is, a picture wrapped in an SVG */
  private async addSprites(files: File[], L: LayerInfo, size: { w: number; h: number }): Promise<void> {
    const m = this.o.model();
    for (const f of files) {
      let text: string;
      try {
        text = /\.svg$/i.test(f.name) || f.type === 'image/svg+xml' ? await f.text() : await rasterToSvg(f);
      } catch (e) {
        this.o.status(`${f.name}: nie da się odczytać obrazka (${String(e instanceof Error ? e.message : e)})`, 'bad');
        continue;
      }
      const slug = f.name.replace(/\.[^.]*$/, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 30) || 'sprite';
      const taken = new Set([...(this.recipe()?.sprites ?? []).map((s) => s.file), ...this.o.svg.texts.keys()]);
      let name = `${m.cfg.id}-sprite-${slug}.svg`;
      for (let k = 2; taken.has(name); k++) name = `${m.cfg.id}-sprite-${slug}-${k}.svg`;
      const native = checkSvgLayer(text).size;
      if (!native || !(await this.upload(name, text, undefined))) continue;
      // at its own size, but not taller than a third of the layer; in the middle of what the preview shows
      const k = Math.min(1, (size.h / 3) / native.h);
      const w = Math.max(1, native.w * k);
      const hh = Math.max(1, native.h * k);
      this.edit((x) => {
        const id = Math.max(-1, ...(x.sprites ?? []).map((s) => s.id)) + 1;
        x.sprites = [...(x.sprites ?? []), { id, layer: L.id, file: name, x: Math.round(L.parallax * this.cam.gx + this.cam.w / 2 - w / 2), y: Math.round(L.parallaxY * this.cam.gy + this.cam.h / 2 - hh / 2), w, h: hh }];
        this.sprite = id;
      });
    }
  }

  private crowdPanel(r: VectorRecipe, L: LayerInfo, size: { w: number; h: number }): HTMLElement {
    const m = this.o.model();
    const redraw = (): void => {
      this.render();
      this.draw();
    };
    return crowdBox({
      r,
      id: L.id,
      size,
      hill: m.cfg.id,
      attendance: normalizeAttendance(m.cfg.attendance),
      setAttendance: (v) => {
        if (v === 'empty') delete m.cfg.attendance;
        else m.cfg.attendance = v;
        this.o.changed();
        redraw();
      },
      style: this.style(),
      ui: this.crowdUi,
      edit: (change) => this.edit((x) => {
        const c = crowdOf(x, L.id);
        if (c) change(c);
      }),
      redraw,
      upload: (name, text) => this.upload(name, text, undefined),
      url: (f) => this.o.svg.preview(f),
      centre: () => ({ x: L.parallax * this.cam.gx + this.cam.w / 2, y: L.parallaxY * this.cam.gy + this.cam.h / 2 }),
      status: this.o.status,
    });
  }

  private uploader(label: string, size: { w: number; h: number } | undefined, name: string, use: (r: VectorRecipe) => void): HTMLElement {
    const input = h('input', { type: 'file', accept: '.svg,image/svg+xml', style: { display: 'none' } });
    input.addEventListener('change', async () => {
      const f = input.files?.[0];
      input.value = '';
      if (f && (await this.upload(name, await f.text(), size))) this.edit(use);
    });
    return h('span', {}, [h('button', { textContent: label, onclick: () => input.click() }), input]);
  }

  private async upload(name: string, text: string, size: { w: number; h: number } | undefined, overwrite = false): Promise<boolean> {
    const res = await this.o.svg.put(name, text, size, this.o.dev(), overwrite);
    if (!res.check.ok) {
      this.o.status(`SVG odrzucony: ${res.check.errors.join(', ')}`, 'bad');
      return false;
    }
    const warn = [...res.check.warnings, ...(res.error ? [`nie zapisano na dysk: ${res.error}`] : []), ...(!this.o.dev() ? ['bez serwera dev plik jest tylko w edytorze'] : [])];
    this.o.status(`${name}: ${res.saved ? (name.startsWith('sprite.') ? 'jest w public/assets/sprites' : 'zapisano w public/assets/svg/hills') : 'wczytano'}${warn.length ? ` · ${warn.join(' · ')}` : ''}`, warn.length ? 'warn' : 'ok');
    return true;
  }

  /** the animation of one picture file */
  private fileBox(r: VectorRecipe, file: string, size: { w: number; h: number }): HTMLElement {
    const clip: Clip = r.clips?.[file] ?? {};
    const info = this.o.svg.info(file);
    const note = this.o.svg.note(file);
    const set = (patch: Partial<Clip>): void => this.edit((x) => {
      const next = { ...x.clips?.[file], ...patch };
      for (const k of Object.keys(next) as (keyof Clip)[]) if (next[k] === undefined) delete next[k];
      x.clips = { ...x.clips, [file]: next };
      if (!Object.keys(next).length) delete x.clips[file];
    });
    const anim = info?.anim;
    const animated = !!anim && anim.kind !== 'none';
    const frames = clip.frames ?? [];
    const moving = info?.moving;
    const more = h('input', { type: 'file', accept: '.svg,image/svg+xml', multiple: true, style: { display: 'none' } });
    more.addEventListener('change', async () => {
      const list = [...(more.files ?? [])].sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
      more.value = '';
      const names: string[] = [];
      for (const f of list) {
        let i = frames.length + names.length + 2;
        const name = file.replace(/\.svg$/i, `-k${i}.svg`);
        if (await this.upload(name, await f.text(), size)) names.push(name);
        i++;
      }
      if (names.length) set({ frames: [...frames, ...names] });
    });
    const box = h('div', { class: 'col', style: { display: 'flex', flexDirection: 'column', gap: '4px' } }, [
      h('div', { class: 'note', textContent: !info ? 'czytam plik…' : animated ? `animowany SVG (${anim.kind === 'both' ? 'SMIL i CSS' : anim.kind.toUpperCase()}), pętla z pliku: ${anim.duration || '?'} s` : frames.length ? `klatki z plików: ${frames.length + 1}` : 'obraz nieruchomy' }),
      ...(note ? [h('div', { class: 'bad', textContent: `✗ ${note}` })] : []),
      ...(animated && !frames.length ? anim.problems.map((p) => h('div', { class: 'warn', textContent: `⚠ ${p}` })) : []),
      ...(moving ? [h('div', { class: 'ok', textContent: `gra pokaże ${moving.count} klatek, ${Math.round(moving.fps * 10) / 10} na sekundę` })] : []),
    ]);
    if (animated || frames.length) {
      box.append(
        field('klatek na sekundę', numInput(clip.fps ?? DEFAULT_FPS, (v) => set({ fps: v }), { step: 1, min: 0.5, max: 30 }),
          h('label', { style: { width: 'auto' } }, [h('input', { type: 'checkbox', checked: !!clip.still, onchange: (e: Event) => set({ still: (e.target as HTMLInputElement).checked || undefined }) }), ' zatrzymaj (tylko pierwsza chwila)'])),
      );
      if (animated && !frames.length) {
        box.append(field('długość pętli, s', numInput(clip.duration ?? anim.duration, (v) => set({ duration: v }), { step: 0.1, min: 0.1, max: 60 }),
          h('button', { textContent: 'z pliku', disabled: clip.duration === undefined, onclick: () => set({ duration: undefined }) })));
      }
    }
    box.append(h('div', { class: 'row' }, [
      h('button', { textContent: '+ dalsze klatki z plików', title: 'wybierz kilka plików naraz; kolejność według nazw', onclick: () => more.click() }),
      more,
      ...(frames.length ? [h('button', { textContent: 'usuń dalsze klatki', onclick: () => set({ frames: undefined }) })] : []),
    ]));
    return box;
  }

  /** position and size of the layer's picture (the same for all its files) */
  private placeBox(r: VectorRecipe, id: VecLayerId, file: string, size: { w: number; h: number }): HTMLElement {
    const p = placeOf(r, id);
    const put = (next: Readonly<LayerPlace>): void => this.edit((x) => { x.place = { ...x.place, [id]: { ...next } }; });
    const pct = (v: number): number => Math.round(v * 10000) / 100;
    const scaleX = (v: number): void => {
      const sx = Math.max(0.01, v / 100);
      put({ ...p, sx, sy: this.lockScale ? p.sy * (sx / p.sx) : p.sy });
    };
    const scaleY = (v: number): void => {
      const sy = Math.max(0.01, v / 100);
      put({ ...p, sy, sx: this.lockScale ? p.sx * (sy / p.sy) : p.sx });
    };
    const vb = this.o.svg.size(file);
    return h('details', {}, [
      h('summary', { textContent: 'położenie i skala obrazu (wspólne dla wariantów)', style: { background: 'none', padding: '4px 0' } }),
      field('położenie x, y', numInput(p.x, (v) => put({ ...p, x: v }), { step: 1 }), numInput(p.y, (v) => put({ ...p, y: v }), { step: 1 }), h('span', { class: 'note', textContent: 'px warstwy' })),
      field('skala % (szer., wys.)', numInput(pct(p.sx), scaleX, { step: 1, min: 1 }), numInput(pct(p.sy), scaleY, { step: 1, min: 1 }), h('label', { style: { width: 'auto' } }, [h('input', { type: 'checkbox', checked: this.lockScale, onchange: (e: Event) => { this.lockScale = (e.target as HTMLInputElement).checked; } }), ' razem'])),
      h('div', { class: 'note', textContent: `obraz na warstwie: ${Math.round(size.w * p.sx)}×${Math.round(size.h * p.sy)} px${vb ? ` · plik (viewBox) ${Math.round(vb.w)}×${Math.round(vb.h)}` : ''} · 100% = na całą warstwę` }),
      h('div', { class: 'row' }, [
        h('button', { textContent: 'domyślnie', title: 'obraz na całą warstwę (rozciągnięty)', onclick: () => put(DEFAULT_PLACE) }),
        h('button', { textContent: 'proporcje pliku', disabled: !vb, onclick: () => vb && put(fitPlace(size, vb)) }),
        h('button', { textContent: '1:1 z pliku', title: '1 jednostka viewBox = 1 px warstwy', disabled: !vb, onclick: () => vb && put(nativePlace(size, vb)) }),
      ]),
      this.dragCheck(),
    ]);
  }

  private dragCheck(): HTMLElement {
    return h('label', { style: { width: 'auto' } }, [h('input', { type: 'checkbox', checked: this.dragPicture, onchange: (e: Event) => { this.dragPicture = (e.target as HTMLInputElement).checked; this.canvas.style.cursor = this.dragPicture ? 'move' : ''; this.render(); } }), ' przesuwaj myszą w podglądzie']);
  }

  private sunBox(sun: SunCfg): HTMLElement {
    const put = (patch: Partial<SunCfg>): void => this.edit((x) => this.setSun(x, { ...sun, ...patch }));
    const colour = h('input', { type: 'color', value: sun.color.toLowerCase(), style: { width: '44px', padding: '0' } });
    colour.addEventListener('change', () => put({ color: colour.value.toUpperCase() }));
    return h('div', { class: 'col', style: { display: 'flex', flexDirection: 'column', gap: '4px' } }, [
      field('położenie x, y', numInput(sun.x, (v) => put({ x: v }), { step: 1 }), numInput(sun.y, (v) => put({ y: v }), { step: 1 })),
      field('zasięg, px', numInput(sun.r, (v) => put({ r: v }), { step: 2, min: 4, max: 2000 })),
      field('kolor', colour),
      this.dragCheck(),
    ]);
  }

  private variantsBox(r: VectorRecipe, L: LayerInfo, size: { w: number; h: number }): HTMLElement {
    const m = this.o.model();
    const list = r.variants?.[L.id] ?? [];
    const now = pickVariant(r, L.id, this.style());
    const same = (a: LayerVariant, b: LayerVariant): boolean => a.season === b.season && a.weather === b.weather;
    const put = (x: VectorRecipe, next: LayerVariant[]): void => {
      const all: NonNullable<VectorRecipe['variants']> = { ...x.variants, [L.id]: next };
      if (!next.length) delete all[L.id];
      x.variants = all;
    };
    const rows = list.map((v) => {
      const row = h('div', { class: 'box' }, [
        h('div', { class: 'row' }, [
          h('b', { textContent: variantLabel(v) }),
          h('span', { class: 'note', textContent: v.file ?? 'warstwa ukryta' }),
          ...(now && same(now, v) ? [h('span', { class: 'ok', textContent: '← w podglądzie' })] : []),
          h('button', { textContent: 'pokaż', title: 'przełącz podgląd na te warunki', onclick: () => {
            const season = v.season ?? seasonOf(this.style());
            const weather = v.weather ?? weatherOf(this.style());
            this.o.light.view = season === 'summer' ? `summer-${weather}` : weather;
            this.render();
            this.draw();
          } }),
          h('button', { textContent: 'usuń', onclick: () => this.edit((x) => put(x, list.filter((o) => !same(o, v)))) }),
        ]),
        ...(v.file ? [h('label', { style: { width: 'auto' } }, [h('input', { type: 'checkbox', checked: !!v.asDrawn, onchange: (e: Event) => this.edit((x) => put(x, list.map((o) => (same(o, v) ? { ...o, asDrawn: (e.target as HTMLInputElement).checked || undefined } : o)))) }), ' kolory jak w pliku (nie przeliczaj dla warunków)']), this.fileBox(r, v.file, size)] : []),
      ]);
      return row;
    });
    const season = selectOf([['', 'każda pora roku'], ...SEASONS.map((s) => [s.id, s.label] as [string, string])], this.add.season, (v) => { this.add.season = v as SeasonId | ''; this.render(); });
    const weather = selectOf([['', 'każde warunki'], ...WEATHERS.map((w) => [w.id, w.label] as [string, string])], this.add.weather, (v) => { this.add.weather = v as WeatherId | ''; this.render(); });
    const when: Pick<LayerVariant, 'season' | 'weather'> = { ...(this.add.season ? { season: this.add.season } : {}), ...(this.add.weather ? { weather: this.add.weather } : {}) };
    const name = variantFileName(m.cfg.id, L.id, when);
    const empty = !this.add.season && !this.add.weather;
    const taken = list.some((v) => same(v, when));
    const addVariant = (x: VectorRecipe, v: LayerVariant): void => {
      if (v.file && !isCustomLayer(L.id)) x.mode = 'manual';
      put(x, [...list.filter((o) => !same(o, v)), v]);
    };
    return h('div', { class: 'col', style: { display: 'flex', flexDirection: 'column', gap: '4px' } }, [
      h('b', { textContent: `Warianty (${list.length})` }),
      h('div', { class: 'note', textContent: 'Inny obraz w wybranych warunkach. Wygrywa wariant z porą roku i warunkami, potem sama pora roku, potem same warunki, a na końcu obraz domyślny.' }),
      ...rows,
      h('div', { class: 'row' }, [season, weather]),
      ...(empty ? [h('div', { class: 'note', textContent: 'wybierz porę roku lub warunki' })] : [
        h('div', { class: 'row' }, [
          this.uploader(taken ? 'podmień plik wariantu' : '+ wariant z pliku', size, name, (x) => addVariant(x, { ...when, file: name, ...(when.weather ? { asDrawn: true } : {}) })),
          h('button', { textContent: '+ ukryj warstwę w tych warunkach', onclick: () => this.edit((x) => addVariant(x, { ...when })) }),
        ]),
      ]),
      ...(list.length && !usesFiles(r, L.id) ? [h('div', { class: 'warn', textContent: 'W trybie automatycznym warianty warstw wbudowanych nie działają.' })] : []),
    ]);
  }

  private motionBox(r: VectorRecipe, id: VecLayerId): HTMLElement {
    const motion = r.motion?.[id];
    const set = (next: Motion | undefined, redraw = true): void => this.edit((x) => {
      const all = { ...x.motion };
      if (next) all[id] = next;
      else delete all[id];
      x.motion = all;
    }, redraw);
    const presets: [string, VecLayerId | null, Motion][] = [
      ['chmury płyną', 'clouds', DEFAULT_MOTIONS.drift],
      ['mgła płynie', null, { kind: 'drift', speed: 1.5 }],
      ['kibice falują', 'stadium', DEFAULT_MOTIONS.wave],
    ];
    const fits = presets.filter(([, only]) => !only || only === id || isCustomLayer(id)).filter(([label]) => label !== 'mgła płynie' || id.startsWith('fog-') || isCustomLayer(id));
    return h('div', { class: 'col', style: { display: 'flex', flexDirection: 'column', gap: '4px' } }, [
      h('b', { textContent: 'Ruch całej warstwy' }),
      field('rodzaj', selectOf([['', 'bez ruchu'], ...MOTION_KINDS.map((k) => [k.id, k.label] as [string, string])], motion?.kind ?? '', (v) => set(v ? DEFAULT_MOTIONS[v as MotionKind] : undefined))),
      ...(motion ? MOTION_FIELDS[motion.kind].map((f) => field(f.label, numInput((motion as unknown as Record<string, number>)[f.key]!, (v) => set({ ...motion, [f.key]: v } as Motion), { step: f.step, min: f.min, max: f.max }))) : []),
      ...(fits.length ? [h('div', { class: 'row' }, [h('span', { class: 'note', textContent: 'gotowe:' }), ...fits.map(([label, , preset]) => h('button', { textContent: label, onclick: () => set(preset) }))])] : []),
      ...(motion?.kind === 'drift' ? [h('div', { class: 'note', textContent: 'Przesuw zapętla się na szerokości warstwy: lewy i prawy brzeg obrazu powinny do siebie pasować, inaczej widać szew.' })] : []),
      ...(motion?.kind === 'wave' ? [h('div', { class: 'note', textContent: 'Faluje cała warstwa: dla samych kibiców daj ich na osobną własną warstwę.' })] : []),
      ...(motion && id === 'hill' ? [h('div', { class: 'warn', textContent: 'Skocznia nie powinna się ruszać: skoczek jedzie po profilu, który stoi.' })] : []),
    ]);
  }

  private glowStylesBox(r: VectorRecipe, id: VecLayerId): HTMLElement {
    const on = glowStylesOf(r.glowStyles, id);
    return h('div', { class: 'col' }, [
      h('div', { class: 'row' }, [h('span', { class: 'note', textContent: 'świeci w:' }), ...WEATHERS.map((s) => h('label', { style: { width: 'auto' } }, [
        h('input', { type: 'checkbox', checked: on.includes(s.id), onchange: (e: Event) => {
          const next = WEATHERS.map((x) => x.id).filter((w) => (w === s.id ? (e.target as HTMLInputElement).checked : on.includes(w)));
          this.edit((x) => { x.glowStyles = { ...x.glowStyles, [id]: next }; });
        } }), ` ${s.label}`,
      ]))]),
      h('div', { class: 'note', textContent: 'Gra nakłada ten plik w trybie rozjaśniania: rysuj zwykłe półprzezroczyste kształty w kolorze światła. Jego kolory nie zmieniają się ze stylem.' }),
    ]);
  }

  /** the generated layer as an SVG file of exactly the layer size */
  private template(id: VecLayerId, file: string): void {
    const frame = this.frame();
    const r = this.recipe();
    if (!frame || !r) return;
    const auto = { ...r };
    delete auto.mode;
    const L = layerInfo(r, id);
    const layer = buildScene(auto, frame, [id]).layers[0] ?? { id, parallax: L.parallax, parallaxY: L.parallaxY, z: L.z, ...this.size(frame, L), shapes: [] };
    const svg = scenesToSvg([layer], { w: layer.w, h: layer.h, note: `SJ2027 · ${this.o.model().cfg.id} · warstwa ${id} (paralaksa ${layer.parallax} / ${layer.parallaxY}), viewBox = rozmiar warstwy w px siatki. Edytuj w Inkscape, zachowaj viewBox.` });
    this.o.download(file, svg, 'image/svg+xml');
  }
}

/** a raster picture as an SVG file that holds it (the layers only know SVG files) */
async function rasterToSvg(f: File): Promise<string> {
  const url = await new Promise<string>((ok, bad) => {
    const rd = new FileReader();
    rd.onload = () => ok(String(rd.result));
    rd.onerror = () => bad(rd.error ?? new Error('read'));
    rd.readAsDataURL(f);
  });
  const img = new Image();
  img.src = url;
  await img.decode();
  const w = img.naturalWidth;
  const hgt = img.naturalHeight;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${hgt}" width="${w}" height="${hgt}"><image width="${w}" height="${hgt}" href="${url}"/></svg>`;
}

/** is (x, y) inside the polygon? */
function inside(x: number, y: number, pts: readonly [number, number][]): boolean {
  let odd = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [ax, ay] = pts[i]!;
    const [bx, by] = pts[j]!;
    if (ay > y !== by > y && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) odd = !odd;
  }
  return odd;
}

/** how far (x, y) is from the stretch a–b */
function nearSegment(x: number, y: number, a: [number, number], b: [number, number]): number {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(x - a[0] - dx * t, y - a[1] - dy * t);
}

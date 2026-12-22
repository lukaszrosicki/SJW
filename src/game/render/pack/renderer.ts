// The game's renderer ("pack"): the hill's vector scene (src/vector) and its own PNG layers + the vector jumper,
// on the sim grid. Everything is integer: 1 grid px = N x N buffer px; a picture with art scale k has k x k px per grid px and is
// drawn with N/k (k divides N). No smoothing of the PNG layers.
import { devSearch } from '../../../devMode';
import { toMeters, toPixels, type HillDefinition, type HillProfile } from '../../../sim';
import { standardColor } from '../../../formats/pcx';
import type { Assets } from '../../assets';
import type { PackHill } from '../../pack';
import { DEFAULT_VIEW, drawOrder, newLayer, planLayer, pngFit, type PackConfig, type PackLayer, type PackViewCfg } from '../../../vector/packLayers';
import { drawSlopeOverlay, drawZoneStrokes, planSlopeOverlay, slopeCurve, zoneBands, zoneStrokes, type SlopeCurve, type SlopeItem } from './slopeOverlay';
import { PERF, estimateStatic, type LayerSize, type StaticEstimate } from './perf';
import type { JumperView } from '../../session';
import { type Camera, type FrameExtras, type HillRenderer } from '../renderer';
import { ContrastTracker, frameContrast, type ContrastSummary } from '../jumper/contrast';
import { CoverTracker, coverPhase, coveredShare, type CoverSummary } from '../jumper/coverage';
import { DEFAULT_PREFS, sameLook, serializeLook, withLook, withLookClassic, type LookPrefs } from '../jumper/look';
import { OUTLINE_COLOR, drawJumper, type Placed } from '../jumper/outline';
import { newFallMemo, planJumper, type FallMemo } from '../jumper/stage';
import { BAR_ID } from '../jumper/bar';
import type { Pivots } from '../jumper/common';
import { buildFrames } from '../jumper/sets';
import { drawPennant } from '../recordFlag';
import { setRootAttrs } from '../svgText';
import { layoutSheets, sheetSvg } from '../spriteSheet';
import { introCamera, type IntroCamera } from './introCamera';
import { fovOf, resolveView, type Fov, type ResolvedView } from './viewOptions';
import { bakeVector, type VecBake, type VecBakeStats } from '../../../vector/bake';
import { crowdStands, poseOf, type CrowdReaction } from '../../../vector/crowd/anim';
import type { Reaction } from '../../../audio/catalogue';
import { hillScene } from '../../../vector/hillScene';
import { normalizeVector } from '../../../vector/recipe';
import { normalizeAttendance } from '../../../audio/settings';
import type { Attendance } from '../../../audio/catalogue';
import { loadSceneMedia } from '../../../vector/anim/clips';
import { motionParts } from '../../../vector/anim/motion';
import { frameAt } from '../../../vector/anim/timeline';
import { sceneFiles, styledScene } from '../../../vector/light/apply';
import { cameraAt } from '../../../vector/compose';
import { lightingOf, loadLightFile, recolourFile } from '../../../vector/light/load';
import { loadStyleRules } from '../../../vector/style/rules';
import { normalizeHillLight, seasonOf, styleId, type LightFile, weatherOf, type LightStyleId, type SeasonId, type WeatherId } from '../../../vector/light/styles';

/** longest side of one picture tile, picture px (large pictures are split when loaded) */
export const TILE_PX = PERF.tilePx;
const NO_CACHE: RequestInit = { cache: 'no-store' };
/** the largest screen scale a vector scene is baked at (2560x1600 buffer): beyond it the browser stretches the picture */
export const VEC_MAX_N = 8;

export interface PackOverlay {
  /** the profile the physics uses, with the P / K / HS marks and the edge */
  profile: boolean;
  /** the landing zone lines P–K and K–HS (SJ3 colours 238 / 239) */
  zone: boolean;
}

interface Tile {
  canvas: HTMLCanvasElement;
  px: number;
  py: number;
}
interface Pic {
  /** art scale actually used */
  k: number;
  w: number;
  h: number;
  tiles: Tile[];
  /** colour of the top-left pixel (fills what the picture does not cover) */
  corner: string;
}
interface SpriteFile {
  n: number;
  w: number;
  h: number;
  pivotX: number;
  pivotY: number;
  svg: string;
  hd?: boolean;
  bottoms?: number[];
}
interface DrawnLayer {
  layer: PackLayer;
  pic: Pic;
  /** vector layers only: the motion of the whole layer, the frames of its changing parts and the groups of a crowd */
  moving?: Pick<VecBake['layers'][number], 'motion' | 'anim' | 'crowd'>;
  /** the whole layer in one small bitmap, for the camera drive */
  under?: VecBake['layers'][number]['under'];
  /** vector layers only: a light layer is laid over the picture with this blend */
  blend?: VecBake['layers'][number]['blend'];
  /** vector layers only: drawn after the jumper */
  ahead?: boolean;
}
interface Built {
  n: number;
  /** the FOV the layers were made for */
  fov: Fov;
  /** in draw order (z ascending) */
  layers: DrawnLayer[];
  sprites: (HTMLCanvasElement | undefined)[];
  /** the bake of the vector scene in use, null for a pixel-art / PNG hill */
  vector: VecBakeStats | null;
  backdrop: string | null;
}

/** what the panel shows */
export interface PackInfo {
  /** the FOV in use (with the aspect "fill" it follows the window) and the 16:10 preset it grew from */
  fov: Fov;
  base: Fov;
  n: number;
  nOptions: number[];
  /** per layer: what was loaded (size in file px) and a note when something is off */
  layers: { id: string; file: string; k: number; w: number; h: number; note: string | null }[];
  notes: string[];
  canvas: { w: number; h: number };
  /** the box the game may use (the chosen window size or the browser window, at most 2800x1200) */
  box: { w: number; h: number };
  /** the PNG files in public/assets/png (assets/png/index.json) */
  files: string[];
  /** the static weight estimate of the layers at this FOV and N */
  estimate: StaticEstimate;
  /** the vector bake (docs/16), null when the hill is drawn from PNGs only */
  vector: VecBakeStats | null;
}

/** every PNG named in assets/png/index.json (`files`, else the FRONT / BACK maps) */
export function pngFiles(idx: PngIndex | null): string[] {
  if (!idx) return [];
  if (idx.files) return [...idx.files].sort();
  const all = new Set<string>();
  for (const m of [idx.front, idx.back]) for (const v of Object.values(m)) for (const f of Object.values(v)) all.add(f);
  return [...all].sort();
}

const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v));

async function rasterize(svg: string, w: number, h: number): Promise<HTMLCanvasElement> {
  const img = new Image();
  img.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  await img.decode();
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(img, 0, 0, w, h);
  return c;
}

function tilesOf(src: CanvasImageSource, w: number, h: number): Tile[] {
  const out: Tile[] = [];
  for (let y = 0; y < h; y += TILE_PX) {
    for (let x = 0; x < w; x += TILE_PX) {
      const cw = Math.min(TILE_PX, w - x);
      const ch = Math.min(TILE_PX, h - y);
      const canvas = document.createElement('canvas');
      canvas.width = cw;
      canvas.height = ch;
      const g = canvas.getContext('2d')!;
      g.imageSmoothingEnabled = false;
      g.drawImage(src, x, y, cw, ch, 0, 0, cw, ch);
      out.push({ canvas, px: x, py: y });
    }
  }
  return out;
}

export type PngIndex = { files?: string[]; front: Record<string, Record<number, string>>; back: Record<string, Record<number, string>> };

/** frames 1–60 of ANIM.SKI are the letters of the original's small font; the game has its own */
const LAST_GLYPH = 60;

interface Box { x0: number; y0: number; x1: number; y1: number }

export class PackRenderer implements HillRenderer {
  private ctx: CanvasRenderingContext2D;
  private def: HillDefinition | null = null;
  private profile: HillProfile | null = null;
  private pack: PackHill | null = null;
  private cfg: PackConfig | null = null;
  /** the URL / panel overrides of the hill's own view settings (a key that is present wins, null = automatic N) */
  private viewOverride: Partial<PackViewCfg> = {};
  /** the panel's overrides of the hill's config (front, back, offsets, bkbright, mirror), applied when a hill loads */
  cfgTransform: (c: PackConfig) => PackConfig = (c) => c;
  private get view(): PackViewCfg {
    return { ...DEFAULT_VIEW, ...(this.pack?.config.view ?? {}), ...this.viewOverride };
  }
  private overlay: PackOverlay = { profile: false, zone: true };
  /** outfit and outline (render only) */
  private prefs: LookPrefs = DEFAULT_PREFS;
  /** test jump: measures the jumper's contrast against the background during the flight; null = off */
  private contrast: ContrastTracker | null = null;
  private contrastKey = '';
  private contrastTicks = 0;
  /** goes with the contrast tracker: how much of the jumper the layers in front of him hide */
  private cover: CoverTracker | null = null;
  private scratch: { bg: CanvasRenderingContext2D; fg: CanvasRenderingContext2D } | null = null;
  private winW = window.innerWidth;
  private winH = window.innerHeight - 40;
  /** N in use */
  private n = 1;
  /** the FOV in use (resolved from the preset and the window) */
  private fovNow: Fov = fovOf(320);
  private refovTimer: ReturnType<typeof setTimeout> | null = null;
  private built: Built | null = null;
  private spriteFiles: SpriteFile[] | null = null;
  private fileMap = new Map<number, SpriteFile>();
  private spriteCache = new Map<string, (HTMLCanvasElement | undefined)[]>();
  private images = new Map<string, Promise<HTMLImageElement>>();
  private index: PngIndex | null = null;
  private notes: string[] = [];
  private picNotes = new Map<string, string>();
  private picCache = new Map<string, Pic>();
  private vecCache: { key: string; bake: VecBake; notes: string[] } | null = null;
  /** PNGs the editor holds in memory (not saved yet): by file name */
  private custom = new Map<string, HTMLImageElement>();
  /** manual SVG layers the editor holds in memory (not on the server yet): file name → SVG text */
  svgOverride: (file: string) => string | undefined = () => undefined;
  /** how long the last load took, ms */
  lastLoadMs = 0;
  private bust = Date.now();
  /** public/palettes/light.json, read once (again after "reload files") */
  private lightFile: Promise<LightFile> | null = null;
  /** the lighting style asked for by the URL / panel; null = the hill's own */
  private lightStyle: LightStyleId | null = null;
  /** the time of day of a competition (step 4b): the hill's own season at that time; null = the hill's own style */
  private timeOfDay: WeatherId | null = null;
  /** winter or summer for the time being; null = the hill's own season */
  private seasonNow: SeasonId | null = null;
  private token = 0;
  private fallMemo: FallMemo = newFallMemo();
  private precipLevel: 0 | 1 | 2 | 3 = 0;
  /** the test jump forces how full the stands are; null = the hill's own setting */
  private stands: Attendance | null = null;
  /** how the stands are taking the last landing (screen clock) */
  private reaction: CrowdReaction | null = null;
  /** the lighting style of the picture on screen (the sound reads the season and the weather from it) */
  private styleShown: LightStyleId | null = null;
  get shownStyle(): LightStyleId {
    return this.styleShown ?? this.lightStyle ?? 'day';
  }
  /** a summer style: rain in place of the snowfall */
  private summer = false;
  /** how far a drop of rain leans, grid px over its length */
  private slant = 0;
  private flakes: { x: number; y: number; vy: number; ph: number }[] = [];
  private curveCache: { def: HillDefinition; curve: SlopeCurve } | null = null;

  constructor(
    private canvas: HTMLCanvasElement,
    private assets: Assets,
  ) {
    this.ctx = canvas.getContext('2d', { alpha: false })!;
  }

  // ---- state for the panel ----
  info(): PackInfo | null {
    if (!this.pack) return null;
    const fov = this.fovNow;
    const layers = (this.built?.layers ?? []).map(({ layer, pic }) => ({ id: layer.id, file: layer.file, k: pic.k, w: pic.w, h: pic.h, note: this.picNotes.get(layer.id) ?? null }));
    // the vector bitmaps are cut to their content: their real weight is added instead of the w × h estimate
    const sizes: LayerSize[] = layers.filter((l) => l.file !== '').map((l) => ({ id: l.id, w: l.w, h: l.h, k: l.k }));
    const estimate = estimateStatic(sizes, fov, this.n);
    const vector = this.built?.vector ?? null;
    if (vector) {
      estimate.bytes += vector.bytes;
      estimate.mb += vector.bytes / 1048576;
      estimate.tiles += vector.tiles;
      estimate.maxSide = Math.max(estimate.maxSide, vector.maxSide);
    }
    return {
      fov,
      base: fovOf(this.view.fov),
      n: this.n,
      nOptions: this.screen().options,
      layers,
      notes: this.notes,
      canvas: this.pack.imp.canvas,
      box: this.box(),
      files: pngFiles(this.index),
      estimate,
      vector,
    };
  }
  /** waits for the GPU: a 1-pixel read-back (the benchmark times frames with it) */
  flush(): void {
    this.ctx.getImageData(0, 0, 1, 1);
  }

  /** the editor holds a PNG that is not in assets/png yet (a layer file of that name uses it) */
  registerImage(file: string, img: HTMLImageElement): void {
    this.custom.set(file, img);
    for (const k of [...this.picCache.keys()]) if (k.startsWith(`${file}|`)) this.picCache.delete(k);
  }
  /** the layers as loaded, with the real decoded sizes (for the editor's estimate of a layer set not built yet) */
  imageSize(file: string): { w: number; h: number } | null {
    for (const [k, p] of this.picCache) if (k.startsWith(`${file}|`)) return { w: p.w, h: p.h };
    return null;
  }
  get precip(): 0 | 1 | 2 | 3 {
    return this.precipLevel;
  }
  get overlays(): PackOverlay {
    return this.overlay;
  }
  get currentConfig(): PackConfig | null {
    return this.cfg;
  }
  get currentView(): PackViewCfg {
    return this.view;
  }
  private vectorActive(): boolean {
    return !!this.cfg?.vector;
  }

  /**
   * The allowed scales N. A vector hill is baked at the real resolution of the screen, so they are counted in device pixels
   * (dpr = device px per CSS px); PNG hills keep CSS pixels as before.
   */
  private screen(): ResolvedView & { dpr: number } {
    const base = fovOf(this.view.fov);
    const bx = this.box();
    const mode = this.view.aspect ?? 'fill';
    const canvas = this.pack?.imp.canvas;
    // a window preset is 16:10 itself; otherwise the picture takes the shape of the whole browser window
    const aspect = this.view.win ? undefined : this.winW / Math.max(1, this.winH);
    // N is counted in the box it was counted in before the wide FOV (at most 1920x1200), so the jumper keeps his size
    if (!this.vectorActive()) return { ...resolveView({ base, box: bx, nCap: { w: 1920, h: 1200 }, wantN: this.view.n, mode, aspect, canvas }), dpr: 1 };
    const dpr = window.devicePixelRatio || 1;
    const box = { w: Math.round(bx.w * dpr), h: Math.round(bx.h * dpr) };
    const nCap = { w: Math.min(Math.round(1920 * dpr), base.w * VEC_MAX_N), h: Math.min(Math.round(1200 * dpr), base.h * VEC_MAX_N) };
    return { ...resolveView({ base, box, nCap, wantN: this.view.n, mode, aspect, canvas }), dpr };
  }

  /** the vector scene of the hill baked at N, as ordinary layers (empty without a recipe) */
  private async vectorLayers(n: number, fov: Fov): Promise<{ layers: Built['layers']; bake: VecBake | null }> {
    const pack = this.pack;
    const cfg = this.cfg;
    this.summer = false;
    this.styleShown = null;
    if (!pack || !cfg || !this.vectorActive()) return { layers: [], bake: null };
    const recipe = normalizeVector(cfg.vector);
    this.lightFile ??= loadLightFile(import.meta.env.BASE_URL, new URLSearchParams(devSearch()).get('draft') === '1');
    // the times of day of the hill's scenery style (dusk, night...) are read before the lighting is made
    if (recipe.style) await loadStyleRules(import.meta.env.BASE_URL, recipe.style);
    const own = normalizeHillLight(recipe.light)?.style ?? 'day';
    const timed = this.timeOfDay || this.seasonNow ? styleId(this.seasonNow ?? seasonOf(own), this.timeOfDay ?? weatherOf(own)) : null;
    const light = lightingOf(recipe, await this.lightFile, this.lightStyle ?? timed);
    this.summer = seasonOf(light.style) === 'summer';
    this.styleShown = light.style;
    // how full the stands are: the picture and the sound read the same setting
    const stands = recipe.scenery || recipe.extra?.some((l) => l.crowd) ? (this.stands ?? normalizeAttendance(cfg.attendance)) : 'empty';
    const key = `${pack.sig}|${JSON.stringify(cfg.vector)}|${light.key}|${stands}|${fov.w}x${fov.h}|${n}`;
    if (this.vecCache?.key !== key) {
      this.vecCache = null; // free the old bitmaps first
      // far layers keep the size they are drawn for at the 16:10 preset and are scaled up to cover a wider view (frame.ts)
      const scene = hillScene(pack.imp, pack.svg, cfg, fov, fovOf(this.view.fov));
      if (!scene) return { layers: [], bake: null };
      // the files of the layers (karta "Warstwy"), animated ones as frames, loaded before the bake
      const styled = styledScene(scene, recipe, light, stands);
      const files = sceneFiles(styled);
      const relight = (file: string, text: string): string => recolourFile(recipe, light, file, text);
      const loaded = await loadSceneMedia(files, recipe, import.meta.env.BASE_URL, this.svgOverride, relight);
      const bake = bakeVector(styled, n, undefined, (f) => loaded.pics.get(f), loaded.clips);
      this.vecCache = { key, bake, notes: [...loaded.notes.map((nt) => `warstwa SVG ${nt}`), ...bake.stats.notes] };
    }
    this.notes.push(...this.vecCache.notes);
    const bake = this.vecCache.bake;
    const layers = bake.layers.map((b) => ({
      // pictures of the scene's own coordinates: k = N, so they are drawn 1:1; the ground follows the physics profile
      // a far layer in a wider view is baked e times larger and moved by its fit (src/vector/frame.ts layerFit)
      layer: newLayer(`vec-${b.id}`, '', { k: n, z: b.z, parallaxX: b.parallax, parallaxY: b.parallaxY, ...(b.parallax === 1 && b.parallaxY === 1 ? { offsetX: pack.offset.dx, offsetY: pack.offset.dy } : b.fit ? { offsetX: b.fit.ox, offsetY: b.fit.oy } : {}) }),
      pic: { k: n, w: b.w, h: b.h, tiles: b.tiles, corner: bake.backdrop },
      ...(b.motion || b.anim || b.crowd ? { moving: { motion: b.motion, anim: b.anim, crowd: b.crowd } } : {}),
      ...(b.under ? { under: b.under } : {}),
      ...(b.blend ? { blend: b.blend } : {}),
      ...(b.ahead ? { ahead: true } : {}),
    }));
    return { layers, bake };
  }

  /** the stands answer a landing `delay` seconds from now (the moment their cheer is heard); null: a new jump, all calm */
  crowdReact(kind: Reaction | null, delay = 0): void {
    this.reaction = kind ? { kind, at: performance.now() / 1000 + delay } : null;
  }

  get lookPrefs(): LookPrefs {
    return this.prefs;
  }
  /** turns the measurements of a jump (flight contrast, what the front layers hide) on or off */
  watchContrast(on: boolean): void {
    this.contrast = on ? (this.contrast ?? new ContrastTracker()) : null;
    this.cover = on ? (this.cover ?? new CoverTracker()) : null;
  }
  /** the layers in front of the jumper that can hide him (lights only brighten) */
  private coverLayers(): DrawnLayer[] {
    return this.built?.layers.filter((l) => l.ahead && !l.blend) ?? [];
  }
  /** how much of the jumper the layers in front of him hid in the current (or last) jump, null when it is off */
  coverSummary(): CoverSummary | null {
    return this.cover?.summary(this.coverLayers().length) ?? null;
  }
  /** the measurement of the current (or last) flight, null when it is off */
  contrastSummary(): ContrastSummary | null {
    return this.contrast?.summary() ?? null;
  }
  /** outfit / outline; the sprites are rasterised again only when the outfit changes */
  async setLook(p: LookPrefs): Promise<void> {
    const again = !sameLook(p.look, this.prefs.look);
    const changed = again || p.outline !== this.prefs.outline;
    this.prefs = p;
    if (changed) {
      this.contrast?.reset();
      this.contrastKey = '';
    }
    if (again) await this.rebuild();
  }

  /** the lighting style over the hill's own (null = the hill's own); the scene is baked again at the next configure / load */
  setLightStyle(style: LightStyleId | null): void {
    this.lightStyle = style;
  }

  /** the panel's complete set of view overrides (a key that is missing falls back to the hill's own) */
  replaceView(v: Partial<PackViewCfg>): void {
    this.viewOverride = { ...v };
  }

  /** the URL / panel decided (part of) the view: it wins over the hill's saved one */
  setView(v: Partial<PackViewCfg>): void {
    this.viewOverride = { ...this.viewOverride, ...v };
  }

  /** the panel changed something: the new scene is ready when the promise resolves */
  async configure(p: { cfg?: PackConfig; view?: Partial<PackViewCfg>; overlay?: Partial<PackOverlay>; precip?: 0 | 1 | 2 | 3; light?: LightStyleId | null; time?: WeatherId | null; season?: SeasonId | null; stands?: Attendance | null; reloadFiles?: boolean }): Promise<void> {
    if (p.precip !== undefined) this.setPrecip(p.precip);
    const refilled = p.stands !== undefined && p.stands !== this.stands;
    if (p.stands !== undefined) this.stands = p.stands;
    const relit = (p.light !== undefined && p.light !== this.lightStyle) || (p.time !== undefined && p.time !== this.timeOfDay) || (p.season !== undefined && p.season !== this.seasonNow);
    if (p.light !== undefined) this.setLightStyle(p.light);
    if (p.time !== undefined) this.timeOfDay = p.time;
    if (p.season !== undefined) this.seasonNow = p.season;
    if (p.overlay) this.overlay = { ...this.overlay, ...p.overlay };
    let again = relit || refilled;
    if (p.cfg) {
      this.cfg = p.cfg;
      again = true;
    }
    if (p.view) {
      this.setView(p.view);
      again = true;
    }
    if (p.reloadFiles) {
      this.bust = Date.now();
      this.images.clear();
      this.picCache.clear();
      this.vecCache = null;
      this.lightFile = null;
      this.index = null;
      again = true;
    }
    if (again) await this.rebuild();
  }

  private setPrecip(level: 0 | 1 | 2 | 3): void {
    this.precipLevel = level;
    const count = [0, 60, 160, 320][level] as number;
    let a = 0x5eed + level;
    const r = (): number => {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    this.flakes = Array.from({ length: count }, () => ({ x: r() * 640, y: r() * 400, vy: 0.35 + r() * 0.5, ph: r() * 6.28 }));
  }

  async load(def: HillDefinition, profile: HillProfile): Promise<void> {
    this.def = def;
    this.profile = profile;
    this.pack = this.assets.pack?.get(def.id) ?? null;
    if (!this.pack) throw new Error(`hill ${def.id} is not in the pack (public/hills/pack/*.json)`);
    this.cfg = this.cfgTransform(this.pack.config);
    this.fallMemo = newFallMemo();
    await this.rebuild();
  }

  private async picture(layer: PackLayer): Promise<Pic | null> {
    const key = `${layer.file}|${layer.k}|${layer.brightness}|${layer.mirror}`;
    const hit = this.picCache.get(key);
    if (hit) return hit;
    let img: HTMLImageElement;
    const mine = this.custom.get(layer.file);
    if (mine) img = mine;
    else {
      const url = `${import.meta.env.BASE_URL}assets/png/${layer.file}?v=${this.bust}`;
      let p = this.images.get(url);
      if (!p) {
        p = (async () => {
          const im = new Image();
          im.src = url;
          await im.decode();
          return im;
        })();
        this.images.set(url, p);
      }
      try {
        img = await p;
      } catch {
        this.images.delete(url);
        this.picNotes.set(layer.id, `${layer.file}: nie można wczytać`);
        return null;
      }
    }
    const w = img.naturalWidth;
    const h = img.naturalHeight;
    let src: CanvasImageSource = img;
    const bright = layer.brightness / 100;
    const k1 = layer.k;
    // the colour of the top-left pixel fills what the lowest layer does not cover
    const one = document.createElement('canvas');
    one.width = one.height = 1;
    const og = one.getContext('2d', { willReadFrequently: true })!;
    og.drawImage(img, 0, 0, 1, 1, 0, 0, 1, 1);
    const c0 = og.getImageData(0, 0, 1, 1).data;
    const ch = (v: number | undefined): number => Math.min(255, Math.round((v as number) * bright));
    const corner = `rgb(${ch(c0[0])},${ch(c0[1])},${ch(c0[2])})`;
    if (layer.mirror || bright !== 1) {
      // brightness and the mirror are applied here, never baked into the file (SJ3: SavytaPaletti / PutByte with mirror)
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      const g = c.getContext('2d', { willReadFrequently: true })!;
      g.drawImage(img, 0, 0);
      const data = g.getImageData(0, 0, w, h);
      const px = data.data;
      const wGrid = Math.round(w / k1);
      if (layer.mirror) {
        const out = new Uint8ClampedArray(px.length);
        for (let y = 0; y < h; y++) {
          for (let x = 0; x < w; x++) {
            const gx = Math.floor(x / k1);
            const sub = x - gx * k1;
            let nx = wGrid === 1024 ? 671 - gx : wGrid - 1 - gx;
            if (nx < 0) nx += wGrid;
            const di = (y * w + nx * k1 + (k1 - 1 - sub)) * 4;
            const si = (y * w + x) * 4;
            out[di] = px[si] as number;
            out[di + 1] = px[si + 1] as number;
            out[di + 2] = px[si + 2] as number;
            out[di + 3] = px[si + 3] as number;
          }
        }
        px.set(out);
      }
      if (bright !== 1) {
        for (let i = 0; i < px.length; i += 4) {
          px[i] = ch(px[i]);
          px[i + 1] = ch(px[i + 1]);
          px[i + 2] = ch(px[i + 2]);
        }
      }
      g.putImageData(data, 0, 0);
      src = c;
    }
    const pic: Pic = { k: k1, w, h, tiles: tilesOf(src, w, h), corner };
    this.picCache.set(key, pic);
    return pic;
  }

  /** the sprites of the jumper as SVG text, for the pictures in the menus */
  jumperFrames(): Promise<readonly SpriteFile[]> {
    return this.loadSpriteFiles();
  }

  private async loadSpriteFiles(): Promise<SpriteFile[]> {
    if (this.spriteFiles) return this.spriteFiles;
    const base = `${import.meta.env.BASE_URL}assets/svg/anim/`;
    const idx = (await (await fetch(`${base}index.json`, NO_CACHE)).json()) as { frames: Omit<SpriteFile, 'svg'>[] };
    // the jumper and the skis are drawn from the poses in the code; only the few frames they leave out come from the files
    const pivots: Pivots = idx.frames.reduce<{ pivotX: number; pivotY: number }[]>((out, f) => ((out[f.n] = f), out), []);
    const drawn: SpriteFile[] = buildFrames(pivots).map((f) => ({ ...f, hd: true }));
    const done = new Set(drawn.map((f) => f.n));
    const files = await Promise.all(
      idx.frames
        .filter((f) => f.n > LAST_GLYPH && !done.has(f.n))
        .map(async (f) => {
          const r = await fetch(`${base}${String(f.n).padStart(3, '0')}.svg`, NO_CACHE);
          if (!r.ok) throw new Error(`sprite ${f.n}: HTTP ${r.status}`);
          return { ...f, svg: await r.text() };
        }),
    );
    files.push(...drawn);
    this.spriteFiles = files;
    this.fileMap = new Map(files.map((f) => [f.n, f]));
    return files;
  }

  private async spritesAt(n: number): Promise<(HTMLCanvasElement | undefined)[]> {
    const look = this.prefs.look;
    const key = `${n}@${serializeLook(look)}`;
    const cached = this.spriteCache.get(key);
    if (cached) return cached;
    const files = await this.loadSpriteFiles();
    const sprites: (HTMLCanvasElement | undefined)[] = [];
    const drawn = files.filter((f) => f.hd).map((f) => ({ n: f.n, w: f.w * n, h: f.h * n, svg: withLook(f.svg, look) }));
    await Promise.all([
      ...files.filter((f) => !f.hd).map(async (f) => {
        const svg = setRootAttrs(withLookClassic(f.svg, look), { width: f.w * n, height: f.h * n });
        sprites[f.n] = await rasterize(svg, f.w * n, f.h * n);
      }),
      ...layoutSheets(drawn).map(async (sheet) => {
        const all = await rasterize(sheetSvg(sheet), sheet.w, sheet.h);
        sheet.items.forEach((it, i) => {
          const c = document.createElement('canvas');
          [c.width, c.height] = [it.w, it.h];
          c.getContext('2d')!.drawImage(all, -sheet.cells[i]!.x, -sheet.cells[i]!.y);
          sprites[it.n] = c;
        });
      }),
    ]);
    this.spriteCache.clear(); // one N at a time keeps the memory in check
    this.spriteCache.set(key, sprites);
    return sprites;
  }

  /** the profile of the hill the picture is made for */
  get loadedProfile(): HillProfile | null {
    return this.profile;
  }
  /** the spectators asked for in place of the hill's own */
  get attendance(): Attendance | null {
    return this.stands;
  }

  private building = 0;
  /** the picture on screen is the one that was asked for last */
  get ready(): boolean {
    return !!this.built && this.building === 0;
  }

  private async rebuild(): Promise<void> {
    this.building++;
    try {
      await this.make();
    } finally {
      this.building--;
    }
  }

  /** N for the current window and FOV, and the layers / sprites for it (the old set is drawn until the new one is ready) */
  private async make(): Promise<void> {
    if (!this.pack || !this.cfg) return;
    const token = ++this.token;
    const t0 = performance.now();
    const { fov, n } = this.screen();
    this.n = n;
    this.fovNow = fov;
    this.notes = [];
    this.picNotes = new Map();
    if (!this.index) {
      try {
        this.index = (await (await fetch(`${import.meta.env.BASE_URL}assets/png/index.json?v=${this.bust}`, NO_CACHE)).json()) as PngIndex;
      } catch {
        this.index = { front: {}, back: {} };
        this.notes.push('brak assets/png/index.json (serwer dev tworzy go sam)');
      }
    }
    const order = drawOrder(this.cfg.layers);
    const [pics, sprites] = await Promise.all([Promise.all(order.map((l) => this.picture(l))), this.spritesAt(n)]);
    if (token !== this.token) return;
    const layers: Built['layers'] = [];
    const grid = this.canvasGrid();
    order.forEach((layer, i) => {
      const pic = pics[i];
      // a far picture that does not cover a wider view is drawn larger (packLayers.ts pngFit); 16:10 hills are unchanged
      if (pic) layers.push({ layer: pngFit(layer, pic, n, fov, grid, layer.scale ?? 1), pic });
    });
    for (const { layer, pic } of layers) {
      if (!Number.isInteger(n / layer.k)) this.picNotes.set(layer.id, `k = ${layer.k} nie dzieli N = ${n}: piksele obrazu nie będą równe (skala ${(n / layer.k).toFixed(2)})`);
      if (Math.max(pic.w, pic.h) > PERF.imageWarnPx) this.picNotes.set(layer.id, `obraz ${pic.w}×${pic.h} px: bok > ${PERF.imageWarnPx}`);
    }
    const vec = await this.vectorLayers(n, fov);
    if (token !== this.token) return;
    // draw order of PNG and vector layers together (stable: PNG layers keep their own order)
    const all = [...vec.layers, ...layers].sort((a, b) => a.layer.z - b.layer.z);
    this.built = { n, fov, layers: all, sprites, vector: vec.bake?.stats ?? null, backdrop: vec.bake?.backdrop ?? null };
    this.lastLoadMs = performance.now() - t0;
    if (vec.bake) {
      const s = vec.bake.stats;
      console.info(`[vector] ${this.def?.id}: baked ${s.shapes} shapes into ${s.tiles} tiles (${(s.bytes / 1048576).toFixed(0)} MB, largest side ${s.maxSide} px) at N=${n} in ${s.ms.toFixed(0)} ms`);
    }
    console.info(`[pack] ${this.def?.id}: FOV ${fov.w}x${fov.h}, N=${n}, ${all.length} layers; ${this.lastLoadMs.toFixed(0)} ms`);
  }

  /** the area the game may fill: the chosen window preset, else the browser window; never more than 2800x1200 (21:9 of 1200) */
  private box(): { w: number; h: number } {
    const win = this.view.win ?? null;
    const capW = win ?? 2800;
    const capH = win ? (win * 5) / 8 : 1200;
    return { w: Math.min(this.winW, capW), h: Math.min(this.winH, capH) };
  }

  private canvasGrid(): { w: number; h: number } {
    return this.pack ? this.pack.imp.canvas : { w: 1024, h: 512 };
  }

  /** Follows the jumper (cameraAt) inside the painted canvas; metres from the take-off edge. */
  camera(view: JumperView): Camera {
    const h = this.profile;
    if (!h || !this.pack) return { x: 0, y: 0 };
    const c = this.canvasGrid();
    const { gx, gy } = cameraAt(view.x, view.y, c, this.fovNow);
    const [x, y] = toMeters(h, gx, gy);
    return { x, y };
  }

  fit(winW: number, winH: number): { width: number; height: number; hudScale: number } {
    this.winW = winW;
    this.winH = winH;
    const { fov, n, m, dpr } = this.screen(); // m: an integer, n divides nMax
    if (n !== this.n) {
      this.n = n;
      this.fovNow = fov;
      void this.rebuild();
    } else if (fov.w !== this.fovNow.w || fov.h !== this.fovNow.h) {
      // only the FOV changed (a window being dragged): the layers are made again once it rests
      this.fovNow = fov;
      if (this.refovTimer) clearTimeout(this.refovTimer);
      this.refovTimer = setTimeout(() => void this.rebuild(), 150);
    }
    const w = fov.w * n;
    const h = fov.h * n;
    this.canvas.width = w;
    this.canvas.height = h;
    // CSS size: for a vector hill one buffer px is one device px
    const cssW = (w * m) / dpr;
    const cssH = (h * m) / dpr;
    this.canvas.style.width = `${cssW}px`;
    this.canvas.style.height = `${cssH}px`;
    // the HUD is sized by the 16:10 picture this scale gives (320 HUD units across it), so a wider or taller view does not make it grow
    return { width: cssW, height: cssH, hudScale: (fovOf(this.view.fov).w * n * m) / dpr / 320 };
  }

  async stepRes(d: -1 | 1): Promise<void> {
    const opts = this.screen().options;
    const i = Math.max(0, opts.indexOf(this.n)) + d;
    this.setView({ n: opts[clamp(i, 0, opts.length - 1)] as number });
    await this.rebuild();
  }

  tick(_camera?: Camera, wind = 0): void {
    this.slant = wind * 0.03;
    const drift = wind * 0.012;
    if (this.summer) {
      // rain: fast and straight, slanted by the wind only
      for (const f of this.flakes) {
        f.y = (f.y + 7 + f.vy * 5) % 400;
        f.x = (f.x + drift * 2 + 640) % 640;
      }
      return;
    }
    for (const f of this.flakes) {
      f.y += f.vy;
      f.ph += 0.05;
      f.x += drift + Math.sin(f.ph) * 0.08;
      if (f.y >= 400) f.y -= 400;
      if (f.x < 0) f.x += 640;
      if (f.x >= 640) f.x -= 640;
    }
  }

  toggleSnow(): void {
    this.setPrecip(this.precipLevel === 0 ? 2 : 0);
  }

  /** the canvas as the driving camera sees a plane of the given depth (1 = the hill); returns what of the plane is seen */
  private place(d: IntroCamera, depth: number, W: number, H: number): Box {
    const { ctx } = this;
    const k = 1 + (d.scale - 1) * depth;
    const ax = d.tx * W;
    const ay = d.ty * H;
    ctx.setTransform(k, 0, 0, k, ax * (1 - k), ay * (1 - k));
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'medium';
    return { x0: ax * (1 - 1 / k), y0: ay * (1 - 1 / k), x1: ax + (W - ax) / k, y1: ay + (H - ay) / k };
  }

  private drawFar(drawn: DrawnLayer, d: IntroCamera, cx: number, cy: number, W: number, H: number, time: number): void {
    const { parallaxX, parallaxY } = drawn.layer;
    const seen = this.place(d, Math.max(0, Math.min(1, parallaxX, parallaxY)), W, H);
    if (drawn.under) {
      const { offX, offY, scale } = planLayer(drawn.layer, this.built!.n, cx, cy);
      const { canvas, scale: s } = drawn.under;
      this.ctx.drawImage(canvas, offX, offY, (canvas.width / s) * scale, (canvas.height / s) * scale);
    }
    this.drawPic(drawn, cx, cy, W, H, time, this.ctx, seen);
    this.ctx.setTransform(1, 0, 0, 1, 0, 0);
    this.ctx.imageSmoothingEnabled = false;
  }

  /** one picture layer: cx / cy = camera in buffer px; `seen`: the part of the plane to draw (default: the screen) */
  /** `time`: the clock of the screen, seconds (animations are picture only; the simulation never sees it) */
  private drawPic({ pic, layer, moving, blend }: DrawnLayer, cx: number, cy: number, W: number, H: number, time: number, ctx = this.ctx, seen: Box = { x0: 0, y0: 0, x1: W, y1: H }): void {
    const n = this.built!.n;
    const { offX, offY, scale: s } = planLayer(layer, n, cx, cy);
    const anim = moving?.anim;
    const tiles = anim ? pic.tiles.concat(anim.frames[frameAt({ fps: anim.fps, count: anim.frames.length }, time)]!) : pic.tiles;
    // a vector layer's picture has k = N: a layer px is N picture px
    const was = ctx.globalCompositeOperation;
    if (blend) ctx.globalCompositeOperation = blend;
    for (const part of motionParts(moving?.motion, time, pic.w / pic.k)) {
      const ox = offX + Math.round(part.dx * n);
      const oy = offY + Math.round(part.dy * n);
      const from = part.strip ? Math.round(part.strip[0] * pic.k) : 0;
      const to = part.strip ? Math.round(part.strip[1] * pic.k) : Infinity;
      if (part.alpha !== 1) ctx.globalAlpha = part.alpha;
      const put = (list: readonly Tile[], oy: number): void => {
        for (const t of list) {
          const x0 = Math.max(t.px, from, Math.floor((seen.x0 - ox) / s));
          const y0 = Math.max(t.py, Math.floor((seen.y0 - oy) / s));
          const x1 = Math.min(t.px + t.canvas.width, to, Math.ceil((seen.x1 - ox) / s));
          const y1 = Math.min(t.py + t.canvas.height, Math.ceil((seen.y1 - oy) / s));
          if (x1 > x0 && y1 > y0) ctx.drawImage(t.canvas, x0 - t.px, y0 - t.py, x1 - x0, y1 - y0, ox + x0 * s, oy + y0 * s, (x1 - x0) * s, (y1 - y0) * s);
        }
      };
      // a moving crowd: every group stands, jumps or raises its arms on its own; a whole picture px at a time. While nobody
      // moves it is one picture
      const crowd = moving?.crowd;
      const still = !crowd || (tiles.length > 0 && crowdStands(crowd.anim, time, this.reaction));
      if (still) put(tiles, oy);
      else for (const g of crowd.groups) {
        const pose = poseOf(crowd.anim, g.group, time, this.reaction);
        put(pose.up && g.up ? g.up : g.tiles, oy + Math.round(pose.dy * pic.k) * s);
      }
      ctx.globalAlpha = 1;
    }
    ctx.globalCompositeOperation = was;
  }

  draw(view: JumperView, camera: Camera, _alpha: number, extras: FrameExtras): void {
    const { ctx, built, profile } = this;
    // while the layers of a new FOV are being made, the old ones are drawn into the new canvas (what they miss is the backdrop)
    if (!built || !profile || !this.cfg || built.n !== this.n || this.canvas.width !== this.fovNow.w * built.n) return;
    const n = built.n;
    const fov = this.fovNow;
    const W = this.canvas.width;
    const H = this.canvas.height;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.imageSmoothingEnabled = false;
    const [gcx, gcy] = toPixels(profile, camera.x, camera.y);
    // the drive of the camera (introCamera.ts): every layer shrinks by its own depth, so the far ones always fill the view
    const drive = extras.zoom !== undefined && extras.zoom < 1 ? introCamera(this.canvasGrid(), fov, { x: gcx, y: gcy }, extras.zoom) : null;
    const cx = Math.round((drive ? drive.gx : gcx) * n);
    const cy = Math.round((drive ? drive.gy : gcy) * n);
    ctx.fillStyle = built.backdrop ?? built.layers[0]?.pic.corner ?? '#101820';
    ctx.fillRect(0, 0, W, H);
    // layers behind the ground (z < 0), then the precipitation, then the rest (H1: BACK, snow, FRONT)
    let snowDone = false;
    const snow = (): void => {
      snowDone = true;
      if (!this.flakes.length) return;
      const sz = Math.max(1, Math.round(n / 2));
      if (this.summer) {
        ctx.strokeStyle = 'rgba(214,230,244,0.5)';
        ctx.lineWidth = Math.max(1, n / 4);
        ctx.beginPath();
        for (let ty = 0; ty < fov.h; ty += 200) {
          for (let tx = 0; tx < fov.w; tx += 320) {
            for (const f of this.flakes) {
              const x = (tx + f.x / 2) * n;
              const y = (ty + f.y / 2) * n;
              const long = 4 + f.vy * 4;
              ctx.moveTo(x, y);
              ctx.lineTo(x + this.slant * n, y + long * n);
            }
          }
        }
        ctx.stroke();
        return;
      }
      ctx.fillStyle = 'rgba(255,255,255,0.9)';
      // the flakes live on a 640x400 field (half grid px of the 320x200 view); a larger view repeats it, so the density stays
      for (let ty = 0; ty < fov.h; ty += 200) {
        for (let tx = 0; tx < fov.w; tx += 320) {
          for (const f of this.flakes) {
            const gx = tx + Math.floor(f.x / 2);
            const gy = ty + Math.floor(f.y / 2);
            if (gx < fov.w && gy < fov.h) ctx.fillRect(gx * n, gy * n, sz, sz);
          }
        }
      }
    };
    const time = performance.now() / 1000;
    // the layers in front of the jumper come after him (and so they also cover the snow, which keeps its place)
    for (const drawn of built.layers) {
      if (drawn.ahead) continue;
      if (!snowDone && drawn.layer.z >= 0) snow();
      if (drive) this.drawFar(drawn, drive, cx, cy, W, H, time);
      else this.drawPic(drawn, cx, cy, W, H, time);
    }
    if (!snowDone) snow();
    if (drive) this.place(drive, 1, W, H);
    this.drawSlopeLines(extras, cx, cy, W, H, n);
    if (this.overlay.profile) this.drawProfile(profile, cx, cy, W, H, n);

    const sx = (gx: number): number => Math.round(gx * n) - cx;
    const sy = (gy: number): number => Math.round(gy * n) - cy;
    const byNum = this.fileMap;
    const parts: Placed[] = [];
    const put = (num: number, x: number, y: number, turn = 0): void => {
      const c = built.sprites[num];
      const f = byNum.get(num);
      if (c && f) parts.push({ c, x: sx(x) - f.pivotX * n, y: sy(y) - f.pivotY * n, ...(turn ? { turn: { by: turn, x: sx(x), y: sy(y) } } : {}) });
    };
    const plan = planJumper(view, {
      profile,
      has: (num) => !!built.sprites[num],
      bottoms: (num) => byNum.get(num)?.bottoms,
      frame: (num) => byNum.get(num),
      memo: this.fallMemo,
    });
    // the start bar belongs to the hill: no outline, and it is not part of the jumper's contrast
    for (const it of plan) {
      if (it.num !== BAR_ID) put(it.num, it.x, it.y, it.turn);
      else {
        put(it.num, it.x, it.y);
        drawJumper(ctx, parts.splice(0), 0);
      }
    }
    if (this.contrast) this.measure(view, parts);
    drawJumper(ctx, parts, this.prefs.outline);
    if (view.spit && !this.summer) {
      ctx.fillStyle = 'rgb(255,255,255)';
      ctx.fillRect(sx(view.spit.x), sy(view.spit.y), n, n);
    }
    for (const drawn of built.layers) {
      if (!drawn.ahead) continue;
      if (drive) this.drawFar(drawn, drive, cx, cy, W, H, time);
      else this.drawPic(drawn, cx, cy, W, H, time);
    }
    if (drive) {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.imageSmoothingEnabled = false;
    }
    if (this.cover) this.measureCover(view, parts, cx, cy, W, H, time);
  }

  private scratchPair(): { bg: CanvasRenderingContext2D; fg: CanvasRenderingContext2D } {
    if (!this.scratch) {
      const make = (): CanvasRenderingContext2D => document.createElement('canvas').getContext('2d', { willReadFrequently: true })!;
      this.scratch = { bg: make(), fg: make() };
    }
    return this.scratch;
  }

  /** one sample per sim tick of the flight and the landing: which pixels of the jumper lie under the front layers */
  private measureCover(view: JumperView, parts: readonly Placed[], cx: number, cy: number, W: number, H: number, time: number): void {
    const t = this.cover!;
    const at = coverPhase(view);
    if (!at || !parts.length || !t.wants(at.key, at.tick)) return;
    const layers = this.coverLayers();
    if (!layers.length) return;
    // after a fall the body and the skis lie apart: the box is around both
    const x0 = Math.min(...parts.map((p) => p.x));
    const y0 = Math.min(...parts.map((p) => p.y));
    const w = Math.max(...parts.map((p) => p.x + p.c.width)) - x0;
    const h = Math.max(...parts.map((p) => p.y + p.c.height)) - y0;
    const { bg: under, fg: jumper } = this.scratchPair();
    for (const g of [under, jumper]) {
      g.canvas.width = w;
      g.canvas.height = h;
      g.imageSmoothingEnabled = false;
    }
    for (const p of parts) jumper.drawImage(p.c, p.x - x0, p.y - y0);
    under.setTransform(1, 0, 0, 1, -x0, -y0);
    for (const drawn of layers) this.drawPic(drawn, cx, cy, W, H, time, under);
    under.setTransform(1, 0, 0, 1, 0, 0);
    const share = coveredShare(jumper.getImageData(0, 0, w, h).data, under.getImageData(0, 0, w, h).data);
    if (share !== null) t.add(at.phase, share);
  }

  /** one sample per sim tick of the flight: the background under the jumper against the jumper's own pixels */
  private measure(view: JumperView, parts: readonly Placed[]): void {
    const a = view.air;
    const t = this.contrast;
    if (!t || !a || a.height <= 0 || view.split || !parts.length) return;
    const key = `${a.ponn}:${a.ticks}`;
    if (key === this.contrastKey) return;
    // the flight counters went back: a new jump (the last result stays until then)
    const ticks = a.ponn + a.ticks;
    if (ticks < this.contrastTicks) t.reset();
    this.contrastTicks = ticks;
    this.contrastKey = key;
    const pad = this.prefs.outline;
    const x0 = Math.min(...parts.map((p) => p.x)) - pad;
    const y0 = Math.min(...parts.map((p) => p.y)) - pad;
    const w = Math.max(...parts.map((p) => p.x + p.c.width)) + pad - x0;
    const h = Math.max(...parts.map((p) => p.y + p.c.height)) + pad - y0;
    const { bg, fg } = this.scratchPair();
    for (const g of [bg, fg]) {
      g.canvas.width = w;
      g.canvas.height = h;
      g.imageSmoothingEnabled = false;
    }
    bg.drawImage(this.canvas, x0, y0, w, h, 0, 0, w, h);
    for (const p of parts) fg.drawImage(p.c, p.x - x0, p.y - y0);
    const res = frameContrast(bg.getImageData(0, 0, w, h).data, fg.getImageData(0, 0, w, h).data, w, h, pad, OUTLINE_COLOR);
    if (res) t.add(res);
  }

  /** lines on the landing slope (slopeOverlay.ts): the P–K / K–HS zone and the marks the game hands over per frame */
  private drawSlopeLines(extras: FrameExtras, cx: number, cy: number, W: number, H: number, n: number): void {
    const { def, built } = this;
    if (!def || !built) return;
    if (this.curveCache?.def !== def) this.curveCache = { def, curve: slopeCurve(def) };
    const items: SlopeItem[] = [];
    if (this.overlay.zone) {
      const css = (c: number): string => `rgb(${standardColor(c).join(',')})`;
      const p = this.pack?.config.base.p ?? (2 / 3) * def.kr;
      const colors = { toK: css(238), toHs: css(239) };
      // the hill chooses between one line and short strokes
      if (this.pack?.config.vector?.zoneStyle === 'ticks') drawZoneStrokes(this.ctx, zoneStrokes(p, def.kr, def.hs, this.curveCache.curve, colors), { n, cx, cy });
      else items.push(...zoneBands(p, def.kr, def.hs, colors));
    }
    if (extras.slopeMarks) items.push(...extras.slopeMarks);
    if (!items.length) return;
    const artK = Math.max(1, ...built.layers.map((l) => l.pic.k));
    drawSlopeOverlay(this.ctx, planSlopeOverlay(items, this.curveCache.curve, { n, artK, cx, cy, W, H }));
    // step 4b: the hill record also gets its pennant, standing on the landing line
    for (const m of extras.slopeMarks ?? []) {
      if (m.role !== 'record') continue;
      const col = this.curveCache.curve.columnAt(m.at);
      if (col !== null) drawPennant(this.ctx, col * n - cx, this.curveCache.curve.y(col) * n - cy, n, performance.now());
    }
  }

  /** the profile the physics runs on (groundY), the edge, P / K / HS — to check the drawing against the picture */
  private drawProfile(profile: HillProfile, cx: number, cy: number, W: number, H: number, n: number): void {
    const { ctx } = this;
    const rep = this.pack?.imp.report;
    const edgeX = profile.takeoffEdgeX;
    const from = Math.max(1, Math.floor(cx / n) - 1);
    const to = Math.min(profile.groundY.length - 2, Math.ceil((cx + W) / n) + 1);
    const line = Math.max(1, Math.round(n / 2));
    const path = (a: number, b: number): void => {
      ctx.beginPath();
      for (let x = a; x <= b; x++) {
        const y = (profile.groundY[x] as number) * n - cy + n / 2;
        if (x === a) ctx.moveTo(x * n - cx, y);
        else ctx.lineTo(x * n - cx, y);
        ctx.lineTo((x + 1) * n - cx, y);
      }
    };
    ctx.lineJoin = 'miter';
    for (const [a, b, col] of [[from, Math.min(to, edgeX), '#2a5bff'], [Math.max(from, edgeX), to, '#000000']] as const) {
      if (b <= a) continue;
      path(a, b);
      ctx.strokeStyle = 'rgba(255,255,255,0.85)';
      ctx.lineWidth = line + 2 * Math.max(1, Math.round(n / 4));
      ctx.stroke();
      path(a, b);
      ctx.strokeStyle = col;
      ctx.lineWidth = line;
      ctx.stroke();
    }
    // the edge: red vertical, top = edge row
    const ex = edgeX * n - cx + n / 2;
    const ey = profile.takeoffEdgeY * n - cy;
    ctx.fillStyle = '#ff0000';
    ctx.fillRect(ex - line / 2, ey, line, 12 * n);
    // P, K, HS marks
    const s = profile.pk / 4;
    ctx.font = `${Math.max(8, 4 * n)}px system-ui, sans-serif`;
    ctx.textBaseline = 'bottom';
    for (const [name, pt] of [['P', rep?.P], ['K', rep?.K], ['HS', rep?.HS]] as const) {
      if (!pt) continue;
      const gx = edgeX + pt.x / s;
      const gy = profile.groundY[Math.round(gx)] as number;
      const x = gx * n - cx;
      const y = gy * n - cy;
      if (x < -50 || x > W + 50 || y < -50 || y > H + 50) continue;
      ctx.fillStyle = name === 'K' ? '#ff2a2a' : '#ffd23f';
      ctx.fillRect(x - line / 2, y - 12 * n, line, 12 * n);
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#000000';
      ctx.lineWidth = 3;
      ctx.strokeText(name, x + 2 * n, y - 10 * n);
      ctx.fillText(name, x + 2 * n, y - 10 * n);
    }
  }
}

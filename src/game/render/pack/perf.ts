// H2: how heavy are the layers of a hill? Every threshold lives in PERF (documented in docs/06 §H2). Pure: the estimates take
// image sizes as numbers, the benchmark statistics take frame times; the DOM parts are in the editor / renderer.

export const PERF = {
  /** longest side of one picture tile, px (large pictures are split when loaded) */
  tilePx: 2048,
  /** longest side of a picture: above warn = may fail on weak / mobile GPUs, above max = not loaded without tiles */
  imageWarnPx: 4096,
  imageMaxPx: 8192,
  /** decoded memory of all layers (w × h × 4 B), MB */
  memWarnMB: 256,
  memBadMB: 512,
  /** pixels painted per frame (summed over layers), millions */
  fillWarnMpx: 25,
  fillBadMpx: 50,
  /** frame time budgets, ms */
  budget60: 1000 / 60,
  budget144: 1000 / 144,
  /** a layer count above this gets a note */
  layersWarn: 8,
  /** benchmark length, frames */
  benchFrames: 600,
} as const;

export type Level = 'ok' | 'warn' | 'bad';
export const worst = (...l: Level[]): Level => (l.includes('bad') ? 'bad' : l.includes('warn') ? 'warn' : 'ok');

export interface LayerSize {
  id: string;
  /** file size in px */
  w: number;
  h: number;
  /** art scale k */
  k: number;
}

export interface LayerEstimate {
  id: string;
  w: number;
  h: number;
  bytes: number;
  tiles: number;
  /** buffer px this layer paints per frame at most */
  pixelsPerFrame: number;
  level: Level;
  notes: string[];
}

export interface StaticEstimate {
  layers: LayerEstimate[];
  bytes: number;
  mb: number;
  tiles: number;
  maxSide: number;
  /** buffer px per frame, millions */
  mpx: number;
  /** painted px / screen px (1 = every pixel painted once) */
  overdraw: number;
  level: Level;
  notes: { level: Level; text: string }[];
}

const mb = (b: number): number => b / (1024 * 1024);

/** the static estimate for the current layers, FOV (grid px; with the aspect "fill" it is not 16:10) and N */
export function estimateStatic(sizes: readonly LayerSize[], fov: { w: number; h: number }, n: number): StaticEstimate {
  const W = fov.w * n;
  const H = fov.h * n;
  const layers: LayerEstimate[] = sizes.map((s) => {
    const notes: string[] = [];
    let level: Level = 'ok';
    const side = Math.max(s.w, s.h);
    if (side > PERF.imageMaxPx) {
      level = 'bad';
      notes.push(`bok ${side} px > ${PERF.imageMaxPx}: za duży (błąd przed podziałem na kafle)`);
    } else if (side > PERF.imageWarnPx) {
      level = 'warn';
      notes.push(`bok ${side} px > ${PERF.imageWarnPx}: słabsze / mobilne GPU mogą nie dać rady`);
    }
    const scale = n / s.k;
    const pixelsPerFrame = Math.min(s.w * scale, W) * Math.min(s.h * scale, H);
    return { id: s.id, w: s.w, h: s.h, bytes: s.w * s.h * 4, tiles: Math.ceil(s.w / PERF.tilePx) * Math.ceil(s.h / PERF.tilePx), pixelsPerFrame, level, notes };
  });
  const bytes = layers.reduce((a, l) => a + l.bytes, 0);
  const mpx = layers.reduce((a, l) => a + l.pixelsPerFrame, 0) / 1e6;
  const notes: StaticEstimate['notes'] = [];
  for (const l of layers) for (const t of l.notes) notes.push({ level: l.level, text: `${l.id}: ${t}` });
  let level: Level = worst(...layers.map((l) => l.level));
  const memLevel: Level = mb(bytes) > PERF.memBadMB ? 'bad' : mb(bytes) > PERF.memWarnMB ? 'warn' : 'ok';
  if (memLevel !== 'ok') notes.push({ level: memLevel, text: `pamięć warstw ${mb(bytes).toFixed(0)} MB > ${memLevel === 'bad' ? PERF.memBadMB : PERF.memWarnMB} MB` });
  const fillLevel: Level = mpx > PERF.fillBadMpx ? 'bad' : mpx > PERF.fillWarnMpx ? 'warn' : 'ok';
  if (fillLevel !== 'ok') notes.push({ level: fillLevel, text: `rysowanych pikseli na klatkę: ${mpx.toFixed(1)} Mpx (ekran ${((W * H) / 1e6).toFixed(1)} Mpx, ×${(mpx * 1e6 / (W * H)).toFixed(1)})` });
  if (layers.length > PERF.layersWarn) notes.push({ level: 'warn', text: `${layers.length} warstw (> ${PERF.layersWarn})` });
  level = worst(level, memLevel, fillLevel, layers.length > PERF.layersWarn ? 'warn' : 'ok');
  return { layers, bytes, mb: mb(bytes), tiles: layers.reduce((a, l) => a + l.tiles, 0), maxSide: Math.max(0, ...layers.map((l) => Math.max(l.w, l.h))), mpx, overdraw: mpx * 1e6 / (W * H), level, notes };
}

// ---- benchmark statistics ----
export interface FrameStats {
  frames: number;
  mean: number;
  p95: number;
  p99: number;
  worst: number;
}

export function percentile(sorted: readonly number[], p: number): number {
  if (!sorted.length) return 0;
  return sorted[Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1))] as number;
}

export function frameStats(times: readonly number[]): FrameStats {
  const s = [...times].sort((a, b) => a - b);
  return { frames: s.length, mean: s.reduce((a, b) => a + b, 0) / Math.max(1, s.length), p95: percentile(s, 95), p99: percentile(s, 99), worst: s[s.length - 1] ?? 0 };
}

/** against a budget: ok while the mean and p95 fit, warn while only the mean does, bad otherwise */
export function judge(st: FrameStats, budget: number): Level {
  if (st.mean <= budget && st.p95 <= budget) return 'ok';
  if (st.mean <= budget) return 'warn';
  return 'bad';
}

/** the benchmark result stored in the hill file (`perf`) */
export interface PerfRecord {
  /** ISO date */
  date: string;
  loadMs: number;
  frames: number;
  meanMs: number;
  p95Ms: number;
  p99Ms: number;
  worstMs: number;
  fov: number;
  /** FOV height (missing in records made before the wide FOV: then fov·5/8) */
  fovH?: number;
  n: number;
  layers: number;
  memMB: number;
  v60: Level;
  v144: Level;
}

export function makePerfRecord(date: string, loadMs: number, st: FrameStats, ctx: { fov: number; fovH?: number; n: number; layers: number; memMB: number }): PerfRecord {
  const r = (v: number): number => Math.round(v * 100) / 100;
  return { date, loadMs: Math.round(loadMs), frames: st.frames, meanMs: r(st.mean), p95Ms: r(st.p95), p99Ms: r(st.p99), worstMs: r(st.worst), ...ctx, memMB: Math.round(ctx.memMB), v60: judge(st, PERF.budget60), v144: judge(st, PERF.budget144) };
}

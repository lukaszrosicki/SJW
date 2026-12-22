// H2: the profile view of the editor: the physics profile in metres (x right, y down, origin = take-off edge), the fall-risk strip,
// P / K / HS markers you drag along the landing slope, the chord, the snow line and where the ideal jumps land.
// Also the landing histogram. Drawing only; the model lives in state.ts.
import type { IdealJump } from '../sim';
import { sampleAt, type SlopeSample } from '../sim/hill/safety';
import { markers, modernStartOf, rebuild, setMarker, stripOf, type MarkerName, type Model, type ModernStart } from './state';
import { GUIDES, type GuideLines } from '../vector/guides';
import { fmt, LEVEL_COLOR } from './dom';

export interface ProfileViewOpts {
  model: () => Model;
  /** a marker was dragged: the model changed */
  changed: (kind?: 'start') => void;
  /** the readout under the cursor */
  readout: (text: string) => void;
  /** the guide lines to draw (canvas px), null = none */
  guides?: () => GuideLines | null;
  /** extra marks drawn over the profile (metres → screen CSS px given) */
  overlay?: (ctx: CanvasRenderingContext2D, sx: (x: number) => number, sy: (y: number) => number) => void;
}

export interface Overlays {
  strip: boolean;
  snow: boolean;
  chords: boolean;
}

export class ProfileView {
  private ctx: CanvasRenderingContext2D;
  /** px per metre and the screen position of the edge */
  private sc = 3;
  private ox = 120;
  private oy = 200;
  private drag: { kind: 'marker'; name: MarkerName } | { kind: 'start' } | { kind: 'pan'; x: number; y: number } | null = null;
  private hoverX: number | null = null;
  overlays: Overlays = { strip: true, snow: true, chords: true };
  jumps: IdealJump[] = [];

  constructor(
    private canvas: HTMLCanvasElement,
    private o: ProfileViewOpts,
  ) {
    this.ctx = canvas.getContext('2d')!;
    canvas.addEventListener('pointerdown', (e) => this.down(e));
    canvas.addEventListener('pointermove', (e) => this.move(e));
    canvas.addEventListener('pointerup', (e) => this.up(e));
    canvas.addEventListener('pointerleave', () => {
      this.hoverX = null;
      this.o.readout('');
      this.draw();
    });
    canvas.addEventListener('wheel', (e) => this.wheel(e), { passive: false });
    new ResizeObserver(() => this.resize()).observe(canvas.parentElement ?? canvas);
  }

  private resize(): void {
    const r = (this.canvas.parentElement ?? this.canvas).getBoundingClientRect();
    const dpr = window.devicePixelRatio || 1;
    this.canvas.width = Math.max(200, Math.round(r.width * dpr));
    this.canvas.height = Math.max(200, Math.round(r.height * dpr));
    this.canvas.style.width = `${r.width}px`;
    this.canvas.style.height = `${r.height}px`;
    if (this.pendingFit || this.autoFit) this.fit(); // the size changed: keep the whole hill in view until the user pans or zooms
    else this.draw();
  }

  // ---- world <-> screen (CSS px) ----
  private sx = (x: number): number => this.ox + x * this.sc;
  private sy = (y: number): number => this.oy + y * this.sc;
  private wx = (px: number): number => (px - this.ox) / this.sc;

  /** the whole hill in the view */
  private pendingFit = false;
  private autoFit = true;
  fit(): void {
    const m = this.o.model();
    if (!m.built) return;
    const box = (this.canvas.parentElement ?? this.canvas).getBoundingClientRect();
    if (!box.width || !box.height) {
      this.pendingFit = true; // the canvas has no size yet: fit when it gets one
      return;
    }
    this.pendingFit = false;
    this.autoFit = true;
    const st = stripOf(m);
    const prof = m.built.pack.imp.def.profile;
    const x0 = Math.min(...prof.map((p) => p[0]));
    const x1 = st.length ? (st[st.length - 1] as SlopeSample).x : (prof[prof.length - 1] as [number, number])[0];
    const y0 = Math.min(...prof.map((p) => p[1]));
    const y1 = Math.max(...prof.map((p) => p[1]));
    const w = box.width;
    const hgt = box.height;
    this.sc = Math.max(0.3, Math.min((w - 60) / Math.max(10, x1 - x0), (hgt - 60) / Math.max(10, y1 - y0 + 10)));
    this.ox = 30 - x0 * this.sc;
    this.oy = 30 - y0 * this.sc;
    this.draw();
  }

  private groundAt(x: number): SlopeSample | null {
    const m = this.o.model();
    if (!m.built) return null;
    const h = m.built.hill.profile;
    const col = Math.round(x / (h.pk / 4) + h.takeoffEdgeX);
    if (col < 1 || col >= h.groundY.length - 1) return null;
    return sampleAt(h, col);
  }

  /** the jumper's start on the inrun: sim column, and its position in metres */
  private startPos(): { col: number; x: number; y: number; modern: ModernStart | null } | null {
    const m = this.o.model();
    if (!m.built) return null;
    const h = m.built.hill.profile;
    // the game plays Modern: the jumper sits at the default gate (docs/10 §2); Classic hills keep the SJ3 start column
    const modern = modernStartOf(m);
    const col = modern?.col ?? h.startColumn ?? 10;
    return { col, ...this.colPos(col), modern };
  }

  private colPos(col: number): { x: number; y: number } {
    const h = this.o.model().built!.hill.profile;
    const s = h.pk / 4;
    return { x: (col - h.takeoffEdgeX) * s, y: ((h.groundY[col] as number) - h.takeoffEdgeY) * s };
  }

  private startAtPointer(px: number, py: number): boolean {
    const sp = this.startPos();
    return !!sp && Math.hypot(this.sx(sp.x) - px, this.sy(sp.y) - py) <= 12;
  }

  private markerAtPointer(px: number, py: number): MarkerName | null {
    for (const mk of markers(this.o.model())) {
      if (Math.hypot(this.sx(mk.x) - px, this.sy(mk.y) - py) <= 12) return mk.name;
    }
    return null;
  }

  private pos(e: PointerEvent | WheelEvent): { x: number; y: number } {
    const r = this.canvas.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }

  private down(e: PointerEvent): void {
    const p = this.pos(e);
    const name = this.markerAtPointer(p.x, p.y);
    this.drag = this.startAtPointer(p.x, p.y) ? { kind: 'start' } : name ? { kind: 'marker', name } : { kind: 'pan', x: p.x, y: p.y };
    this.canvas.setPointerCapture(e.pointerId);
  }

  private move(e: PointerEvent): void {
    const p = this.pos(e);
    const m = this.o.model();
    if (this.drag?.kind === 'marker') {
      const g = this.groundAt(this.wx(p.x));
      if (g && g.x > 0) {
        setMarker(m, this.drag.name, Math.hypot(g.x, g.y));
        this.o.changed();
      }
      return;
    }
    if (this.drag?.kind === 'start' && m.built) {
      const h = m.built.hill.profile;
      const col = Math.round(this.wx(p.x) / (h.pk / 4) + h.takeoffEdgeX);
      const off = m.cfg.profileOffset?.dx ?? 0;
      const at = Math.max(1, Math.min(h.takeoffEdgeX - 2, col)) - off;
      // Modern hills: the default gate goes by hand to this column; Classic: the SJ3 start column
      if (m.built.hill.modernDeg !== undefined) m.cfg.modernStartX = at;
      else m.cfg.startX = at;
      rebuild(m);
      this.o.changed('start');
      return;
    }
    if (this.drag?.kind === 'pan') {
      this.autoFit = false;
      this.ox += p.x - this.drag.x;
      this.oy += p.y - this.drag.y;
      this.drag = { kind: 'pan', x: p.x, y: p.y };
    }
    this.hoverX = this.wx(p.x);
    this.canvas.style.cursor = this.drag ? 'grabbing' : this.markerAtPointer(p.x, p.y) || this.startAtPointer(p.x, p.y) ? 'ew-resize' : 'crosshair';
    const g = this.groundAt(this.hoverX);
    this.o.readout(g ? `x ${fmt(g.x)} m · y ${fmt(g.y)} m · cięciwa ${fmt(Math.hypot(g.x, g.y))} m · kąt ${fmt(g.deg)}° · MakiKulma ${g.idx} · ryzyko ${g.risk}‰` : '');
    this.draw();
  }

  private up(e: PointerEvent): void {
    this.drag = null;
    if (this.canvas.hasPointerCapture(e.pointerId)) this.canvas.releasePointerCapture(e.pointerId);
  }

  private wheel(e: WheelEvent): void {
    e.preventDefault();
    this.autoFit = false;
    const p = this.pos(e);
    const k = Math.exp(-e.deltaY * 0.0015);
    const wx = this.wx(p.x);
    const wy = (p.y - this.oy) / this.sc;
    this.sc = Math.max(0.3, Math.min(40, this.sc * k));
    this.ox = p.x - wx * this.sc;
    this.oy = p.y - wy * this.sc;
    this.draw();
  }

  draw(): void {
    const { ctx, canvas } = this;
    const dpr = canvas.width / Math.max(1, canvas.clientWidth);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const W = canvas.clientWidth;
    const H = canvas.clientHeight;
    ctx.fillStyle = '#10151e';
    ctx.fillRect(0, 0, W, H);
    const m = this.o.model();
    this.grid(W, H);
    if (!m.built) {
      ctx.fillStyle = '#ef5b5b';
      ctx.font = '14px system-ui';
      ctx.fillText(m.error ?? 'brak profilu', 20, 30);
      return;
    }
    const h = m.built.hill.profile;
    const s = h.pk / 4;
    const pt = (c: number): [number, number] => [this.sx((c - h.takeoffEdgeX) * s), this.sy(((h.groundY[c] as number) - h.takeoffEdgeY) * s)];
    const c0 = Math.max(1, Math.floor(h.takeoffEdgeX + this.wx(0) / s) - 2);
    const c1 = Math.min(h.groundY.length - 2, Math.ceil(h.takeoffEdgeX + this.wx(W) / s) + 2);
    // ground fill under the whole profile
    ctx.beginPath();
    let first = true;
    for (let c = c0; c <= c1; c++) {
      const [x, y] = pt(c);
      if (first) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
      first = false;
    }
    ctx.lineTo(pt(c1)[0], H + 10);
    ctx.lineTo(pt(c0)[0], H + 10);
    ctx.closePath();
    ctx.fillStyle = 'rgba(110,130,160,0.13)';
    ctx.fill();
    // inrun (blue) and the rest (light)
    const edge = h.takeoffEdgeX;
    const line = (a: number, b: number, color: string, w: number): void => {
      if (b <= a) return;
      ctx.beginPath();
      for (let c = a; c <= b; c++) {
        const [x, y] = pt(c);
        if (c === a) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.strokeStyle = color;
      ctx.lineWidth = w;
      ctx.stroke();
    };
    line(c0, Math.min(c1, edge), '#4f86ff', 2);
    // risk strip along the landing slope
    if (this.overlays.strip) {
      for (const sm of stripOf(m)) {
        if (sm.col < c0 || sm.col > c1) continue;
        const [x, y] = pt(sm.col);
        ctx.fillStyle = LEVEL_COLOR[sm.level];
        ctx.fillRect(x - 0.5, y + 2, this.sc * s + 1.5, 7);
      }
    }
    line(Math.max(c0, edge), c1, '#e9eef7', 2);
    // guide lines (canvas px -> metres)
    const gl = this.overlays.snow && m.built.pack.imp.lines.edge ? this.o.guides?.() : null;
    if (gl && m.built.pack.imp.lines.edge) {
      const e = m.built.pack.imp.lines.edge;
      const ex = Math.round(e.x);
      const ey = Math.round(e.y1);
      for (const g of GUIDES) {
        const pts = gl.lines[g.id];
        if (!pts) continue;
        const fill = gl.fills[g.id];
        if (fill) {
          ctx.beginPath();
          fill.forEach(([x, y], i) => {
            const X = this.sx((x - ex) * s);
            const Y = this.sy((y - ey) * s);
            if (i) ctx.lineTo(X, Y);
            else ctx.moveTo(X, Y);
          });
          ctx.closePath();
          ctx.globalAlpha = 0.35;
          ctx.fillStyle = g.color;
          ctx.fill();
          ctx.globalAlpha = 1;
        }
        ctx.beginPath();
        pts.forEach(([x, y], i) => {
          const X = this.sx((x - ex) * s);
          const Y = this.sy((y - ey) * s);
          if (i) ctx.lineTo(X, Y);
          else ctx.moveTo(X, Y);
        });
        ctx.strokeStyle = g.color;
        ctx.lineWidth = 1.5;
        ctx.setLineDash([5, 3]);
        ctx.stroke();
        ctx.setLineDash([]);
      }
    }
    // take-off edge
    ctx.strokeStyle = '#ff4040';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(this.sx(0), this.sy(-3));
    ctx.lineTo(this.sx(0), this.sy(4));
    ctx.stroke();
    // ideal jumps on the profile
    for (const j of this.jumps) {
      const col = this.colAtChord(j.distance);
      if (col === null) continue;
      const [x, y] = pt(col);
      ctx.fillStyle = j.fall ? '#ef5b5b' : '#5fd16a';
      ctx.beginPath();
      ctx.arc(x, y - 6, 3, 0, 6.3);
      ctx.fill();
    }
    // where the jumper sits on the bar
    const sp = this.startPos();
    if (sp) {
      // Modern: the span of all gates as a bar along the inrun
      if (sp.modern) {
        const a = this.colPos(sp.modern.highCol);
        const b = this.colPos(sp.modern.lowCol);
        ctx.strokeStyle = 'rgba(95,209,106,0.55)';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.moveTo(this.sx(a.x), this.sy(a.y) - 6);
        ctx.lineTo(this.sx(b.x), this.sy(b.y) - 6);
        ctx.stroke();
      }
      const x = this.sx(sp.x);
      const y = this.sy(sp.y);
      ctx.fillStyle = '#5fd16a';
      ctx.beginPath();
      ctx.moveTo(x, y - 4);
      ctx.lineTo(x - 7, y - 16);
      ctx.lineTo(x + 7, y - 16);
      ctx.closePath();
      ctx.fill();
      ctx.font = '12px system-ui';
      ctx.fillStyle = '#fff';
      const mo = sp.modern;
      ctx.fillText(
        mo
          ? `start: belka ${mo.defaultGate} (${mo.manual ? 'ręcznie' : 'auto'}), ${fmt(-sp.x)} m przed progiem · na progu ${fmt(mo.speedKmh)} km/h`
          : `start (kolumna ${sp.col}, ${fmt(-sp.x)} m przed progiem)`,
        x - 6,
        y - 22,
      );
    }
    // markers and chords
    const colors: Record<MarkerName, string> = { P: '#f2c744', K: '#ff5a5a', HS: '#ff9d3c' };
    ctx.font = '12px system-ui';
    for (const mk of markers(m)) {
      const x = this.sx(mk.x);
      const y = this.sy(mk.y);
      if (this.overlays.chords) {
        ctx.strokeStyle = colors[mk.name];
        ctx.globalAlpha = 0.55;
        ctx.setLineDash([6, 4]);
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(this.sx(0), this.sy(0));
        ctx.lineTo(x, y);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.globalAlpha = 1;
      }
      ctx.strokeStyle = colors[mk.name];
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x, y - 26);
      ctx.lineTo(x, y);
      ctx.stroke();
      ctx.fillStyle = colors[mk.name];
      ctx.beginPath();
      ctx.arc(x, y, 6, 0, 6.3);
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.fillText(`${mk.name} ${fmt(mk.d)} m`, x + 8, y - 20);
      ctx.fillStyle = '#9fb0c8';
      ctx.fillText(`x ${fmt(mk.x)}  y ${fmt(mk.y)}  ${fmt(mk.sample.deg)}° (${mk.sample.idx})`, x + 8, y - 8);
    }
    this.o.overlay?.(ctx, this.sx, this.sy);
    if (this.hoverX !== null) {
      ctx.strokeStyle = 'rgba(255,255,255,0.25)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(this.sx(this.hoverX), 0);
      ctx.lineTo(this.sx(this.hoverX), H);
      ctx.stroke();
    }
  }

  private colAtChord(d: number): number | null {
    const m = this.o.model();
    if (!m.built) return null;
    const h = m.built.hill.profile;
    const s = h.pk / 4;
    for (let c = h.takeoffEdgeX; c < h.groundY.length - 1; c++) {
      if (Math.hypot((c - h.takeoffEdgeX) * s, ((h.groundY[c] as number) - h.takeoffEdgeY) * s) >= d) return c;
    }
    return null;
  }

  private grid(W: number, H: number): void {
    const { ctx } = this;
    const step = this.sc * 10 < 24 ? 50 : this.sc * 10 < 60 ? 10 : 5;
    ctx.font = '11px system-ui';
    ctx.lineWidth = 1;
    const x0 = Math.floor(this.wx(0) / step) * step;
    for (let x = x0; this.sx(x) < W; x += step) {
      ctx.strokeStyle = x === 0 ? 'rgba(255,255,255,0.22)' : 'rgba(255,255,255,0.06)';
      ctx.beginPath();
      ctx.moveTo(this.sx(x), 0);
      ctx.lineTo(this.sx(x), H);
      ctx.stroke();
      ctx.fillStyle = '#6d7b92';
      ctx.fillText(`${x}`, this.sx(x) + 2, H - 4);
    }
    const y0 = Math.floor((0 - this.oy) / this.sc / step) * step;
    for (let y = y0; this.sy(y) < H; y += step) {
      ctx.strokeStyle = y === 0 ? 'rgba(255,255,255,0.22)' : 'rgba(255,255,255,0.06)';
      ctx.beginPath();
      ctx.moveTo(0, this.sy(y));
      ctx.lineTo(W, this.sy(y));
      ctx.stroke();
      ctx.fillStyle = '#6d7b92';
      ctx.fillText(`${y}`, 2, this.sy(y) - 2);
    }
  }
}

/** histogram of the simulated distances against K / HS (and P) */
export function drawHistogram(canvas: HTMLCanvasElement, jumps: readonly IdealJump[], marks: { p: number; k: number; hs: number }): void {
  const dpr = window.devicePixelRatio || 1;
  const w = canvas.clientWidth || 600;
  const hgt = canvas.clientHeight || 120;
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(hgt * dpr);
  const ctx = canvas.getContext('2d')!;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.fillStyle = '#10151e';
  ctx.fillRect(0, 0, w, hgt);
  ctx.font = '11px system-ui';
  if (!jumps.length) {
    ctx.fillStyle = '#6d7b92';
    ctx.fillText('Naciśnij „symuluj”, by zobaczyć, gdzie lądują idealne skoki.', 12, 24);
    return;
  }
  const ds = jumps.map((j) => j.distance);
  const lo = Math.floor(Math.min(...ds, marks.p) / 5) * 5 - 5;
  const hi = Math.ceil(Math.max(...ds, marks.hs) / 5) * 5 + 5;
  const bin = Math.max(1, Math.round((hi - lo) / 40));
  const nb = Math.ceil((hi - lo) / bin);
  const ok = new Array<number>(nb).fill(0);
  const fall = new Array<number>(nb).fill(0);
  for (const j of jumps) (j.fall ? fall : ok)[Math.min(nb - 1, Math.max(0, Math.floor((j.distance - lo) / bin)))]!++;
  const top = Math.max(1, ...ok.map((v, i) => v + (fall[i] as number)));
  const X = (d: number): number => 30 + ((d - lo) / (hi - lo)) * (w - 40);
  const bw = ((w - 40) / nb) * 0.9;
  for (let i = 0; i < nb; i++) {
    const x = X(lo + i * bin);
    const hOk = ((ok[i] as number) / top) * (hgt - 36);
    const hFall = ((fall[i] as number) / top) * (hgt - 36);
    ctx.fillStyle = '#5fd16a';
    ctx.fillRect(x, hgt - 18 - hOk, bw, hOk);
    ctx.fillStyle = '#ef5b5b';
    ctx.fillRect(x, hgt - 18 - hOk - hFall, bw, hFall);
  }
  for (const [name, d, col] of [['P', marks.p, '#f2c744'], ['K', marks.k, '#ff5a5a'], ['HS', marks.hs, '#ff9d3c']] as const) {
    ctx.strokeStyle = col;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(X(d), 4);
    ctx.lineTo(X(d), hgt - 18);
    ctx.stroke();
    ctx.fillStyle = col;
    ctx.fillText(`${name} ${fmt(d)}`, X(d) + 3, 12);
  }
  ctx.fillStyle = '#6d7b92';
  for (let d = Math.ceil(lo / 10) * 10; d <= hi; d += 10) ctx.fillText(String(d), X(d) - 8, hgt - 4);
}

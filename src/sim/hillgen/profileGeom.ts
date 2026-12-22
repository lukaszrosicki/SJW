// Modern A2: what both profile generators (classic SJ3 shape, FIS norm) hand over, and the profile SVG written from it
// (profilePack.ts convention: blue inrun, red take-off stroke, black landing + run-out, plus a group of marks the game ignores).
// The grid scale depends on K (src/sim/hill/scale.ts): 1 SVG px = 1 grid unit = metersPerUnitForK(K) m.
import { metersPerUnitForK } from '../hill/scale';

export type Pt = [number, number];

export interface GeomMark {
  id: string;
  label: string;
  pt: Pt;
  /** tick length, px */
  len?: number;
}

/** a generated profile in metres (x right, y down, T = take-off edge at 0,0) */
export interface ProfileGeom {
  name: string;
  k: number;
  hs: number;
  /** the inrun from its top (platform / extension) to T */
  inrun: Pt[];
  /** the landing from one grid unit right of T (the base of the step) to the end of the run-out */
  landing: Pt[];
  /** height of the red stroke below T, m (the step) */
  stepM: number;
  marks: GeomMark[];
  /** gate positions on the inrun (lowest first) */
  gates: Pt[];
  /** where the jumper sits */
  start: Pt;
}

export interface GeomSvgOptions {
  margin?: { left: number; top: number; right: number; bottom: number };
  /** override of the grid scale (default metersPerUnitForK(k)) */
  mPerUnit?: number;
  generator?: string;
}

export interface GeomSvg {
  svg: string;
  canvas: { w: number; h: number };
  /** canvas px of T (integers) */
  edge: { x: number; y: number };
  /** canvas px column of the jumper's start */
  startX: number;
  /** m per grid unit used (pk = 4 · this) */
  mPerUnit: number;
}

/** colour of the marks group: not blue / red / black (profilePack.ts ignores it) and not a guide-line colour */
export const MARK_COLOR = '#B070FF';

const r3 = (v: number): number => Math.round(v * 1000) / 1000;
const f = (v: number): string => String(r3(v));
const esc = (s: string): string => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');

export function geomSvg(g: ProfileGeom, o: GeomSvgOptions = {}): GeomSvg {
  const mpu = o.mPerUnit ?? metersPerUnitForK(g.k);
  const mg = o.margin ?? { left: 40, top: 40, right: 40, bottom: 40 };
  const all = [...g.inrun, ...g.landing];
  const xmin = Math.min(...all.map((p) => p[0]));
  const ymin = Math.min(...all.map((p) => p[1]));
  const ox = mg.left + Math.ceil(-xmin / mpu);
  const oy = mg.top + Math.ceil(-ymin / mpu);
  const X = (x: number): number => ox + x / mpu;
  const Y = (y: number): number => oy + y / mpu;
  const xmax = Math.max(...all.map((p) => p[0]));
  const ymax = Math.max(...all.map((p) => p[1]));
  const w = Math.ceil(X(xmax)) + mg.right;
  const h = Math.ceil(Y(ymax)) + mg.bottom;
  const d = (pts: readonly Pt[]): string => pts.map((p, i) => `${i ? 'L' : 'M'}${f(X(p[0]))} ${f(Y(p[1]))}`).join(' ');
  const last = g.landing[g.landing.length - 1] as Pt;
  const landD = `${d(g.landing)} L${w} ${f(Y(last[1]))}`; // flat to the end of the canvas (the run-out is over)
  const tick = (m: GeomMark): string =>
    `    <g id="mark-${m.id}"><line x1="${f(X(m.pt[0]))}" y1="${f(Y(m.pt[1]))}" x2="${f(X(m.pt[0]))}" y2="${f(Y(m.pt[1]) - (m.len ?? 14))}"/><text x="${f(X(m.pt[0]) + 2)}" y="${f(Y(m.pt[1]) - (m.len ?? 14) - 2)}" font-size="9" fill="${MARK_COLOR}" stroke="none">${esc(m.label)}</text></g>`;
  const marks = [...g.marks.map(tick), `    <path id="mark-gates" d="${g.gates.map((q) => `M${f(X(q[0]))} ${f(Y(q[1]))} l0 -4`).join(' ')}"/>`].join('\n');
  const svg = `<?xml version="1.0" encoding="UTF-8"?>
<!-- SJ4 generator profilu (krok A, docs/09): "${esc(g.name)}", K ${g.k} m, HS ${g.hs} m. 1 px = ${mpu} m (pk = ${r3(4 * mpu)}, regula skali z K).
     Profil: najazd #0000FF, prog = czerwona pionowa kreska #FF0000, zeskok i wybieg #000000. Grupa gen-marks (${MARK_COLOR}) to tylko oznaczenia;
     gra ja ignoruje. Przepis (parametry w metrach) jest w pliku skoczni public/hills/pack/<id>.json (pole recipe). -->
<svg xmlns="http://www.w3.org/2000/svg" xmlns:inkscape="http://www.inkscape.org/namespaces/inkscape" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" data-name="${esc(g.name)}" data-kr="${g.k}" data-hs="${g.hs}" data-m-per-unit="${mpu}" data-generator="${o.generator ?? 'sj4-a2'}">
  <g id="gen-marks" inkscape:label="oznaczenia generatora (nie sa profilem)" stroke="${MARK_COLOR}" stroke-width="1" fill="none">
${marks}
  </g>
  <g id="profil" fill="none" stroke-width="1.5" stroke-linejoin="round" stroke-linecap="butt">
    <path id="inrun" inkscape:label="inrun" d="${d(g.inrun)}" stroke="#0000FF"/>
    <path id="landing" inkscape:label="landing" d="${landD}" stroke="#000000"/>
    <line id="takeoff" inkscape:label="takeoff" x1="${ox}" y1="${oy}" x2="${ox}" y2="${f(oy + g.stepM / mpu + 8)}" stroke="#FF0000"/>
  </g>
</svg>
`;
  return { svg, canvas: { w, h }, edge: { x: ox, y: oy }, startX: Math.round(X(g.start[0])), mPerUnit: mpu };
}

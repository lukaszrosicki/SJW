// K5: a hill from a few numbers (docs/06 §3 format, same output as tools/import-profile): inrun (straight γ + circular arc),
// a take-off table, the step under the edge, the landing profile (slope curve from the 20 originals, scaled so that the
// K point lies exactly K metres from the edge by chord) and a flat run-out.
// NOTE (SJ3 vs FIS): the SJ3 table is horizontal (0°, `slope()` is 0 on the last 14 columns), FIS has 10–11°. The default
// here is 0°; `tableDeg` exists for tests only — it changes how the sim behaves and must be tuned separately.
import { definitionFromProfile, type ImportOptions, type ParsedProfile } from './profileSvg';
import { groundAtM, type Pt } from './analysis';
import type { HillDefinition } from './definition';

export interface FisOptions {
  /** K point, m */
  K: number;
  /** hill size, m (metadata; default round(1.2·K)) */
  HS?: number;
  name?: string;
  id?: string;
  /** slope of the landing hill at K, degrees (default 35, originals 33–37) */
  beta?: number;
  /** slope of the straight inrun, degrees (default 30; the originals are 28–35) */
  gamma?: number;
  /** slope of the table, degrees; SJ3 = 0 (default) */
  tableDeg?: number;
  /** table length, m (default 5) */
  tableLen?: number;
  /** horizontal length of the whole inrun (start → edge), m (default 48 + 0.12·K) */
  inrunLen?: number;
  /** radius of the inrun arc, m (default 0.6·K) */
  inrunRadius?: number;
  /** drop right under the edge, m (≥ 0.9; the originals have 0.9–2.2, default 1.8) */
  step?: number;
  /** flat run-out after the landing profile, m (default 0.45·K) */
  outrunM?: number;
  /** free space left of the inrun start, m (default 0) */
  marginLeftM?: number;
  pk?: number;
}

const rad = (d: number): number => (d * Math.PI) / 180;
const r3 = (v: number): number => Math.round(v * 1000) / 1000;

/** slope (degrees) of the landing hill at u = x/K·λ (originals: Kuopio, Lahti, Planica): shallow knoll, steep body, long easing */
const SLOPE_NODES: readonly (readonly [number, number])[] = [
  [0, 3], [0.1, 3.5], [0.17, 5], [0.25, 9.5], [0.33, 15.5], [0.42, 22], [0.5, 29], [0.58, 35.8], [0.67, 37], [0.75, 37.5], [0.83, 36], [0.91, 35.5], [0.96, 33.4], [1.0, 28], [1.08, 24], [1.17, 15.5], [1.25, 6.5], [1.4, 0],
];
const BODY_DEG = 36;
const K_AT_U = 0.875;

function slopeAt(u: number, beta: number): number {
  const n = SLOPE_NODES;
  if (u >= (n[n.length - 1] as readonly [number, number])[0]) return 0;
  let k = 1;
  while (k < n.length - 1 && (n[k] as readonly [number, number])[0] < u) k++;
  const a = n[k - 1] as readonly [number, number];
  const b = n[k] as readonly [number, number];
  const t = Math.min(1, Math.max(0, (u - a[0]) / (b[0] - a[0])));
  const e = t * t * (3 - 2 * t);
  const deg = a[1] + (b[1] - a[1]) * e;
  return deg * (beta / BODY_DEG);
}

/** Landing profile from the step below the edge: x in metres from the edge, scaled by `scale` m per unit u. */
function landing(step: number, scale: number, beta: number): Pt[] {
  const pts: Pt[] = [[0.4, step]];
  const uEnd = (SLOPE_NODES[SLOPE_NODES.length - 1] as readonly [number, number])[0];
  const du = 0.5 / scale; // one point per 0.5 m
  let x = 0.4;
  let y = step;
  for (let u = 0; u < uEnd; u += du) {
    const dx = 0.5;
    y += Math.tan(rad(slopeAt(u + du / 2, beta))) * dx;
    x += dx;
    pts.push([r3(x), r3(y)]);
  }
  return pts;
}

/** Profile polyline (metres, edge at (0,0)) for the given options. */
export function fisProfile(o: FisOptions): { profile: Pt[]; outrunEnd: number; inrunStart: number } {
  const K = o.K;
  const beta = o.beta ?? 35;
  const gamma = rad(o.gamma ?? 30);
  const alpha = rad(o.tableDeg ?? 0);
  const tab = o.tableLen ?? 5;
  const step = Math.max(0.9, o.step ?? 1.8);
  const R = o.inrunRadius ?? 0.6 * K;
  const arcDx = R * (Math.sin(gamma) - Math.sin(alpha));
  const arcDy = R * (Math.cos(alpha) - Math.cos(gamma));
  const inrunLen = Math.max(o.inrunLen ?? 48 + 0.12 * K, tab + arcDx + 8);

  // inrun: straight (start) -> arc -> table -> edge
  const edge: Pt = [0, 0];
  const tabStart: Pt = [-tab * Math.cos(alpha), -tab * Math.sin(alpha)];
  const arcStart: Pt = [tabStart[0] - arcDx, tabStart[1] - arcDy];
  const startX = -inrunLen;
  const startY = arcStart[1] - Math.tan(gamma) * (arcStart[0] - startX);
  const pts: Pt[] = [[startX, startY], arcStart];
  const N = 24;
  for (let i = 1; i < N; i++) {
    const phi = gamma + ((alpha - gamma) * i) / N; // tangent angle along the arc
    // integrate: x(φ) = R (sin γ − sin φ), y(φ) = R (cos φ − cos γ)
    pts.push([arcStart[0] + R * (Math.sin(gamma) - Math.sin(phi)), arcStart[1] + R * (Math.cos(phi) - Math.cos(gamma))]);
  }
  pts.push(tabStart, edge);

  // landing: scale the slope curve so that the K point (chord K) sits at u = K_AT_U
  let scale = K;
  let land = landing(step, scale, beta);
  for (let it = 0; it < 8; it++) {
    const all = [...pts, ...land];
    let xc = 0;
    for (let x = 0; x < 3 * K; x += 0.05) {
      if (Math.hypot(x, groundAtM(all, x)) >= K) {
        xc = x;
        break;
      }
    }
    if (xc === 0) break;
    scale = xc / K_AT_U; // K sits at the same place of the slope curve for every hill (originals: u ≈ 0.875)
    land = landing(step, scale, beta);
  }
  const last = land[land.length - 1] as Pt;
  const outrun = o.outrunM ?? 0.45 * K;
  const end: Pt = [r3(last[0] + outrun), last[1]];
  return {
    profile: [...pts.map((p): Pt => [r3(p[0]), r3(p[1])]), ...land, end],
    outrunEnd: end[0],
    inrunStart: startX,
  };
}

/** Hill definition from a few numbers; plsave / vxfinal are only a first guess — run tools/tune-hill afterwards. */
export function fisHill(o: FisOptions, extra: ImportOptions = {}): HillDefinition {
  const { profile, outrunEnd, inrunStart } = fisProfile(o);
  const parsed: ParsedProfile = {
    name: o.name ?? `K${o.K}`,
    kr: o.K,
    hs: o.HS ?? Math.round(o.K * 1.2),
    takeoff: [0, 0],
    points: profile,
    marks: {
      inrun: { x1: inrunStart, x2: -1, kind: 'steel' },
      windnet: { x1: 0, x2: r3(0.75 * o.K) },
      outrunEnd,
    },
    warnings: [],
  };
  return definitionFromProfile(parsed, { id: o.id, pk: o.pk, marginLeftM: o.marginLeftM, outrunM: 0, ...extra, author: 'SJ2027 generator' });
}

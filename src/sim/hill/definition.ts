// K4: a hill as data in metres (docs/02 §4). The physics still runs on the SJ3 pixel grid; this file is the
// only bridge: profileFromMeters() turns the metre points into the same groundY the original builds from FRONT*.PCX.
import { roundHalfAway } from '../core';
import { ground, type HillProfile } from './profile';

export const HILL_SCHEMA_VERSION = 1;

/** SJ3 profile table length: columns 0..1300 (see docs/01 §1, Q8) */
export const PROFILE_COLUMNS = 1301;
/** SJ3 playable width in columns (bitmap width); the default of HillDefinition.mapWidth */
export const HILL_WIDTH = 1024;

/** K5: optional markers from profile.svg (all X in metres from the take-off edge); scenery only, the physics never reads them */
export interface HillMarks {
  inrun?: { x1: number; x2: number; kind: 'steel' | 'wood' | 'natural' };
  ramp?: { x1: number; x2: number; kind: string };
  windnet?: { x1: number; x2: number };
  outrunEnd?: number;
  /** O1.1: how the snow strip of the landing hill widens (scenery only): art-px at the take-off edge, the maximum, and where the maximum is reached as a fraction of K */
  landingWidth?: { startArtPx?: number; maxArtPx?: number; endK?: number };
}

export interface HillScenery {
  /** FRONT<n>.PCX — classic renderer only (original hills) */
  front?: number;
  /** BACK<n>.PCX — classic renderer only */
  back?: number;
  /** SJ3: bkbright, background brightness in percent */
  bkbright: number;
  /** SJ3: bkmirror, background drawn mirrored */
  bkmirror: boolean;
}

export interface HillDefinition {
  schemaVersion: number;
  id: string;
  name: string;
  author: string;
  /** K point, m (SJ3: kr) */
  kr: number;
  /** hill size, m. SJ3 has no HS: for the originals it is derived as round(1.2·K) (end of the marked landing zone) */
  hs: number;
  /** length scale (SJ3: pk). One sim pixel = pk/4 m */
  pk: number;
  /** base fall factor (SJ3: plsave) */
  plsave: number;
  /** max inrun speed (SJ3: vxfinal) */
  vxfinal: number;
  /** number of start gates (SJ3 training: 1..30) */
  gates: number;
  /**
   * Take-off edge column of the sim grid (SJ3: KeulaX). Sim column x lies at (x − takeoffEdgeX)·pk/4 metres from the edge.
   */
  takeoffEdgeX: number;
  /** Sim grid row of the edge (SJ3: KeulaY); anchors the relative Y values below to absolute sim rows. */
  takeoffEdgeY: number;
  /**
   * Ground profile as polyline points [xM, yM] in metres, X ascending, Y DOWN, origin = take-off edge.
   * Between points the profile is linear; before the first / after the last point it stays flat.
   */
  profile: [number, number][];
  /**
   * K5: length of the sim grid in columns (groundY.length). Default PROFILE_COLUMNS (originals). Longer for hills drawn
   * with a free margin on the left and a long run-out on the right.
   */
  columns?: number;
  /** H1: sim column of the start (default 10 = SJ3). The inrun the jumper rides is takeoffEdgeX − startColumn columns long. */
  startColumn?: number;
  /**
   * Modern (docs/10 §2): sim column of the default gate. Missing = automatic (the "good" reference jumper lands at K from it);
   * set = the default gate sits on the inrun at this column and the other gates keep their spacing around it.
   */
  modernStartColumn?: number;
  /**
   * Modern (docs/10 §3): target speed at the edge from the default gate, km/h. Missing = calibrated so that the "good" reference
   * jumper lands at K. The start position never changes the speed.
   */
  modernSpeedKmh?: number;
  /** Modern competition (docs/17 §5): wind / gate compensation set by hand, metres per 1 m/s and per gate; missing = measured */
  modernComp?: { headwind?: number; tailwind?: number; gate?: number };
  /**
   * K5: playable width in sim columns; the run-out ends 30 columns before it and the camera stops there.
   * Default HILL_WIDTH (1024, originals).
   */
  mapWidth?: number;
  /** K5: tuned/imported hills: where the drawn parts of the profile are (m, X as in `profile`); used by scenery only */
  marks?: HillMarks;
  scenery: HillScenery;
}

/** Metres per sim pixel: distanceDm = round(px·pk·0.5)·5 decimetres (docs/01 §1) ⇒ 1 px = pk/4 m. */
export const metersPerPixel = (h: { pk: number }): number => h.pk / 4;

/** SJ3 speed units → km/h (docs/03 "Decyzja kierunku"): Kuopio gate 15 ≈ 83 km/h. Display only. */
export const speedKmh = (speedX: number, pk: number): number => speedX * pk * 0.63;

/** x position (sim columns) → groundY for every column 0..1300, rounded to whole pixels like the original table. */
export function profileFromMeters(def: HillDefinition): HillProfile {
  const s = metersPerPixel(def);
  const pts = def.profile;
  if (pts.length === 0) throw new Error(`hill ${def.id}: empty profile`);
  const columns = Math.max(PROFILE_COLUMNS, def.columns ?? 0);
  const groundY = new Int16Array(columns);
  let seg = 0;
  for (let x = 0; x < columns; x++) {
    const xm = (x - def.takeoffEdgeX) * s;
    while (seg < pts.length - 2 && (pts[seg + 1] as [number, number])[0] <= xm) seg++;
    const a = pts[seg] as [number, number];
    const b = pts[Math.min(seg + 1, pts.length - 1)] as [number, number];
    let ym: number;
    if (xm <= a[0] || b[0] === a[0]) ym = a[1];
    else if (xm >= b[0]) ym = b[1];
    else ym = a[1] + ((b[1] - a[1]) * (xm - a[0])) / (b[0] - a[0]);
    groundY[x] = roundHalfAway(ym / s) + def.takeoffEdgeY;
  }
  const profile: HillProfile = {
    kr: def.kr,
    pk: def.pk,
    plsave: def.plsave,
    vxfinal: def.vxfinal,
    groundY,
    takeoffEdgeX: def.takeoffEdgeX,
    takeoffEdgeY: 0,
  };
  if (def.mapWidth !== undefined && def.mapWidth !== HILL_WIDTH) profile.width = def.mapWidth;
  if (def.startColumn !== undefined) profile.startColumn = def.startColumn;
  profile.takeoffEdgeY = ground(profile, def.takeoffEdgeX);
  return profile;
}

/** Playable width of a hill in sim columns (K5: originals 1024, drawn hills may be longer). */
export const hillWidth = (h: { width?: number }): number => h.width ?? HILL_WIDTH;

/** Sim pixel position → metres from the take-off edge (X right, Y down). */
export function toMeters(h: Pick<HillProfile, 'pk' | 'takeoffEdgeX' | 'takeoffEdgeY'>, x: number, y: number): [number, number] {
  const s = metersPerPixel(h);
  return [(x - h.takeoffEdgeX) * s, (y - h.takeoffEdgeY) * s];
}

/** Inverse of toMeters. */
export function toPixels(h: Pick<HillProfile, 'pk' | 'takeoffEdgeX' | 'takeoffEdgeY'>, xm: number, ym: number): [number, number] {
  const s = metersPerPixel(h);
  return [xm / s + h.takeoffEdgeX, ym / s + h.takeoffEdgeY];
}

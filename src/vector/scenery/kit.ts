// What every part of the scenery is built with: the painter, the colours, the season and its own random numbers. Pure.
import type { HillGeometry } from '../hill2/adapter';
import type { SeasonId, WeatherId } from '../light/styles';
import { Painter, Path, type Pt } from '../path';
import type { Rng } from '../rng';
import { isCountry, type CountryId } from './flags';
import { mix } from './tint';
import type { SceneryPalette } from './palette';

export interface Kit {
  g: Painter;
  pal: SceneryPalette;
  r: Rng;
  season: SeasonId;
  time: WeatherId;
  /** lamps and windows are on */
  lit: boolean;
}
/** how the jump itself is built; every hill has its own */
export interface HillBuild {
  /** the country the hill lies in: its flag over the start and the judges */
  country?: CountryId;
  /** what stands over the town, when it is not the landmark of the style */
  landmark?: LandmarkId;
  /** trestle = steel legs, slope = laid on the mountainside, piers = concrete piers */
  inrun: 'trestle' | 'slope' | 'piers';
  /** booth = cabin on a tower, hut = a house on the ground, under = a cabin hanging under the top of the inrun, open = a platform only,
   * modern = a glazed box on concrete legs, control = a concrete tower with a round glazed top, pagoda = a Japanese house on timber legs */
  start: 'booth' | 'hut' | 'under' | 'open' | 'modern' | 'control' | 'pagoda';
  /** number of legs or piers under the inrun; missing = as many as fit */
  legs?: number;
}
export const DEFAULT_BUILD: Readonly<HillBuild> = Object.freeze({ inrun: 'trestle', start: 'booth' });

const INRUNS: readonly unknown[] = ['trestle', 'slope', 'piers'];
const STARTS: readonly unknown[] = ['booth', 'hut', 'under', 'open', 'modern', 'control', 'pagoda'];
/** what can stand over a town (landmarks.ts) */
export const LANDMARKS = ['church', 'onion', 'kirk', 'stave', 'pagoda', 'lookout', 'mast', 'cityhall', 'castle', 'tower', 'none'] as const;
export type LandmarkId = (typeof LANDMARKS)[number];
/** the build of a recipe; anything unknown falls back to the default */
export function readBuild(raw: unknown): HillBuild | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const o = raw as Partial<HillBuild>;
  return {
    inrun: INRUNS.includes(o.inrun) ? o.inrun! : DEFAULT_BUILD.inrun,
    start: STARTS.includes(o.start) ? o.start! : DEFAULT_BUILD.start,
    ...(isCountry(o.country) ? { country: o.country } : {}),
    ...(LANDMARKS.includes(o.landmark!) ? { landmark: o.landmark! } : {}),
    ...(typeof o.legs === 'number' && Number.isFinite(o.legs) ? { legs: Math.max(1, Math.min(12, Math.round(o.legs))) } : {}),
  };
}

export type HillKit = Kit & { geo: HillGeometry; build: HillBuild };

export const isLit = (time: WeatherId): boolean => time === 'night' || time === 'dusk' || time === 'fog';

/** a straight bar between two points, `w` px thick, with its light upper-left edge */
export function bar(g: Painter, a: Pt, b: Pt, w: number, color: string, light?: string): void {
  g.line([a, b], color, w);
  if (light) {
    const dx = b[0] - a[0];
    const dy = b[1] - a[1];
    const l = Math.hypot(dx, dy) || 1;
    const nx = (dy / l) * w * 0.3 * (dx * dy < 0 || !dx ? -1 : 1);
    const ny = Math.abs((dx / l) * w * 0.3);
    g.line([[a[0] - Math.abs(nx), a[1] - ny], [b[0] - Math.abs(nx), b[1] - ny]], light, w * 0.34);
  }
}

/** masonry or concrete blocks inside a path; rows of `size` px, joints and a few lighter and darker stones */
export function blocks(k: Kit, shape: Path, box: readonly [number, number, number, number], size: number, tones: readonly string[]): void {
  const { g, r } = k;
  const [x0, y0, x1, y1] = box;
  g.fill(shape, tones[1]!);
  const dark = new Path();
  const light = new Path();
  const joints = new Path();
  const edge = new Path();
  for (let row = 0, y = y0; y < y1; row++, y += size) {
    joints.move(x0, y).line(x1, y);
    let x = x0 - (row % 2 ? size * 0.9 : 0);
    while (x < x1) {
      const w = size * r.range(1.5, 2.3);
      joints.move(x, y).line(x, y + size);
      edge.move(x + 0.3, y + 0.42).line(x + w - 0.3, y + 0.42);
      const v = r.next();
      if (v < 0.24) dark.rect(x, y, w, size);
      else if (v > 0.74) light.rect(x, y, w, size);
      x += w;
    }
  }
  g.fill(dark, mix(tones[1]!, tones[0]!, 0.35), shape);
  g.fill(light, mix(tones[1]!, tones[2]!, 0.55), shape);
  g.stroke(joints, tones[0]!, 0.36, {}, shape);
  g.stroke(edge, tones[2]!, 0.22, {}, shape);
}

/** a person standing on (x, y): `h` px tall, seen from the side or back */
export function person(g: Painter, x: number, y: number, h: number, coat: string, hat: string, skin: string, legs: string, arms: 'down' | 'up' | 'fore' = 'down'): void {
  const w = h * 0.3;
  g.poly([[x - w * 0.42, y - h * 0.48], [x + w * 0.42, y - h * 0.48], [x + w * 0.36, y], [x + w * 0.06, y], [x, y - h * 0.3], [x - w * 0.06, y], [x - w * 0.36, y]], legs);
  g.poly([[x - w * 0.5, y - h * 0.76], [x - w * 0.3, y - h * 0.82], [x + w * 0.3, y - h * 0.82], [x + w * 0.5, y - h * 0.76], [x + w * 0.5, y - h * 0.42], [x - w * 0.5, y - h * 0.42]], coat);
  const arm = h * 0.09;
  if (arms === 'up') g.line([[x + w * 0.4, y - h * 0.74], [x + w * 0.9, y - h * 0.98]], coat, arm, { cap: 'round' });
  else if (arms === 'fore') g.line([[x + w * 0.2, y - h * 0.72], [x + w * 0.7, y - h * 0.62], [x + w * 1.1, y - h * 0.76]], coat, arm, { cap: 'round', join: 'round' });
  else g.line([[x + w * 0.44, y - h * 0.74], [x + w * 0.52, y - h * 0.46]], mix(coat, '#101828', 0.25), arm, { cap: 'round' });
  g.fill(new Path().circle(x, y - h * 0.89, h * 0.09), skin);
  g.fill(new Path().move(x - h * 0.1, y - h * 0.9).cubic(x - h * 0.11, y - h * 1.03, x + h * 0.11, y - h * 1.03, x + h * 0.1, y - h * 0.9).close(), hat);
}

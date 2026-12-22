// Scenery 2.0, stage 1: ProfileAdapter. The ONLY door from the hill data to the new hill graphics: it reads the scene frame
// (physics profile split at the edge + guide lines, see ../input.ts) and hands out a frozen copy in grid px, plus the
// curves of frame.ts. It never writes: the profile, the guide lines and the pack config stay exactly as they are
// (docs/scenery/AUDIT.md §4). Pure, no DOM.
import type { ArtLine } from '../input';
import type { HillReport } from '../../sim';
import type { Fn } from '../curve';
import { hillLines, type HillLines, type SceneFrame } from '../frame';
import type { Pt } from '../path';

export type GuideRead = 'snow' | 'base-hill' | 'base-ramp' | 'ramp-pylon' | 'hill-supports' | 'hill-ground';
const READ: GuideRead[] = ['snow', 'base-hill', 'base-ramp', 'ramp-pylon', 'hill-supports', 'hill-ground'];

export interface HillMark {
  /** metres of chord from the edge (report) */
  m: number;
  /** on the landing line, grid px */
  x: number;
  y: number;
}

export interface HillGeometry {
  /** canvas (= viewBox of the profile SVG), grid px */
  readonly w: number;
  readonly h: number;
  /** metres per grid px (pk / 4) */
  readonly mPerPx: number;
  readonly kr: number;
  readonly hs: number;
  /** first x of the inrun, the take-off edge column, the end of the profile */
  readonly start: number;
  readonly edge: number;
  readonly end: number;
  /** top of the take-off edge */
  readonly edgeTop: Readonly<Pt>;
  /** the riding surfaces exactly as the physics reads them: polyline vertices of the SVG, grid px */
  readonly inrunTop: readonly Readonly<Pt>[];
  /** from the foot of the drop under the edge to the end of the run-out */
  readonly landingTop: readonly Readonly<Pt>[];
  /** profile and helper curves as y(x) (frame.ts) */
  readonly inrun: Fn;
  readonly landing: Fn;
  readonly profile: Fn;
  readonly rampBase: Fn;
  readonly lip: Fn;
  readonly bandBottom: Fn;
  readonly ground: Fn;
  /** the visual guide lines this builder uses (from the SVG, or computed by the editor rules) */
  readonly guides: Readonly<Partial<Record<GuideRead, Readonly<ArtLine>>>>;
  /** P / K / HS when a report is at hand (the game's analysis of the same profile) */
  readonly marks: Readonly<{ P: HillMark | null; K: HillMark | null; HS: HillMark | null }>;
  /** metres → grid px */
  px(m: number): number;
}

const freezePts = (pts: readonly Pt[]): readonly Readonly<Pt>[] => Object.freeze(pts.map((p) => Object.freeze([p[0], p[1]] as const)));

/** read-only view of a hill for the visual builder; `report` adds P / K / HS */
export function readHill(frame: SceneFrame, report?: HillReport | null): HillGeometry {
  const input = frame.input;
  const lines: HillLines = hillLines(input);
  const mPerPx = input.pk / 4;
  const edge = input.edge.x;
  const drop = lines.landing(edge);
  const landingTop: Pt[] = [[edge, drop], ...input.landing.filter((p) => p[0] > edge + 0.5)];
  const guides: Partial<Record<GuideRead, Readonly<ArtLine>>> = {};
  for (const id of READ) {
    const g = input.guides[id];
    if (g) guides[id] = Object.freeze({ pts: freezePts(g.pts) as ArtLine['pts'], closed: g.closed });
  }
  const mark = (p: { x: number; y: number } | null | undefined): HillMark | null => {
    if (!p) return null;
    const x = edge + p.x / mPerPx;
    return { m: Math.hypot(p.x, p.y), x, y: lines.landing(x) };
  };
  return Object.freeze({
    w: input.w,
    h: input.h,
    mPerPx,
    kr: input.kr,
    hs: input.hs,
    start: lines.start,
    edge,
    end: lines.end,
    edgeTop: Object.freeze([edge, input.edge.y] as const),
    inrunTop: freezePts(input.inrun),
    landingTop: freezePts(landingTop),
    inrun: lines.inrun,
    landing: lines.landing,
    profile: lines.profile,
    rampBase: lines.rampBase,
    lip: lines.lip,
    bandBottom: lines.bandBottom,
    ground: lines.ground,
    guides: Object.freeze(guides),
    marks: Object.freeze({ P: mark(report?.P), K: mark(report?.K), HS: mark(report?.HS) }),
    px: (m: number) => m / mPerPx,
  });
}

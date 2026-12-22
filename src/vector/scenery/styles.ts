// The scenery styles: what makes one landscape different from another, set by hand. A style is put together from the same parts
// (mountains.ts, valley.ts, homes.ts, landmarks.ts, flora.ts), its colours are in palette.ts. A hill adds only small deviations:
// its seed, how it is built, its country and, if it wants one, another landmark (kit.ts HillBuild).
import type { LeafKind } from './flora';
import type { HouseKind } from './homes';
import type { LandmarkId } from './kit';
import type { RidgePoint } from './mountains';
import type { SceneryId } from './palette';

/** one range of the far plane, back to front; heights are shares of the height the view leaves for mountains */
export type Mass =
  | { kind: 'range'; ridge: readonly RidgePoint[]; haze: number; /** top of the forest belt: winter, summer */ belt?: readonly [number, number]; detail?: boolean; falls?: readonly number[] }
  | { kind: 'fells'; ridge: readonly RidgePoint[]; haze: number; wooded: boolean; belt?: number }
  | { kind: 'cone'; at: number; half: number; high: number };

/** a fold of the valley: how far up on the screen, how much it swells, how much air lies over it, what grows there */
export interface Fold {
  up: number;
  swell: number;
  long: number;
  tree: number;
  air: number;
  cover?: 'spruce' | 'leaf' | 'open';
}

export interface Water {
  /** its far shore on the screen, px over the run-out */
  up: number;
  /** islands: along the plane 0..1, px below the far shore, width, height of the trees */
  islands: readonly (readonly [u: number, down: number, wide: number, tree: number])[];
  ferry?: readonly [u: number, down: number, wide: number];
}

export interface Town {
  form: 'village' | 'fronts' | 'city';
  at: readonly (readonly [u: number, wide: number, landmark: boolean])[];
  homes: readonly (readonly [kind: HouseKind, weight: number])[];
  landmark: LandmarkId;
  /** height of the landmark, px */
  tall: number;
  /** size of the houses */
  scale?: number;
  /** rows of houses (1 = only the closed front row); missing = by the width of the place */
  rows?: 1 | 2 | 3;
}

export interface SceneryStyle {
  /** the name in the editor */
  name: string;
  /** how much higher than in the mountains the horizon lies, px: room for open water */
  lift: number;
  mountains: readonly Mass[];
  folds: readonly Fold[];
  water?: Water;
  town: Town;
  /** broad-leaved trees among the spruces in front of the hill and behind it: kind and share */
  leaves?: { kind: LeafKind; front: number; back: number };
  /** snow on the trees behind the hill too (the far north) */
  frost?: boolean;
}

const VALLEY: readonly Fold[] = [
  { up: 80, swell: 15, long: 210, tree: 6, air: 0.5 },
  { up: 68, swell: 13, long: 160, tree: 8, air: 0.32 },
  { up: 57, swell: 10, long: 190, tree: 11, air: 0.15 },
];

export const STYLES: Readonly<Record<SceneryId, SceneryStyle>> = {
  tatra: {
    name: 'Tatry',
    lift: 0,
    mountains: [
      { kind: 'range', haze: 0.46, ridge: [[-0.08, 0.5], [0.1, 0.74], [0.24, 0.62], [0.41, 0.8], [0.62, 0.64], [0.72, 0.84], [0.86, 0.66], [0.98, 0.76], [1.1, 0.5]] },
      { kind: 'range', haze: 0.02, belt: [0.56, 0.66], detail: true, ridge: [[-0.12, 0.42], [0.13, 0.7], [0.3, 0.58], [0.55, 1], [0.76, 0.66], [0.9, 0.79], [1.14, 0.46]] },
    ],
    folds: VALLEY,
    town: { form: 'village', at: [[0.6, 172, true], [0.17, 76, false]], homes: [['timber', 6], ['plaster', 3], ['stone', 1]], landmark: 'church', tall: 52 },
  },
  alpy: {
    name: 'Alpy',
    lift: 4,
    mountains: [
      { kind: 'range', haze: 0.5, ridge: [[-0.1, 0.62], [0.06, 0.92], [0.18, 0.7], [0.32, 0.86], [0.46, 0.72], [0.6, 0.96], [0.74, 0.74], [0.88, 0.9], [1.1, 0.6]] },
      { kind: 'range', haze: 0.04, belt: [0.4, 0.46], detail: true, ridge: [[-0.1, 0.56], [0.08, 0.8], [0.2, 0.62], [0.33, 1.06], [0.5, 0.6], [0.64, 0.82], [0.76, 0.66], [0.88, 0.98], [1.12, 0.5]] },
    ],
    folds: [
      { up: 78, swell: 14, long: 190, tree: 6, air: 0.42 },
      { up: 64, swell: 16, long: 230, tree: 9, air: 0.2, cover: 'open' },
    ],
    town: { form: 'village', at: [[0.62, 150, true], [0.3, 66, false]], homes: [['timber', 5], ['plaster', 5]], landmark: 'onion', tall: 56, scale: 1.05 },
  },
  tyrol: {
    name: 'Miasto w Alpach',
    lift: 2,
    mountains: [
      { kind: 'range', haze: 0.42, ridge: [[-0.1, 0.8], [0.14, 0.98], [0.34, 0.8], [0.56, 1.02], [0.76, 0.82], [0.96, 0.96], [1.12, 0.78]] },
      { kind: 'range', haze: 0.04, belt: [0.5, 0.58], detail: true, ridge: [[-0.14, 0.62], [0.26, 0.86], [0.48, 0.68], [0.72, 0.92], [1.12, 0.6]] },
    ],
    folds: [{ up: 70, swell: 11, long: 170, tree: 8, air: 0.26 }],
    town: { form: 'fronts', at: [[0.6, 250, true], [0.12, 100, false]], homes: [['plaster', 1]], landmark: 'onion', tall: 62 },
  },
  julijskie: {
    name: 'Alpy Julijskie',
    lift: 24,
    mountains: [
      { kind: 'range', haze: 0.48, ridge: [[-0.1, 0.5], [0.12, 0.78], [0.3, 0.6], [0.5, 0.7], [0.66, 0.58], [0.84, 0.82], [1.1, 0.5]] },
      { kind: 'range', haze: 0.05, belt: [0.42, 0.5], detail: true, ridge: [[-0.14, 0.4], [0.1, 0.62], [0.24, 0.5], [0.38, 0.82], [0.44, 0.76], [0.53, 1], [0.6, 0.86], [0.67, 0.92], [0.86, 0.5], [0.97, 0.68], [1.16, 0.4]] },
    ],
    folds: [
      { up: 84, swell: 14, long: 200, tree: 6, air: 0.34 },
      { up: 72, swell: 8, long: 150, tree: 8, air: 0.18 },
    ],
    water: { up: 73, islands: [[0.74, 13, 58, 8]] },
    town: { form: 'village', at: [[0.52, 84, true], [0.14, 50, false]], homes: [['plaster', 7], ['timber', 3]], landmark: 'castle', tall: 42 },
    leaves: { kind: 'round', front: 0.14, back: 0.12 },
  },
  beskidy: {
    name: 'Beskidy',
    lift: 0,
    mountains: [
      { kind: 'fells', wooded: true, haze: 0.5, ridge: [[-0.1, 0.5], [0.14, 0.72], [0.34, 0.54], [0.56, 0.8], [0.8, 0.56], [0.98, 0.7], [1.16, 0.48]] },
      { kind: 'fells', wooded: true, haze: 0.2, ridge: [[-0.2, 0.34], [0.26, 0.6], [0.5, 0.42], [0.82, 0.66], [1.2, 0.36]] },
    ],
    folds: [
      { up: 72, swell: 13, long: 190, tree: 7, air: 0.28, cover: 'leaf' },
      { up: 60, swell: 12, long: 220, tree: 9, air: 0.12, cover: 'open' },
    ],
    town: { form: 'village', at: [[0.6, 130, true], [0.24, 74, false], [0.9, 60, false]], homes: [['cabin', 6], ['timber', 2]], landmark: 'church', tall: 46, scale: 0.95 },
    leaves: { kind: 'round', front: 0.34, back: 0.3 },
  },
  schwarzwald: {
    name: 'Schwarzwald',
    lift: 6,
    mountains: [
      { kind: 'fells', wooded: true, haze: 0.56, ridge: [[-0.1, 0.44], [0.2, 0.58], [0.42, 0.46], [0.7, 0.62], [1.12, 0.42]] },
      { kind: 'fells', wooded: true, haze: 0.34, ridge: [[-0.2, 0.3], [0.08, 0.48], [0.36, 0.32], [0.54, 0.46], [0.78, 0.3], [0.98, 0.5], [1.2, 0.3]] },
    ],
    folds: [
      { up: 78, swell: 12, long: 150, tree: 7, air: 0.44 },
      { up: 68, swell: 11, long: 180, tree: 10, air: 0.24 },
      { up: 58, swell: 9, long: 210, tree: 14, air: 0.08 },
    ],
    town: { form: 'village', at: [[0.6, 168, true], [0.16, 80, false]], homes: [['farm', 5], ['framed', 6]], landmark: 'church', tall: 50, scale: 1.2 },
  },
  jeziora: {
    name: 'Jeziora',
    lift: 26,
    mountains: [
      { kind: 'fells', wooded: true, haze: 0.62, ridge: [[-0.1, 0.24], [0.2, 0.36], [0.44, 0.26], [0.66, 0.42], [0.86, 0.28], [1.1, 0.34], [1.3, 0.2]] },
      { kind: 'fells', wooded: true, haze: 0.4, ridge: [[-0.2, 0.18], [0.1, 0.28], [0.34, 0.14], [0.52, 0.24], [0.76, 0.14], [0.94, 0.3], [1.2, 0.14]] },
    ],
    folds: [{ up: 78, swell: 7, long: 170, tree: 5, air: 0.34 }],
    water: { up: 77, islands: [[0.2, 7, 74, 5], [0.52, 11, 104, 7], [0.86, 6, 60, 5], [0.38, 24, 88, 10], [0.74, 27, 96, 11]] },
    town: { form: 'village', at: [[0.66, 104, true], [0.16, 46, false]], homes: [['cabin', 1]], landmark: 'kirk', tall: 44, scale: 0.92 },
    leaves: { kind: 'birch', front: 0.26, back: 0.1 },
  },
  fiord: {
    name: 'Fiord',
    lift: 24,
    mountains: [
      { kind: 'range', haze: 0.5, ridge: [[-0.1, 0.4], [0.16, 0.72], [0.34, 0.5], [0.5, 0.82], [0.66, 0.56], [0.82, 0.76], [1.1, 0.4]] },
      { kind: 'range', haze: 0.05, belt: [0.3, 0.42], detail: true, falls: [0.14, 0.9], ridge: [[-0.2, 0.7], [-0.02, 0.92], [0.1, 0.82], [0.17, 0.94], [0.42, 0.03], [0.5, 0.06], [0.58, 0.03], [0.76, 0.86], [0.84, 0.78], [0.94, 1.04], [1.2, 0.7]] },
    ],
    folds: [],
    water: { up: 74, islands: [[0.62, 15, 66, 6]], ferry: [0.44, 17, 34] },
    town: { form: 'village', at: [[0.68, 122, true], [0.2, 52, false]], homes: [['cabin', 1]], landmark: 'stave', tall: 40, scale: 0.95 },
    leaves: { kind: 'birch', front: 0.14, back: 0.05 },
  },
  miasto: {
    name: 'Miasto nad fiordem',
    lift: 22,
    mountains: [
      { kind: 'fells', wooded: true, haze: 0.6, ridge: [[-0.1, 0.3], [0.18, 0.46], [0.4, 0.3], [0.62, 0.42], [0.86, 0.26], [1.02, 0.4], [1.2, 0.26]] },
      { kind: 'fells', wooded: true, haze: 0.36, ridge: [[-0.2, 0.2], [0.04, 0.32], [0.34, 0.12], [0.5, 0.16], [0.7, 0.1], [0.96, 0.3], [1.2, 0.18]] },
    ],
    folds: [{ up: 72, swell: 5, long: 160, tree: 5, air: 0.3 }],
    water: { up: 73, islands: [[0.14, 10, 70, 6], [0.4, 20, 56, 7]], ferry: [0.3, 13, 30] },
    town: { form: 'city', at: [[0.66, 270, true]], homes: [['cabin', 1]], landmark: 'cityhall', tall: 44 },
    leaves: { kind: 'birch', front: 0.12, back: 0.06 },
  },
  laponia: {
    name: 'Laponia',
    lift: 6,
    mountains: [
      { kind: 'fells', wooded: false, haze: 0.42, belt: 0.16, ridge: [[-0.1, 0.3], [0.12, 0.48], [0.36, 0.3], [0.54, 0.44], [0.74, 0.3], [0.94, 0.5], [1.16, 0.3]] },
      { kind: 'fells', wooded: false, haze: 0.08, belt: 0.24, ridge: [[-0.2, 0.2], [0.3, 0.66], [0.56, 0.26], [0.84, 0.44], [1.2, 0.2]] },
    ],
    folds: [
      { up: 72, swell: 9, long: 180, tree: 7, air: 0.3 },
      { up: 60, swell: 12, long: 240, tree: 10, air: 0.1, cover: 'open' },
    ],
    town: { form: 'village', at: [[0.6, 78, true], [0.2, 40, false]], homes: [['cabin', 1]], landmark: 'lookout', tall: 56, scale: 0.95 },
    leaves: { kind: 'birch', front: 0.12, back: 0 },
    frost: true,
  },
  japonia: {
    name: 'Japonia',
    lift: 0,
    mountains: [
      { kind: 'cone', at: 0.52, half: 0.4, high: 1.02 },
      { kind: 'fells', wooded: true, haze: 0.42, ridge: [[-0.2, 0.44], [0.1, 0.58], [0.36, 0.3], [0.5, 0.36], [0.68, 0.28], [0.94, 0.5], [1.2, 0.4]] },
    ],
    folds: VALLEY.map((f, i) => (i === 1 ? { ...f, cover: 'leaf' as const, up: 66 } : f)),
    town: { form: 'village', at: [[0.62, 128, true], [0.2, 70, false]], homes: [['minka', 1]], landmark: 'pagoda', tall: 62 },
    leaves: { kind: 'blossom', front: 0.2, back: 0.08 },
  },
  skaliste: {
    name: 'Góry Skaliste',
    lift: 18,
    mountains: [
      { kind: 'range', haze: 0.52, ridge: [[-0.1, 0.6], [0.2, 0.86], [0.42, 0.66], [0.64, 0.84], [0.8, 0.68], [0.96, 0.88], [1.14, 0.56]] },
      { kind: 'range', haze: 0.04, belt: [0.44, 0.5], detail: true, ridge: [[-0.14, 0.5], [0.06, 0.78], [0.22, 0.58], [0.44, 1.08], [0.7, 0.56], [0.82, 0.74], [1.12, 0.46]] },
    ],
    folds: [
      { up: 84, swell: 14, long: 220, tree: 6, air: 0.36 },
      { up: 70, swell: 9, long: 170, tree: 9, air: 0.18 },
    ],
    water: { up: 66, islands: [[0.3, 12, 70, 11]] },
    town: { form: 'village', at: [[0.62, 100, false], [0.16, 48, false]], homes: [['stone', 6], ['timber', 3]], landmark: 'none', tall: 40, scale: 1.12 },
  },
  adirondack: {
    name: 'Adirondack',
    lift: 22,
    mountains: [
      { kind: 'fells', wooded: true, haze: 0.56, ridge: [[-0.1, 0.5], [0.16, 0.72], [0.38, 0.5], [0.6, 0.66], [0.8, 0.5], [1, 0.74], [1.2, 0.46]] },
      { kind: 'fells', wooded: true, haze: 0.3, ridge: [[-0.2, 0.3], [0.32, 0.52], [0.54, 0.26], [0.74, 0.4], [0.9, 0.28], [1.04, 0.44], [1.24, 0.26]] },
    ],
    folds: [{ up: 78, swell: 9, long: 170, tree: 7, air: 0.26, cover: 'leaf' }],
    water: { up: 73, islands: [[0.34, 10, 84, 7], [0.8, 18, 60, 8]] },
    town: { form: 'village', at: [[0.62, 124, true], [0.18, 50, false]], homes: [['cabin', 5], ['stone', 4]], landmark: 'kirk', tall: 44 },
    leaves: { kind: 'round', front: 0.32, back: 0.28 },
  },
  dolina: {
    name: 'Dolina Planicy',
    lift: 4,
    mountains: [
      { kind: 'range', haze: 0.46, ridge: [[-0.1, 0.5], [0.2, 0.62], [0.34, 0.5], [0.5, 0.96], [0.6, 0.62], [0.74, 0.7], [1.1, 0.5]] },
      { kind: 'range', haze: 0.03, belt: [0.4, 0.48], detail: true, ridge: [[-0.24, 0.8], [-0.04, 1.06], [0.08, 0.84], [0.18, 0.96], [0.46, 0.18], [0.54, 0.24], [0.62, 0.18], [0.8, 0.86], [0.88, 0.76], [1, 1.02], [1.2, 0.7]] },
    ],
    folds: [
      { up: 78, swell: 16, long: 260, tree: 7, air: 0.36 },
      { up: 66, swell: 13, long: 200, tree: 10, air: 0.2 },
      { up: 55, swell: 9, long: 170, tree: 13, air: 0.08 },
    ],
    town: { form: 'village', at: [[0.62, 84, true]], homes: [['plaster', 5], ['timber', 5]], landmark: 'church', tall: 46, rows: 2 },
  },
  karkonosze: {
    name: 'Karkonosze',
    lift: 2,
    mountains: [
      { kind: 'fells', wooded: false, haze: 0.44, belt: 0.3, ridge: [[-0.1, 0.5], [0.16, 0.62], [0.36, 0.56], [0.52, 0.92], [0.64, 0.58], [0.86, 0.68], [1.16, 0.5]] },
      { kind: 'fells', wooded: false, haze: 0.14, belt: 0.36, ridge: [[-0.2, 0.44], [0.12, 0.6], [0.44, 0.4], [0.78, 0.56], [1.2, 0.4]] },
    ],
    folds: [
      { up: 74, swell: 12, long: 210, tree: 7, air: 0.32 },
      { up: 62, swell: 13, long: 250, tree: 10, air: 0.12, cover: 'open' },
    ],
    town: { form: 'village', at: [[0.6, 104, true], [0.2, 52, false]], homes: [['cabin', 7], ['framed', 2]], landmark: 'lookout', tall: 54, rows: 2 },
    leaves: { kind: 'round', front: 0.12, back: 0.1 },
  },
  dolomity: {
    name: 'Dolomity',
    lift: 4,
    mountains: [
      { kind: 'range', haze: 0.5, ridge: [[-0.1, 0.5], [0.12, 0.7], [0.3, 0.56], [0.5, 0.74], [0.7, 0.54], [0.9, 0.72], [1.1, 0.5]] },
      { kind: 'range', haze: 0.03, belt: [0.36, 0.42], detail: true, ridge: [[-0.12, 0.46], [0.05, 0.62], [0.17, 0.5], [0.24, 0.88], [0.29, 0.76], [0.34, 1.02], [0.39, 0.72], [0.45, 0.9], [0.52, 0.48], [0.7, 0.56], [0.77, 0.5], [0.83, 0.86], [0.88, 0.7], [0.94, 0.8], [1.12, 0.44]] },
    ],
    folds: [
      { up: 78, swell: 13, long: 200, tree: 6, air: 0.38, cover: 'open' },
      { up: 64, swell: 13, long: 230, tree: 9, air: 0.18 },
    ],
    town: { form: 'village', at: [[0.62, 128, true], [0.22, 58, false]], homes: [['plaster', 6], ['timber', 4]], landmark: 'onion', tall: 58 },
    leaves: { kind: 'round', front: 0.1, back: 0.06 },
  },
  preria: {
    name: 'Calgary',
    lift: 10,
    mountains: [
      { kind: 'range', haze: 0.34, belt: [0.16, 0.18], detail: true, ridge: [[-0.1, 0.4], [0.06, 0.6], [0.17, 0.46], [0.3, 0.72], [0.4, 0.52], [0.54, 0.66], [0.64, 0.48], [0.78, 0.76], [0.9, 0.52], [1.02, 0.64], [1.14, 0.42]] },
      { kind: 'fells', wooded: false, haze: 0.22, belt: 0.06, ridge: [[-0.2, 0.2], [0.18, 0.3], [0.5, 0.18], [0.84, 0.28], [1.2, 0.16]] },
    ],
    folds: [
      { up: 70, swell: 9, long: 260, tree: 6, air: 0.26, cover: 'open' },
    ],
    town: { form: 'city', at: [[0.66, 230, true]], homes: [['cabin', 1]], landmark: 'tower', tall: 96 },
    leaves: { kind: 'birch', front: 0.34, back: 0.3 },
  },
};

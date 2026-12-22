// Modern A2: presets of the classic (SJ3-shaped) profile generator. The "odtworzenie" ones are the parameters measured on the
// original by classicMeasure.ts (classicParamsOf, checked by classicProfile.test.ts) at the original's own grid scale.
import { CLASSIC_DEFAULTS, type ClassicParams } from './classicProfile';

export interface ClassicPreset {
  id: string;
  label: string;
  source: string;
  params: ClassicParams;
}

const make = (p: Partial<ClassicParams> & Pick<ClassicParams, 'name' | 'k'>): ClassicParams => ({ ...CLASSIC_DEFAULTS, ...p });
const AUTO = 'Wszystko z median 20 skoczni SJ3 przeliczonych na K; skala siatki z reguły 0,25 m na jednostkę od K 120 (niżej 0,25·(K/120)^0,4).';
const REBUILD = (name: string): string => `Odtworzenie kształtu ${name} z SJ3: parametry zmierzone na oryginale (src/testdata/hills-v1), skala siatki oryginału (pk/4).`;

export const CLASSIC_PRESETS: readonly ClassicPreset[] = [
  { id: 'k15', label: 'K15 · mini', source: AUTO, params: make({ name: 'K15', k: 15 }) },
  { id: 'k40', label: 'K40 · mała', source: AUTO, params: make({ name: 'K40', k: 40 }) },
  { id: 'k90', label: 'K90 · normalna', source: AUTO, params: make({ name: 'K90', k: 90 }) },
  { id: 'k120', label: 'K120 · duża', source: AUTO, params: make({ name: 'K120', k: 120 }) },
  { id: 'k120-uphill', label: 'K120 · wybieg pod górę', source: `${AUTO} Wybieg −6° (jak Wisła, Innsbruck).`, params: make({ name: 'K120 pod górę', k: 120, outrunDeg: -6 }) },
  { id: 'k185', label: 'K185 · mamut', source: AUTO, params: make({ name: 'K185', k: 185 }) },
  { id: 'k240', label: 'K240 · mamut', source: AUTO, params: make({ name: 'K240', k: 240 }) },
  {
    id: 'sj3-kuopio', label: 'Kuopio K120 · odtworzenie SJ3', source: REBUILD('Kuopio'),
    params: make({ name: 'Kuopio (odtworzenie)', k: 120, knollLen: 63.3, slopeDeg: 36.3, flattenAt: 129.2, tailLen: 50.5, step: 1.78, flatLen: 9.1, inrunLen: 60.5, inrunDeg: 29, mPerUnit: 0.2225 }),
  },
  {
    id: 'sj3-chamonix', label: 'Chamonix K95 · odtworzenie SJ3 (krótki stół)', source: REBUILD('Chamonix'),
    params: make({ name: 'Chamonix (odtworzenie)', k: 95, knollLen: 45, slopeDeg: 35.4, flattenAt: 103.5, tailLen: 65.8, step: 1.523, flatLen: 7.2, inrunLen: 63.7, inrunDeg: 26.5, mPerUnit: 0.2175 }),
  },
  {
    id: 'sj3-lillehammer', label: 'Lillehammer K120 · odtworzenie SJ3 (długi stół)', source: REBUILD('Lillehammer'),
    params: make({ name: 'Lillehammer (odtworzenie)', k: 120, knollLen: 73, slopeDeg: 34.7, flattenAt: 137.2, tailLen: 41, step: 2.025, flatLen: 11.9, inrunLen: 63.2, inrunDeg: 26.8, mPerUnit: 0.225 }),
  },
  {
    id: 'sj3-otepaa', label: 'Otepää K70 · odtworzenie SJ3', source: REBUILD('Otepää'),
    params: make({ name: 'Otepää (odtworzenie)', k: 70, knollLen: 41.5, slopeDeg: 37, flattenAt: 75.7, tailLen: 73, step: 1.665, flatLen: 6.7, inrunLen: 47.7, inrunDeg: 29, mPerUnit: 0.185 }),
  },
  {
    id: 'sj3-planica', label: 'Planica K185 · odtworzenie SJ3', source: REBUILD('Planica'),
    params: make({ name: 'Planica (odtworzenie)', k: 185, knollLen: 74.3, slopeDeg: 36.3, flattenAt: 206.2, tailLen: 27.5, step: 1.59, flatLen: 9, inrunLen: 61.5, inrunDeg: 29.1, mPerUnit: 0.265 }),
  },
];

export const classicPresetById = (id: string): ClassicPreset | undefined => CLASSIC_PRESETS.find((p) => p.id === id);

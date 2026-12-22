// Modern plan, step A: presets of the FIS profile generator. Where each number comes from is in docs/09_GENERATOR_PROFILU.md §4.
import { FIS_DEFAULTS, SJ3_FLAT_M, type FisParams } from './fisProfile';

export interface FisPreset {
  id: string;
  label: string;
  /** where the numbers come from (shown in the editor) */
  source: string;
  params: FisParams;
}

const make = (p: Partial<FisParams> & Pick<FisParams, 'name' | 'w' | 'hs'>): FisParams => ({ ...FIS_DEFAULTS, ...p });

export const FIS_PRESETS: readonly FisPreset[] = [
  {
    id: 'ruka-hs142',
    label: 'Ruka (Kuusamo) HS142 · certyfikat skoczni',
    source: 'Certyfikat skoczni nr 61/FIN 1 (10.11.2022). Stół poziomy 9,1 m jak Kuopio w SJ3 (certyfikat: t 6,75 m, α 10,8° — do włączenia opcją „stół pod kątem α”). Szacunki: r2L 130 m (dobrane tak, by zU = 92,19 m jak w certyfikacie; certyfikat nie podaje rL ani r2L), kąt wybiegu −3° (certyfikat: „sloping up” bez kąta).',
    params: make({
      name: 'Ruka HS142', w: 120, hs: 142, h: 59.25, n: 103.05, s: 3.5, l1: 30, l2: 22, betaP: 38, beta: 36.9, betaL: 32.3,
      r2: 135, r2L: 130, flatLen: SJ3_FLAT_M.kuopio, e: 98.83, es: 31.68, gateStep: 0.56, t: 6.75, gamma: 35, alpha: 10.8, r1: 103, v0: 24.7, a: 80, outrunDeg: -3,
      top: 'platform', topLen: 4,
    }),
  },
  {
    id: 'planica-hs240',
    label: 'Planica (Letalnica) HS240 · mamut',
    source: 'Stół poziomy 9,0 m jak Planica w SJ3. Wikipedia (Letalnica bratov Gorišek, parametry z certyfikatu 2020, niezweryfikowane z oryginałem): K200, HS240, rozbieg 133,8 m, γ 35,1°, t 8 m, α 11,5°, s 2,93 m, kąt lądowania 33,2°. Reszta z normy i szacunków; h/n 0,55 (szacunek: przy środku pasma bula nie jest wypukła).',
    params: make({ name: 'Planica HS240', flatLen: SJ3_FLAT_M.planica, w: 200, hs: 240, hn: 0.55, e: 133.8, gamma: 35.1, t: 8, alpha: 11.5, s: 2.93, beta: 33.2, top: 'extend', topLen: 12 }),
  },
  {
    id: 'norm-hs100',
    label: 'K90 HS100 · skocznia normalna z normy',
    source: 'Stół poziomy 7,2 m (krótki, jak Chamonix w SJ3). Wszystko z normy 2018 (HS = w/0,9, α, h/n, βP, β0) i szacunków docs/09.',
    params: make({ name: 'K90 HS100', w: 90, hs: 100, flatLen: SJ3_FLAT_M.chamonix }),
  },
  {
    id: 'uphill-hs134',
    label: 'K120 HS134 · wybieg pod górę (przykład)',
    source: 'Stół poziomy 11,9 m (długi, jak Lillehammer w SJ3). Przykład wybiegu pod górę (jak Wisła, Innsbruck): norma i szacunki, kąt wybiegu −6°, wybieg 70 m.',
    params: make({ name: 'K120 HS134 pod górę', w: 120, hs: 134, outrunDeg: -6, a: 70, flatLen: SJ3_FLAT_M.lillehammer }),
  },
  {
    id: 'norm-hs33',
    label: 'K30 HS33 · mała',
    source: 'Stół poziomy 6,7 m (najkrótszy w SJ3, Otepää). Norma 2018 i szacunki docs/09 (γ 30° dla w < 30 m nie obowiązuje, w = 30: 35°; tu ręcznie 32°).',
    params: make({ name: 'K30 HS33', w: 30, hs: 33, flatLen: SJ3_FLAT_M.otepaa, gamma: 32, top: 'cut', topLen: 0 }),
  },
  {
    id: 'norm-hs17',
    label: 'K15 HS17 · mini',
    source: 'Stół poziomy 6,7 m (jak Otepää w SJ3). Norma 2018 (skocznia dla początkujących: γ ≤ 32°) i szacunki docs/09; s = 1 m (minimum gry).',
    params: make({ name: 'K15 HS17', w: 15, hs: 17, flatLen: SJ3_FLAT_M.otepaa, top: 'cut', topLen: 0 }),
  },
];

export const presetById = (id: string): FisPreset | undefined => FIS_PRESETS.find((p) => p.id === id);

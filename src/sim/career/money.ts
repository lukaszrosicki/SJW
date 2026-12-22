// Money (docs/23 §8): prizes for the places and a sponsor per season. Salaries and equipment spend it; no debt.
import { wcPoints } from '../competition';
import type { CareerLevel } from './model';

export const START_MONEY = 1000;
/** money for one World Cup style place point (SJ3 100, 80, 60 …) */
export const PRIZE_PER_POINT: Record<CareerLevel, number> = { jun: 4, fis: 8, coc: 15, wc: 60 };
export const SPONSOR: Record<CareerLevel, number> = { jun: 1000, fis: 3000, coc: 8000, wc: 20000 };

export const prize = (level: CareerLevel, place: number | null): number => (place === null ? 0 : wcPoints(place) * PRIZE_PER_POINT[level]);

/** paid at the start of a season; `lastRank` = the overall place of the season before (null: the first one) */
export const sponsor = (level: CareerLevel, lastRank: number | null): number =>
  Math.round(SPONSOR[level] * (lastRank === null ? 1 : lastRank <= 3 ? 1.5 : lastRank <= 10 ? 1.25 : 1));

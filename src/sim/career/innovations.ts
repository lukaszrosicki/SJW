// Innovations (docs/23 §7.1): only with an innovator in the staff and only in the World Cup. A temporary modifier with a risk
// of disqualification at the equipment control; the player may switch it off before a competition.
import { Rng } from '../core';
import { jumpSeed, rank, wcPoints, type EventEntry } from '../competition';
import type { ModernMods } from '../modern';
import { traitWeight } from './coaches';
import type { ActiveInnovation, CareerState } from './model';

export interface Innovation {
  id: string;
  name: string;
  /** factors on top of the jump's mods: ×(1 + x) */
  gain: { lift?: number; drag?: number; speed?: number; push?: number };
  /** competitions it lasts */
  lasts: number;
  /** chance of a disqualification per competition */
  risk: number;
}

export const INNOVATIONS: readonly Innovation[] = [
  { id: 'suit-cut', name: 'Nowy krój kombinezonu', gain: { lift: 0.04 }, lasts: 4, risk: 0.12 },
  { id: 'wing-seams', name: 'Szwy „skrzydłowe”', gain: { drag: -0.05 }, lasts: 5, risk: 0.15 },
  { id: 'ski-geometry', name: 'Nowa geometria nart', gain: { speed: 0.007 }, lasts: 4, risk: 0.08 },
  { id: 'boot-hinge', name: 'Zawias w butach', gain: { push: 0.1 }, lasts: 3, risk: 0.06 },
];

export const innovationById = (id: string): Innovation | undefined => INNOVATIONS.find((i) => i.id === id);

/** a new proposal every this many competitions (when none is running) */
export const OFFER_EVERY = 4;
/** the controls are twice as strict at the championships */
export const MAJOR_FACTOR = 2;

/** the proposal before competition `index` of the season; the newest running innovation counts */
export function offerInnovation(c: CareerState, index: number): CareerState {
  if (c.level !== 'wc' || c.innovations.length || traitWeight(c, 'innovator') === 0 || index % OFFER_EVERY !== 0) return c;
  const rng = new Rng(jumpSeed(c.seed, 700 + index, c.seasonYear));
  const pick = INNOVATIONS[rng.rand(INNOVATIONS.length)] as Innovation;
  return { ...c, innovations: [{ id: pick.id, left: pick.lasts, on: true }] };
}

export const toggleInnovation = (c: CareerState, id: string, on: boolean): CareerState => ({
  ...c, innovations: c.innovations.map((i) => (i.id === id ? { ...i, on } : i)),
});

const active = (c: CareerState): [ActiveInnovation, Innovation][] =>
  c.innovations.flatMap((a) => {
    const i = innovationById(a.id);
    return i && a.on && a.left > 0 ? [[a, i] as [ActiveInnovation, Innovation]] : [];
  });

/** the mods with the running innovations; an innovator as assistant gives half of the gain */
export function withInnovations(c: CareerState, mods: ModernMods): ModernMods {
  const w = traitWeight(c, 'innovator');
  return active(c).reduce((m, [, i]) => ({
    ...m,
    liftMul: m.liftMul * (1 + (i.gain.lift ?? 0) * w),
    dragMul: m.dragMul * (1 + (i.gain.drag ?? 0) * w),
    speedMul: m.speedMul * (1 + (i.gain.speed ?? 0) * w),
    pushMul: m.pushMul * (1 + (i.gain.push ?? 0) * w),
  }), mods);
}

/** the chance of a disqualification in the next competition, shown to the player before it */
export function dqRisk(c: CareerState, major = false): number {
  const technician = 1 - 0.3 * traitWeight(c, 'technician');
  const clean = active(c).reduce((p, [, i]) => p * (1 - Math.min(1, i.risk * (major ? MAJOR_FACTOR : 1) * technician)), 1);
  return 1 - clean;
}

/** the control of competition `index`: the same career and competition give the same answer */
export const isDisqualified = (c: CareerState, index: number, major = false): boolean =>
  new Rng(jumpSeed(c.seed, 800 + index, c.seasonYear)).next() < dqRisk(c, major);

/** the competition is over: the innovations get one competition older */
export const ageInnovations = (c: CareerState): CareerState => ({
  ...c, innovations: c.innovations.map((i) => ({ ...i, left: i.left - 1 })).filter((i) => i.left > 0),
});

/** the result without `id`: the finalists behind move up and the place points are counted again */
export function disqualify(result: readonly EventEntry[], id: number): EventEntry[] {
  const finalists = result.filter((e) => e.wc > 0 && e.id !== id);
  const places = new Map(rank(finalists).map((r) => [r.id, wcPoints(r.rank)]));
  return result.filter((e) => e.id !== id).map((e) => ({ ...e, wc: places.get(e.id) ?? 0 }));
}

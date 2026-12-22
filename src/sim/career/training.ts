// Training (docs/23 §5.2): training points for every competition and for the break between the seasons, spent by the plan of
// the season. Coach, age and form multiply them; a higher skill is dearer.
import { SKILLS, SKILL_MAX, type CareerLevel, type SkillId, type Skills, type TrainingPlan } from './model';

/** training points of a competition at an average place */
export const EVENT_PT: Record<CareerLevel, number> = { jun: 4.5, fis: 3.5, coc: 3.5, wc: 2 };
/** the training camp between the seasons */
export const BREAK_PT = 20;
/** shares of the plan: main goal, second goal, the rest spread over the other three */
export const PLAN_SHARE = { main: 0.5, second: 0.3, rest: 0.2 } as const;
/** decision 5: a run of good results gives a short bonus, at most this */
export const FORM_MAX = 1.2;

export const PEAK_FROM = 24;
export const DECLINE_FROM = 31;
/** skill lost per season from DECLINE_FROM on */
export const DECLINE: Skills = { inrun: 3, takeoff: 1.5, flight: 1.5, landing: 1.5, stamina: 3 };

/** place 1 → ×1.5, last of the field or not started → ×0.5 */
export const placeFactor = (place: number | null, field = 75): number =>
  place === null ? 0.5 : 0.5 + Math.max(0, (field - place) / (field - 1));

/** `places` = the last results, newest last: every top 10 of the last three adds a third of the bonus */
export const formFactor = (places: readonly (number | null)[]): number =>
  1 + ((FORM_MAX - 1) * places.slice(-3).filter((p) => p !== null && p <= 10).length) / 3;

/** `delay`: years the age curve is shifted (the longevity school) */
export function ageFactor(age: number, delay = 0): number {
  if (age < PEAK_FROM) return 1.2;
  return age - delay < DECLINE_FROM ? 1 : 0.5;
}

/** points of training one skill point costs */
export const skillCost = (skill: number): number => (skill < 50 ? 1 : skill < 70 ? 1.5 : skill < 85 ? 2.5 : 4);

function raise(skill: number, pt: number): number {
  let v = skill;
  let left = pt;
  // step by step, so that a large sum pays the higher prices on the way
  while (left > 0 && v < SKILL_MAX) {
    const cost = skillCost(v);
    const step = Math.min(1, left / cost, SKILL_MAX - v);
    v += step;
    left -= step * cost;
  }
  return Math.round(v * 100) / 100;
}

/** `mult` per skill: the coaches (K2b), the age and the form */
export function train(skills: Skills, plan: TrainingPlan, pt: number, mult: (s: SkillId) => number = () => 1): Skills {
  const second = plan.second === plan.main ? null : plan.second;
  const rest = SKILLS.filter((s) => s !== plan.main && s !== second);
  const share = (s: SkillId): number => {
    if (s === plan.main) return second ? PLAN_SHARE.main : PLAN_SHARE.main + PLAN_SHARE.second;
    return s === second ? PLAN_SHARE.second : PLAN_SHARE.rest / rest.length;
  };
  return Object.fromEntries(SKILLS.map((s) => [s, raise(skills[s], pt * share(s) * mult(s))])) as Skills;
}

/** the season that passed at `age`: what age takes away (`slow` < 1: the physiologist) */
export function decline(skills: Skills, age: number, delay = 0, slow = 1): Skills {
  if (age - delay < DECLINE_FROM) return skills;
  return Object.fromEntries(SKILLS.map((s) => [s, Math.max(0, Math.round((skills[s] - DECLINE[s] * slow) * 100) / 100)])) as Skills;
}

/** after a competition: what it adds to the tiredness (`added` < 1: a full set of equipment); stamina recovers the earlier one */
export const nextFatigue = (fatigue: number, stamina: number, added = 1): number =>
  Math.round(Math.min(1, fatigue * (0.7 - (0.4 * stamina) / SKILL_MAX) + 0.25 * added) * 1000) / 1000;

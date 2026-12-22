// Coaches (docs/23 §7): a head coach and an assistant (half the effect). A level of 1–5 multiplies the training, a trait gives
// something and takes something. The market of a season comes from the career seed.
import { Rng } from '../core';
import { generateFictional, jumpSeed } from '../competition';
import type { CareerLevel, CareerState, CoachContract, SkillId } from './model';

export const TRAITS = ['mentor', 'technician', 'physio', 'innovator', 'longevity'] as const;
export type Trait = (typeof TRAITS)[number];
export const TRAIT_NAME: Record<Trait, string> = {
  mentor: 'Mentor młodych', technician: 'Technik', physio: 'Fizjolog', innovator: 'Innowator', longevity: 'Szkoła długowieczności',
};

export interface Coach {
  id: string;
  name: string;
  country: string;
  level: number;
  trait: Trait;
  /** per season */
  salary: number;
}

export const LEVEL_MULT: readonly number[] = [1.05, 1.1, 1.2, 1.3, 1.4];
const SALARY: readonly number[] = [500, 1500, 4000, 10000, 20000];
const SALARY_FACTOR: Record<Trait, number> = { mentor: 1, technician: 1, physio: 1.5, innovator: 1.8, longevity: 1.2 };
/** the best coach level a career level can hire */
export const COACH_CAP: Record<CareerLevel, number> = { jun: 2, fis: 3, coc: 4, wc: 5 };
/** reputation: a level 5 coach comes after an overall place this good in the World Cup */
export const TOP_COACH_RANK = 20;
export const CONTRACT_MAX = 3;
/** seasons together before the longevity school works */
export const LONGEVITY_SEASONS = 3;
export const LONGEVITY_DELAY = 3;

export const coachCap = (c: CareerState): number => {
  const cap = COACH_CAP[c.level];
  return cap === 5 && !c.history.some((h) => h.level === 'wc' && h.rank <= TOP_COACH_RANK) ? 4 : cap;
};

/** the coaches offering themselves this season: one per trait (the innovator only in the World Cup) and two more */
export function coachMarket(c: CareerState): Coach[] {
  const seed = jumpSeed(c.seed, 600, c.seasonYear);
  const rng = new Rng(seed);
  const names = generateFictional(8, seed);
  const cap = coachCap(c);
  const traits: Trait[] = TRAITS.filter((t) => t !== 'innovator' || c.level === 'wc');
  while (traits.length < 7) traits.push(TRAITS[rng.rand(3)] as Trait);
  return traits.map((trait, i) => {
    // the innovator is a top coach
    const level = trait === 'innovator' ? Math.max(4, cap) : Math.max(1, cap - rng.rand(3));
    const who = names[i] as { name: string; country: string };
    return {
      id: `${c.seasonYear}-${i}`, name: who.name, country: who.country, level, trait,
      salary: Math.round((SALARY[level - 1] as number) * SALARY_FACTOR[trait]),
    };
  });
}

export type StaffRole = 'head' | 'assistant';
/** the assistant costs and gives half */
export const salaryOf = (coach: Coach, role: StaffRole): number => (role === 'head' ? coach.salary : Math.round(coach.salary / 2));

/** a contract of 1–3 seasons; the salary of the first one is paid now */
export function hire(c: CareerState, role: StaffRole, coach: Coach, seasons: number): CareerState {
  const cost = salaryOf(coach, role);
  if (c.money < cost) throw new Error(`hire ${coach.id}: money`);
  if (!Number.isInteger(seasons) || seasons < 1 || seasons > CONTRACT_MAX) throw new Error(`hire ${coach.id}: 1..${CONTRACT_MAX} seasons`);
  const other = c.staff[role === 'head' ? 'assistant' : 'head'];
  if (other?.coach.id === coach.id) throw new Error(`hire ${coach.id}: already in the staff`);
  return { ...c, money: c.money - cost, staff: { ...c.staff, [role]: { coach: { ...coach }, seasons, together: 0 } } };
}

export const dismiss = (c: CareerState, role: StaffRole): CareerState => ({ ...c, staff: { ...c.staff, [role]: null } });

/** the end of a season: contracts run down; a continued one is paid, or ends when there is no money */
export function nextContracts(c: CareerState): CareerState {
  let money = c.money;
  const next = (x: CoachContract | null, role: StaffRole): CoachContract | null => {
    if (!x || x.seasons <= 1) return null;
    const cost = salaryOf(x.coach, role);
    if (money < cost) return null;
    money -= cost;
    return { coach: x.coach, seasons: x.seasons - 1, together: x.together + 1 };
  };
  const head = next(c.staff.head, 'head');
  const assistant = next(c.staff.assistant, 'assistant');
  return { ...c, money, staff: { head, assistant } };
}

/** each coach with the weight of the role: head 1, assistant 0.5 */
function staffOf(c: CareerState): [CoachContract, number][] {
  const out: [CoachContract, number][] = [];
  if (c.staff.head) out.push([c.staff.head, 1]);
  if (c.staff.assistant) out.push([c.staff.assistant, 0.5]);
  return out;
}

function traitMult(t: Trait, skill: SkillId, age: number): number {
  if (t === 'mentor') return age <= 24 ? 1.5 : 1;
  if (t === 'technician') return skill === 'takeoff' || skill === 'landing' ? 1.3 : skill === 'flight' ? 1 : 0.85;
  if (t === 'physio') return skill === 'inrun' || skill === 'stamina' ? 1.3 : 1;
  if (t === 'longevity') return age < 25 ? 0.9 : 1;
  return 1;
}

/** the training multiplier of the staff for a skill */
export const coachMult = (c: CareerState, skill: SkillId): number =>
  staffOf(c).reduce((m, [x, w]) => m * (1 + (((LEVEL_MULT[x.coach.level - 1] as number) * traitMult(x.coach.trait, skill, c.age)) - 1) * w), 1);

/** the weight (0, 0.5 or 1) a trait has in the staff */
export const traitWeight = (c: CareerState, t: Trait): number => Math.max(0, ...staffOf(c).filter(([x]) => x.coach.trait === t).map(([, w]) => w));

const longevityWeight = (c: CareerState): number =>
  Math.max(0, ...staffOf(c).filter(([x]) => x.coach.trait === 'longevity' && x.together >= LONGEVITY_SEASONS).map(([, w]) => w));

/** years the age curve is shifted (decision 8) */
export const ageDelay = (c: CareerState): number => LONGEVITY_DELAY * longevityWeight(c);
/** the physiologist slows the decline */
export const declineSlow = (c: CareerState): number => 1 - 0.4 * traitWeight(c, 'physio');
/** the longevity school as head coach raises the age limit */
export const longevityHead = (c: CareerState): boolean => longevityWeight(c) === 1;

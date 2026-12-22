// Career skills and equipment → modifiers of the Modern jump (docs/23 §5.1). No physics formulas here, only the factors of
// ModernMods. Neutral (= the game outside the career) is the best there is: top skills in the best equipment. Everything
// below that is a deficit.
import { NEUTRAL_MODS, type ModernMods } from '../modern';
import { SKILL_MAX, type SkillId, type Skills } from './model';

/** decision 4: the equipment gives about 35% of the whole possible gain, the skills the rest */
export const SKILL_SHARE = 0.65;
export const GEAR_SHARE = 0.35;

/** what equipment gives per skill, 0 (basic kit) … 1 (the best); K2a fills it */
export type GearBonus = Partial<Record<SkillId, number>>;

/** calibrated on the bots (docs/23 §5.3): how much each mod loses at a full deficit */
export const DEFICIT = {
  speed: 0.065,
  push: 0.25,
  lift: 0.17,
  drag: 0.17,
  gustPose: 0.6,
  risk: 2,
  hSafe: 0.6,
  /** what every judge takes off (x10): the flight and the landing of a beginner */
  styleAir: 10,
  styleLand: 20,
} as const;

/** stamina 0: the second round and a full fatigue take this share of the skills */
export const ROUND2_DROP = 0.05;
export const FATIGUE_DROP = 0.08;

export interface Condition {
  /** 0 … 1 (CareerState.fatigue) */
  fatigue?: number;
  /** the second round of a competition (the third and fourth of ski flying too) */
  late?: boolean;
}

const clamp01 = (v: number): number => Math.max(0, Math.min(1, v));

/** the skills as they are today: tiredness and the late rounds take a part, less with good stamina */
export function conditionFactor(skills: Skills, c: Condition = {}): number {
  const weak = 1 - skills.stamina / SKILL_MAX;
  return 1 - (c.late ? ROUND2_DROP * weak : 0) - FATIGUE_DROP * clamp01(c.fatigue ?? 0) * (0.5 + weak / 2);
}

export function careerMods(skills: Skills, gear: GearBonus = {}, c: Condition = {}): ModernMods {
  const f = conditionFactor(skills, c);
  // rounded: 1 − 0.65 − 0.35 is not exactly 0 in floating point
  const d = (s: SkillId): number => clamp01(Math.round((1 - SKILL_SHARE * (skills[s] / SKILL_MAX) * f - GEAR_SHARE * (gear[s] ?? 0)) * 1e6) / 1e6);
  const inrun = d('inrun');
  const takeoff = d('takeoff');
  const flight = d('flight');
  const landing = d('landing');
  return {
    ...NEUTRAL_MODS,
    speedMul: 1 - DEFICIT.speed * inrun,
    pushMul: 1 - DEFICIT.push * takeoff,
    // the window of the perfect take-off: ±1 tick at the top, nearly none for a beginner
    perfectBand: NEUTRAL_MODS.perfectBand * (1 - takeoff),
    liftMul: 1 - DEFICIT.lift * flight,
    dragMul: 1 + DEFICIT.drag * flight,
    gustPoseMul: 1 + DEFICIT.gustPose * flight,
    riskMul: 1 + DEFICIT.risk * landing,
    hSafeAdd: 0 - DEFICIT.hSafe * landing,
    styleAir: DEFICIT.styleAir * flight,
    styleLand: DEFICIT.styleLand * landing,
  };
}

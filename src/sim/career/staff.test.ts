import { describe, expect, it } from 'vitest';
import { ageDelay, coachCap, coachMarket, coachMult, hire, longevityHead, nextContracts, traitWeight, type Coach } from './coaches';
import { LICENCE, PRICE, SET_FATIGUE, TIERS, TOP_TIER, buy, gearBonus, itemById, setTier, wear, whyNotBuy, wornItems } from './equipment';
import { nextFatigue } from './training';
import { disqualify, dqRisk, isDisqualified, offerInnovation, toggleInnovation, withInnovations } from './innovations';
import { NEUTRAL_MODS } from '../modern';
import { newCareer, type CareerState } from './model';
import { prize, sponsor } from './money';

const make = (o: Partial<CareerState> = {}): CareerState => ({ ...newCareer({ seed: 3, strength: 100, player: { name: 'A', country: 'POL' } }), ...o });
const coach = (trait: Coach['trait'], level = 3): Coach => ({ id: `${trait}-${level}`, name: 'X', country: 'NOR', level, trait, salary: 4000 });

describe('equipment and money', () => {
  it('buys within the licence and the money', () => {
    const c = make();
    expect(whyNotBuy(c, 'skis-t1')).toBeNull();
    expect(whyNotBuy(c, 'skis-t2')).toBe('money');
    expect(whyNotBuy(c, 'skis-t3')).toBe('money');
    expect(whyNotBuy(c, 'skis-t4')).toBe('licence');
    const d = buy(c, 'skis-t1');
    expect([d.money, d.equipment.worn.skis]).toEqual([c.money - 600, 'skis-t1']);
    expect(() => wear(d, 'boots-t1')).toThrow();
  });

  it('licenses eight tiers by level', () => {
    expect(TIERS).toHaveLength(TOP_TIER);
    expect(LICENCE).toEqual({ jun: 3, fis: 5, coc: 6, wc: 8 });
    expect(TIERS.map((t) => PRICE[t])).toEqual([600, 1200, 2500, 4500, 8000, 14000, 24000, 40000]);
  });

  it('after a relegation the licensed item is worn', () => {
    const c = make({ level: 'fis', equipment: { owned: ['skis-t5', 'skis-t8'], worn: { skis: 'skis-t8' } } });
    expect(wornItems(c).map((i) => i.id)).toEqual(['skis-t5']);
  });

  it('the four slots at the top tier give the whole bonus of every skill they touch', () => {
    const owned = ['skis-t8', 'suit-t8', 'helmet-t8', 'boots-t8'];
    const all = wornItems(make({ level: 'wc', equipment: { owned, worn: { skis: owned[0]!, suit: owned[1]!, helmet: owned[2]!, boots: owned[3]! } } }));
    expect(gearBonus(all)).toEqual({ inrun: 1, flight: 1, landing: 1, takeoff: 1 });
  });

  it('a junior season pays about a tier 3 item', () => {
    const season = sponsor('jun', null) + 8 * prize('jun', 8);
    expect(season).toBeGreaterThan(1800);
    expect(season).toBeLessThan(3500);
    expect(sponsor('wc', 2)).toBe(30000);
    expect(prize('wc', 31)).toBe(0);
  });
});

describe('coaches', () => {
  it('the market follows the level and the reputation', () => {
    expect(coachMarket(make()).every((x) => x.level <= 2 && x.trait !== 'innovator')).toBe(true);
    expect(coachCap(make({ level: 'wc' }))).toBe(4);
    const star = make({ level: 'wc', history: [{ year: 2027, age: 22, level: 'wc', rank: 5, points: 1, wins: 0, outcome: 'stay' }] });
    expect(coachCap(star)).toBe(5);
    expect(coachMarket(star).some((x) => x.trait === 'innovator')).toBe(true);
    expect(coachMarket(star)).toEqual(coachMarket(star));
  });

  it('head gives the whole effect, the assistant half', () => {
    const base = make({ money: 100000 });
    expect(coachMult(base, 'flight')).toBe(1);
    expect(coachMult(hire(base, 'head', coach('mentor'), 2), 'flight')).toBeCloseTo(1.8);
    expect(coachMult(hire(base, 'assistant', coach('mentor'), 2), 'flight')).toBeCloseTo(1.4);
    const tech = hire(base, 'head', coach('technician'), 1);
    expect(coachMult(tech, 'takeoff')).toBeGreaterThan(coachMult(tech, 'inrun'));
  });

  it('contracts run out; the longevity school works after three seasons', () => {
    let c = hire(make({ money: 100000 }), 'head', coach('longevity'), 3);
    c = nextContracts(nextContracts(c));
    expect([c.staff.head?.together, c.staff.head?.seasons, ageDelay(c)]).toEqual([2, 1, 0]);
    expect(nextContracts(c).staff.head).toBeNull();
    const old = { ...c, staff: { head: { ...c.staff.head!, together: 3 }, assistant: null } };
    expect([ageDelay(old), longevityHead(old)]).toEqual([3, true]);
    expect(traitWeight(old, 'longevity')).toBe(1);
  });

  it('a contract ends when it cannot be paid', () => {
    const c = hire(make({ money: 4000 }), 'head', coach('physio'), 3);
    expect(nextContracts(c).staff.head).toBeNull();
  });
});

describe('innovations', () => {
  const rich = () => hire(make({ level: 'wc', money: 100000 }), 'head', coach('innovator', 5), 3);

  it('only an innovator in the World Cup offers one', () => {
    expect(offerInnovation(make({ level: 'wc' }), 0).innovations).toEqual([]);
    expect(offerInnovation(rich(), 1).innovations).toEqual([]);
    expect(offerInnovation(rich(), 4).innovations).toHaveLength(1);
  });

  it('gives a gain and a risk, twice at the championships, none when switched off', () => {
    const c = offerInnovation(rich(), 0);
    expect(withInnovations(c, NEUTRAL_MODS)).not.toEqual(NEUTRAL_MODS);
    expect(dqRisk(c)).toBeGreaterThanOrEqual(0.06);
    expect(dqRisk(c)).toBeLessThanOrEqual(0.15);
    expect(dqRisk(c, true)).toBeCloseTo(2 * dqRisk(c));
    const off = toggleInnovation(c, c.innovations[0]!.id, false);
    expect(dqRisk(off)).toBe(0);
    expect(withInnovations(off, NEUTRAL_MODS)).toEqual(NEUTRAL_MODS);
    const caught = Array.from({ length: 400 }, (_, i) => isDisqualified(c, i)).filter(Boolean).length / 400;
    expect(Math.abs(caught - dqRisk(c))).toBeLessThan(0.05);
  });

  it('a disqualification moves the others up', () => {
    const result = [{ id: 1, points: 300, wc: 100 }, { id: 0, points: 290, wc: 80 }, { id: 2, points: 280, wc: 60 }, { id: 3, points: 100, wc: 0 }];
    expect(disqualify(result, 0)).toEqual([{ id: 1, points: 300, wc: 100 }, { id: 2, points: 280, wc: 80 }, { id: 3, points: 100, wc: 0 }]);
  });
});

describe('set bonus', () => {
  const pick = (...ids: string[]) => ids.map((id) => itemById(id)!);
  const full = (t: number) => pick(`skis-t${t}`, `suit-t${t}`, `helmet-t${t}`, `boots-t${t}`);

  it('needs all four slots and is as good as the lowest', () => {
    expect(setTier(full(2))).toBe(2);
    expect(setTier(full(2).slice(1))).toBeNull();
    expect(setTier(pick('skis-t2', 'suit-t2', 'helmet-t2', 'boots-t1'))).toBe(1);
    expect(setTier([])).toBeNull();
  });

  it('counts half a tier better, never above 1', () => {
    expect(gearBonus(full(2)).inrun).toBeCloseTo(2.5 / TOP_TIER);
    expect(gearBonus(pick('skis-t2')).inrun).toBeCloseTo(2 / TOP_TIER);
    for (const v of Object.values(gearBonus(full(TOP_TIER)))) expect(v).toBeCloseTo(1);
  });

  it('a better item never makes the set worse', () => {
    const now = gearBonus(full(7));
    for (const id of ['skis-t8', 'suit-t8', 'helmet-t8', 'boots-t8']) {
      const next = gearBonus([...full(7).filter((i) => i.type.slot !== itemById(id)!.type.slot), itemById(id)!]);
      for (const [skill, v] of Object.entries(next)) expect(v, `${id} ${skill}`).toBeGreaterThanOrEqual(now[skill as keyof typeof now]! - 1e-9);
    }
  });

  it('tires less', () => {
    expect(nextFatigue(0, 30)).toBe(0.25);
    expect(nextFatigue(0, 30, SET_FATIGUE)).toBe(0.2);
  });
});

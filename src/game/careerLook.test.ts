import { describe, expect, it } from 'vitest';
import { ITEMS, buy, newCareer, parseCareer, wear } from '../sim/career';
import { CLUB_LOOK, MODEL, careerOutfit, colorways, gearLook } from './careerLook';
import { PIECES } from './render/jumper/wardrobe';

const career = () => ({ ...newCareer({ seed: 1, strength: 100, player: { name: 'A', country: 'POL', look: 'suit:gold' } }), money: 100000 });

describe('career look', () => {
  it('starts in the club kit whatever the profile wears', () => {
    expect(gearLook(career()).look).toEqual(CLUB_LOOK);
  });
  it('follows the bought equipment and its colour', () => {
    const c = buy(career(), 'suit-t1', 'green');
    expect(gearLook(c).look.suit).toBe('green');
    expect(careerOutfit(c)).toContain('suit:green');
    expect(gearLook(wear(c, 'suit-t1', 'crimson')).look.suit).toBe('crimson');
    expect(parseCareer(JSON.stringify(c))?.equipment.colors?.suit).toBe('green');
  });
  it('has eight colourways of every model, all in the wardrobe', () => {
    for (const { type, tier } of ITEMS) {
      const ways = colorways(type.slot, tier);
      expect(new Set(ways).size).toBe(8);
      if (type.slot === 'boots') continue;
      const known = PIECES[type.slot].map((p) => p.id);
      for (const w of ways) expect(known).toContain(w);
    }
  });
  it('names every model differently', () => {
    const names = ITEMS.map(({ type, tier }) => MODEL[type.slot][tier]);
    expect(new Set(names).size).toBe(32);
  });
  it('keeps a beginner plain: patterns from tier 5, gradients and gold from tier 6', () => {
    for (const { type, tier } of ITEMS) {
      if (type.slot === 'boots') continue;
      for (const id of colorways(type.slot, tier)) {
        const piece = PIECES[type.slot].find((p) => p.id === id)!;
        const at = `${type.slot} T${tier} ${id}`;
        if (tier < 6) expect(piece.group !== 'gradient' && id !== 'gold', at).toBe(true);
        // side panels are a simple accent, not a pattern
        if (tier < 5 && !id.startsWith('side-')) expect(piece.group, at).not.toBe('wzór');
        if (tier < 3) expect(piece.group, at).not.toBe('wzór');
      }
    }
  });
  it('shows no golden suit unless it is chosen', () => {
    expect(colorways('suit', 8)[0]).not.toBe('gold');
  });
});

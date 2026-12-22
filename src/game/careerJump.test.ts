// The player's jumps in the junior league: the real one of a decent player and the simulated one.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { jumpMods, newCareer } from '../sim/career';
import { Competition, PLAYER_ID } from '../sim/competition';
import { BOTS, createModernJump, jumpWithBot } from '../sim/modern';
import { buildPackHill, parsePackConfig } from './pack';
import { modernTrack } from './session';

const read = (path: string): string => readFileSync(path, 'utf8');

describe('career junior jumps', () => {
  for (const id of ['chocholow', 'kuopio']) {
    it(`${id}: a new athlete can jump near K, a simulated jump is in the field`, () => {
      const c = parsePackConfig(JSON.parse(read(`public/hills/pack/${id}.json`)));
      const hill = buildPackHill(c, read(c.profile)).hill;
      const { def, profile } = hill;
      const track = modernTrack(hill);
      const career = newCareer({ seed: 1, strength: 100, player: { name: 'X', country: 'POL' } });
      const mods = jumpMods(career, 0);
      const comp = new Competition({ profile, track, hs: def.hs }, { seed: 5, difficulty: { level: 'jun', strength: 100 }, humanMods: () => mods });
      const real = jumpWithBot(() => createModernJump(track, { gate: comp.juryGate, seed: 3, mods }), BOTS.good!).distance;
      expect(real / def.kr).toBeGreaterThan(0.82);
      expect(real / def.kr).toBeLessThan(1);
      const cpu = comp.entrants.filter((e) => e.id > 0 && comp.startGate(e.id) === comp.startGate(PLAYER_ID)).map((e) => comp.simulate(e.id).distanceDm).sort((a, b) => b - a);
      expect(comp.simulate(PLAYER_ID).distanceDm).toBeGreaterThanOrEqual(cpu[Math.floor(cpu.length * 0.75)]!);
    });
  }
});

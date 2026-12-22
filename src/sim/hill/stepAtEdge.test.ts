import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { importPackProfile } from './profilePack';
import { profileFromMeters } from './definition';
import { checkSafety } from './safety';
import { idealStats } from '../ideal';

// kuusamo.svg (drawn in Affinity): the vertical drop lies exactly under the red stroke
const svg = readFileSync('src/sim/hill/kuusamo-step-at-edge.fixture.svg', 'utf8');
const base = { kr: 120, hs: 144, pk: 0.89, plsave: 0.32, vxfinal: 145, gates: 30 };

describe('drop drawn exactly at the red stroke (H2 fix)', () => {
  const imp = importPackProfile(svg, base, { id: 'kuusamo', name: 'Kuusamo' });
  const h = profileFromMeters(imp.def);

  it('the edge height is the TOP of the drop and the drop is at edge + 1', () => {
    expect(imp.def.takeoffEdgeX).toBe(312);
    expect(imp.def.takeoffEdgeY).toBe(141);
    expect(h.takeoffEdgeY).toBe(141); // not 151: the jumper does not start from a table that is 10 px lower than drawn
    expect(h.groundY[312]).toBe(141);
    expect(h.groundY[313]! - h.groundY[312]!).toBeGreaterThan(3);
    expect(imp.warnings.some((w) => /moved one px/.test(w))).toBe(true);
    expect(checkSafety(h, { p: 80, k: 120, hs: 144 }).dropOk).toBe(true);
  });

  it('the start is the drawn start + 10 unless startX says otherwise', () => {
    expect(imp.def.startColumn).toBe(10);
    const at = importPackProfile(svg, base, { id: 'k', name: 'k', startX: 120 });
    expect(at.def.startColumn).toBe(120);
    expect(profileFromMeters(at.def).startColumn).toBe(120);
  });

  it('an ideal jump flies and does not fall', () => {
    const st = idealStats(h, 144, 6);
    expect(st.falls).toBe(0);
    expect(st.mean).toBeGreaterThan(60);
  });
});

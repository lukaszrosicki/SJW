import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { buildClassic, classicSvg, CLASSIC_DEFAULTS, SJ3_MEDIANS, type ClassicParams, type Pt } from './classicProfile';
import { CLASSIC_PRESETS } from './classicPresets';
import { classicParamsOf, measureShape, median, yAt } from '../../editor/classicMeasure';
import { importPackProfile, idealLanding } from '../hill/profilePack';
import { profileFromMeters, type HillDefinition } from '../hill/definition';
import { metersPerUnitForK } from '../hill/scale';
import { tuneHill } from '../tune';

const ids = (JSON.parse(readFileSync('src/testdata/hills-v1/index.json', 'utf8')) as { hills: string[] }).hills;
const originals: HillDefinition[] = ids.map((id) => JSON.parse(readFileSync(`src/testdata/hills-v1/${id}.json`, 'utf8')) as HillDefinition);
const orig = (id: string): HillDefinition => originals.find((d) => d.id === id)!;

/** the generated hill as the game reads it (pack import), with the given Classic constants */
function generated(p: ClassicParams, plsave = 0.32, vxfinal = 145): { def: HillDefinition; edge: number; warnings: string[] } {
  const res = buildClassic(p);
  const out = classicSvg(res);
  const imp = importPackProfile(out.svg, { kr: res.r.k, hs: res.r.hs, pk: 4 * res.r.mPerUnit, plsave, vxfinal }, { id: 'gen', name: p.name, startX: out.startX });
  return { def: imp.def, edge: out.edge.x, warnings: imp.warnings };
}

/** RMS / max height difference of two profiles over the landing hill (as far as the original's map goes), m */
function shapeDiff(a: HillDefinition, b: HillDefinition): { rms: number; max: number } {
  const xEnd = Math.min(1.3 * b.kr, ((b.mapWidth ?? 1024) - 30 - b.takeoffEdgeX) * (b.pk / 4));
  let ss = 0;
  let n = 0;
  let max = 0;
  for (let x = 0.5; x < xEnd; x += 0.5) {
    const dy = yAt(a.profile as Pt[], x) - yAt(b.profile as Pt[], x);
    ss += dy * dy;
    n++;
    max = Math.max(max, Math.abs(dy));
  }
  return { rms: Math.sqrt(ss / n), max };
}

describe('classic generator: SJ3 medians', () => {
  it('SJ3_MEDIANS are the medians of the 20 originals (classicMeasure.ts)', () => {
    const s = originals.map((d) => measureShape(d));
    const med = (f: (x: (typeof s)[number]) => number): number => median(s.map(f));
    expect(med((x) => x.knollX / x.k)).toBeCloseTo(SJ3_MEDIANS.knollPerK, 1);
    expect(med((x) => x.slopeDeg)).toBeCloseTo(SJ3_MEDIANS.slopeDeg, 0);
    expect(med((x) => x.flattenDist / x.k)).toBeCloseTo(SJ3_MEDIANS.flattenPerK, 1);
    expect(med((x) => (x.flatX - x.flattenX) / x.k)).toBeCloseTo(SJ3_MEDIANS.tailPerK, 1);
    expect(med((x) => x.stepUnits)).toBe(SJ3_MEDIANS.stepUnits);
    expect(med((x) => x.flatLenUnits)).toBeCloseTo(SJ3_MEDIANS.flatUnits, 0);
    expect(Math.abs(med((x) => x.inrunX / x.mPerUnit) - SJ3_MEDIANS.inrunUnits)).toBeLessThan(1);
    expect(Math.abs(med((x) => x.inrunH / x.mPerUnit) - SJ3_MEDIANS.inrunHeightUnits)).toBeLessThan(1);
  });

  it('a hill from K alone has those proportions (measured back on the generated profile)', () => {
    for (const k of [40, 90, 120, 185]) {
      const { def } = generated({ ...CLASSIC_DEFAULTS, k });
      const s = measureShape(def);
      expect(s.slopeDeg).toBeCloseTo(36, 0);
      expect(s.flattenDist / k).toBeCloseTo(SJ3_MEDIANS.flattenPerK, 1);
      expect(s.inrunX / s.mPerUnit).toBeCloseTo(SJ3_MEDIANS.inrunUnits, -1);
      expect(s.inrunH / s.mPerUnit).toBeCloseTo(SJ3_MEDIANS.inrunHeightUnits, -1);
      expect(s.flatLenUnits).toBeCloseTo(SJ3_MEDIANS.flatUnits, 0);
      expect(s.mPerUnit).toBe(metersPerUnitForK(k));
    }
  });
});

describe('classic generator: presets', () => {
  for (const pre of CLASSIC_PRESETS) {
    it(`${pre.id}: imports cleanly, the game finds the edge, deterministic`, () => {
      const res = buildClassic(pre.params);
      expect(res.notes.filter((n) => n.level === 'bad')).toEqual([]);
      const { def, edge, warnings } = generated(pre.params);
      expect(warnings.filter((w) => !/^slope at (K|HS) |drop under the edge/.test(w))).toEqual([]);
      const g = profileFromMeters(def).groundY;
      let keula = -1;
      for (let x = 1; x < g.length - 1; x++) if ((g[x] as number) - (g[x - 1] as number) > 3) keula = x - 1;
      expect(keula).toBe(edge);
      expect(classicSvg(buildClassic(pre.params)).svg).toBe(classicSvg(res).svg);
      if (pre.params.mPerUnit !== null) expect(def.pk).toBe(4 * pre.params.mPerUnit);
      else expect(def.pk).toBeCloseTo(4 * metersPerUnitForK(pre.params.k), 9);
    });
  }

  it('uphill run-out goes up, flat run-out stays flat', () => {
    const up = buildClassic({ ...CLASSIC_DEFAULTS, k: 120, outrunDeg: -6 });
    expect(up.pts.end[1]).toBeLessThan(up.pts.flatEnd[1]);
    const flat = buildClassic({ ...CLASSIC_DEFAULTS, k: 120 });
    expect(flat.pts.end[1]).toBeCloseTo(flat.pts.flatEnd[1], 6);
  });
});

describe('classic generator vs the SJ3 originals (docs/09 §6)', () => {
  it('from K alone: the landing hill stays within a few metres of every original', () => {
    const rms: number[] = [];
    for (const d of originals) {
      const { def } = generated({ ...CLASSIC_DEFAULTS, k: d.kr });
      const r = shapeDiff(def, d);
      rms.push(r.rms);
      expect(r.rms, d.id).toBeLessThan(7); // 2026-11-26 scale rule: Pine Mountain 6.6
    }
    expect(median(rms)).toBeLessThan(3);
  });

  it('rebuilt from the measured parameters: closer, and the original vxfinal flies about as far (no knoll contact)', () => {
    for (const id of ['kuopio', 'chamonix', 'lillehammer', 'otep', 'planica']) {
      const d = orig(id);
      const { def } = generated({ ...CLASSIC_DEFAULTS, ...classicParamsOf(measureShape(d), id) }, d.plsave, d.vxfinal);
      expect(def.pk).toBe(d.pk);
      expect(shapeDiff(def, d).rms, id).toBeLessThan(id === 'planica' ? 5 : 2.5);
      const o = idealLanding(d, 12).mean;
      const g = idealLanding(def, 12).mean;
      expect(g - o, id).toBeGreaterThan(-3);
      expect(g - o, id).toBeLessThan(12);
    }
  });
});

describe('classic generator in the game (Classic physics)', () => {
  for (const k of [15, 90, 120, 240]) {
    it(`K${k}: tuned, the ideal jump lands at K; a scripted jump in a TrainingSession lands and rides out`, async () => {
      const { def } = generated({ ...CLASSIC_DEFAULTS, name: `K${k}`, k });
      const t = tuneHill(def, { seeds: 20, ...(k < 60 ? { vxMin: 30 } : {}) });
      expect(Math.abs(t.stats.mean - k), `K${k} mean ${t.stats.mean}`).toBeLessThan(1.5);
      expect(t.stats.falls).toBeLessThanOrEqual(0.1);
      const { TrainingSession } = await import('../../game/session');
      const { finishOutrun, playScriptedJump } = await import('../../game/scripted');
      const tuned = { ...def, plsave: t.plsave, vxfinal: t.vxfinal };
      const s = new TrainingSession([{ def: tuned, profile: profileFromMeters(tuned) }], () => 3, null);
      playScriptedJump(s);
      expect(s.stage).toBe('outrun');
      finishOutrun(s);
      expect(s.stage).toBe('done');
      const m = s.lastResult!.distanceDm / 10;
      expect(m, `K${k}: ${m} m`).toBeGreaterThan(0.85 * k);
      expect(m).toBeLessThan(1.2 * k);
    }, 120000);
  }
});

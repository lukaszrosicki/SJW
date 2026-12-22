import { describe, expect, it } from 'vitest';
import { buildFis, FIS_DEFAULTS, fisDist, fisSvg, outrunLength, resolveFis, SJ3_FLAT_M, type Pt } from './fisProfile';
import { FIS_PRESETS, presetById } from './fisPresets';
import { importPackProfile } from '../sim/hill/profilePack';
import { profileFromMeters } from '../sim/hill/definition';

import { pkForK } from '../sim/hill/scale';

const base = { kr: 120, pk: 1, plsave: 0.32, vxfinal: 145 };
/** pack base for a generated hill: pk from the scale rule */
const baseFor = (k: number, hs?: number) => ({ ...base, kr: k, pk: pkForK(k), ...(hs ? { hs } : {}) });
const slopeDeg = (a: Pt, b: Pt): number => (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI;

describe('FIS profile generator (step A)', () => {
  it('uses the Construction Norm 2018 formulas for the auto values', () => {
    const r = resolveFis({ ...FIS_DEFAULTS, w: 90, hs: 100 });
    expect(r.alpha).toBeCloseTo(90 / 30 + 7.4, 9); // §4.1
    expect(r.hn).toBeCloseTo((90 / 800 + 0.4 + 90 / 1000 + 0.48) / 2, 9); // §4.2, middle of the band
    expect(r.betaP).toBeCloseTo(Math.min(37, r.beta + 0.5 * r.alpha - 2.5), 9); // §6.4
    expect(r.beta0).toBeCloseTo(r.betaP / 6, 9);
    expect(r.gamma).toBe(35);
    expect(r.gateStep * Math.sin((r.gamma * Math.PI) / 180)).toBeLessThanOrEqual(0.4); // §4.1: ≤ 0.40 m between gates
    expect(Math.hypot(r.n, r.h) * 1.005).toBeCloseTo(90, 6); // §6.4: w = 1.005·[T–K]
    expect(outrunLength(10, 0)).toBe(45); // §6.4 step 4: a ≥ 45 m
  });

  it('rebuilds Ruka HS142 from its FIS certificate', () => {
    const res = buildFis(presetById('ruka-hs142')!.params);
    expect(res.pts.K[0]).toBeCloseTo(103.05, 6);
    expect(res.pts.K[1]).toBeCloseTo(59.25, 6);
    expect(res.check.zU).toBeCloseTo(92.19, 0); // certificate zU = 92.19 m (r2L fitted)
    expect(Math.abs(res.check.pDist - 90)).toBeLessThan(0.6); // certificate P 90, L 142 (w = 1.005 × chord)
    expect(Math.abs(res.check.hsDist - 142)).toBeLessThan(0.6);
    expect(res.r.gates).toBe(57); // "57 gates à 55–59 cm"
    // the inrun is e = 98.83 m long from the highest gate to T
    expect(res.r.tableLen + res.check.inrunCurveLen + res.check.inrunStraight).toBeCloseTo(98.83, 6);
    const last = res.landing[res.landing.length - 1] as Pt;
    expect(last[1]).toBeLessThan(res.pts.U[1]); // sloping up after U
  });

  for (const pre of FIS_PRESETS) {
    it(`preset ${pre.id}: continuous profile, imports as a pack profile`, () => {
      const res = buildFis(pre.params);
      expect(res.notes.filter((n) => n.level === 'bad')).toEqual([]);
      expect(Math.abs(fisDist(res.pts.K) - pre.params.w)).toBeLessThan(0.7);
      // x grows, no slope jump > 1.5° except the drop under the edge and the top of the inrun
      const inrun = res.inrun.slice(pre.params.top === 'cut' ? 0 : 1);
      for (const line of [inrun, res.landing]) {
        for (let i = 1; i < line.length; i++) expect((line[i] as Pt)[0]).toBeGreaterThan((line[i - 1] as Pt)[0] - 1e-9);
        for (let i = 2; i < line.length; i++) {
          const a = slopeDeg(line[i - 2] as Pt, line[i - 1] as Pt);
          const b = slopeDeg(line[i - 1] as Pt, line[i] as Pt);
          expect(Math.abs(a - b), `${pre.id} at x ${(line[i - 1] as Pt)[0].toFixed(1)}`).toBeLessThan(1.5);
        }
      }
      const out = fisSvg(res);
      const imp = importPackProfile(out.svg, baseFor(pre.params.w), { id: pre.id, name: pre.label, startX: out.startX });
      // only the Classic-physics heuristics of analyzeHill about slopes at K / HS (small hills) may come back
      expect(imp.warnings.filter((x) => !/^slope at (K|HS) /.test(x))).toEqual([]);
      expect(imp.def.takeoffEdgeX).toBe(out.edge.x);
      expect(imp.def.takeoffEdgeY).toBe(out.edge.y);
      expect(imp.canvas.w).toBe(out.canvas.w);
      const sim = profileFromMeters(imp.def);
      // the drop under the edge (> 3 px) is where the game finds the take-off
      expect((sim.groundY[out.edge.x + 1] as number) - (sim.groundY[out.edge.x] as number)).toBeGreaterThan(3);
      // SJ3 KeulaX rule (docs/01 §1): the last column where the ground drops by more than 3 px, minus 1
      let keula = -1;
      for (let x = 1; x < sim.groundY.length - 1; x++) if ((sim.groundY[x] as number) - (sim.groundY[x - 1] as number) > 3) keula = x - 1;
      expect(keula).toBe(out.edge.x);
      // K on the imported profile: same place as in metres (1 px = 0.25 m)
      const kCol = Math.round(out.edge.x + res.pts.K[0] / out.mPerUnit);
      expect(Math.abs(((sim.groundY[kCol] as number) - out.edge.y) * out.mPerUnit - res.pts.K[1])).toBeLessThan(0.5);
    });
  }

  it('is deterministic', () => {
    for (const pre of FIS_PRESETS) expect(fisSvg(buildFis(pre.params)).svg).toBe(fisSvg(buildFis(pre.params)).svg);
  });

  it('top of the inrun: cut / extended straight / flat platform', () => {
    const p = { ...FIS_DEFAULTS, w: 90, hs: 100 };
    const cut = buildFis({ ...p, top: 'cut' });
    const ext = buildFis({ ...p, top: 'extend', topLen: 10 });
    const plat = buildFis({ ...p, top: 'platform', topLen: 10 });
    expect(cut.inrun[0]).toEqual(cut.pts.A);
    expect(slopeDeg(ext.inrun[0] as Pt, ext.inrun[1] as Pt)).toBeCloseTo(ext.r.gamma, 6);
    expect(Math.hypot(ext.inrun[0]![0] - ext.pts.A[0], ext.inrun[0]![1] - ext.pts.A[1])).toBeCloseTo(10, 6);
    expect(plat.inrun[0]![1]).toBeCloseTo(plat.pts.A[1], 9);
    expect(plat.pts.A[0] - plat.inrun[0]![0]).toBeCloseTo(10, 9);
  });

  it('run-out: flat, downhill and uphill', () => {
    for (const deg of [0, 4, -6]) {
      const res = buildFis({ ...FIS_DEFAULTS, w: 120, hs: 134, outrunDeg: deg, a: 70 });
      const n = res.landing.length;
      expect(slopeDeg(res.landing[n - 2] as Pt, res.landing[n - 1] as Pt)).toBeCloseTo(deg, 1);
      // a is measured along the run-out from U
      let len = 0;
      const iU = res.landing.findIndex((q) => q === res.pts.U || (q[0] === res.pts.U[0] && q[1] === res.pts.U[1]));
      for (let i = iU + 1; i < n; i++) len += Math.hypot(res.landing[i]![0] - res.landing[i - 1]![0], res.landing[i]![1] - res.landing[i - 1]![1]);
      expect(len).toBeCloseTo(70, 0);
    }
  });

  it('the jumper starts at the middle gate, the lowest gate is on the straight', () => {
    const res = buildFis(presetById('norm-hs100')!.params);
    expect(res.start[0]).toBeLessThan(res.pts.B[0]);
    expect(res.start[0]).toBeGreaterThan(res.pts.A[0]);
    expect(res.pts.B[0]).toBeLessThanOrEqual(res.pts.E1[0] + 1e-9);
  });
});

describe('generated hills in the game (Classic physics, pack mode)', () => {
  for (const id of ['uphill-hs134', 'ruka-hs142', 'norm-hs33']) {
    it(`${id}: a scripted jump lands and rides the run-out to its end`, async () => {
      const { TrainingSession } = await import('../game/session');
      const { finishOutrun, playScriptedJump } = await import('../game/scripted');
      const res = buildFis(presetById(id)!.params);
      const out = fisSvg(res);
      const imp = importPackProfile(out.svg, baseFor(res.r.w, res.r.hs), { id: `pack-${id}`, name: id, startX: out.startX });
      const s = new TrainingSession([{ def: imp.def, profile: profileFromMeters(imp.def) }], () => 7, null);
      playScriptedJump(s);
      expect(s.stage).toBe('outrun');
      finishOutrun(s);
      expect(s.stage).toBe('done');
      expect(s.lastResult).not.toBeNull();
      expect(s.lastResult!.finished).toBe(true);
      expect(s.lastResult!.distanceDm).toBeGreaterThan(0);
    });
  }
});

describe('SJ3 horizontal table before the edge (default)', () => {
  it('the flat of the SJ3 originals is what SJ3_FLAT_M says (measured on src/testdata/hills-v1/*.json)', async () => {
    const { readFileSync } = await import('node:fs');
    const flatOf = (id: string): number => {
      const d = JSON.parse(readFileSync(`src/testdata/hills-v1/${id}.json`, 'utf8')) as { profile: Pt[] };
      const inr = d.profile.filter((q) => q[0] <= 0).reverse();
      let start = 0;
      for (let i = 1; i < inr.length; i++) {
        if (Math.abs((inr[i - 1] as Pt)[1] - (inr[i] as Pt)[1]) > 1e-6) break;
        start = (inr[i] as Pt)[0];
      }
      return -start;
    };
    for (const [id, m] of [['otepaa', SJ3_FLAT_M.otepaa], ['chamonix', SJ3_FLAT_M.chamonix], ['lillehammer', SJ3_FLAT_M.lillehammer], ['kuopio', SJ3_FLAT_M.kuopio], ['planica', SJ3_FLAT_M.planica]] as const) {
      const file = id === 'otepaa' ? (JSON.parse(readFileSync('src/testdata/hills-v1/index.json', 'utf8')) as { hills: string[] }).hills.find((h) => h.startsWith('ot'))! : id;
      expect(flatOf(file), id).toBeCloseTo(m, 1);
    }
  });

  it('is the default: the last flatLen metres before T are horizontal, also on the sim grid', () => {
    expect(FIS_DEFAULTS.tableFlat).toBe(true);
    const res = buildFis({ ...FIS_DEFAULTS, w: 120, hs: 134, flatLen: 11.9 });
    expect(res.r.tableDeg).toBe(0);
    expect(res.pts.E2[1]).toBeCloseTo(0, 9);
    expect(res.pts.E2[0]).toBeCloseTo(-11.9, 9);
    const out = fisSvg(res);
    const imp = importPackProfile(out.svg, baseFor(120, 134), { id: 'flat', name: 'flat', startX: out.startX });
    const g = profileFromMeters(imp.def).groundY;
    const cols = Math.floor(11.9 / out.mPerUnit);
    for (let x = out.edge.x - cols + 1; x <= out.edge.x; x++) expect(g[x], `column ${x}`).toBe(out.edge.y);
    expect(g[out.edge.x - cols - 40] as number).toBeLessThan(out.edge.y); // the inrun 10 m above the flat (the r1 arc is nearly flat at E2)
    expect(res.notes.some((n) => /Stół poziomy/.test(n.text))).toBe(true);
  });

  it('the FIS table (t at α) is an option', () => {
    const res = buildFis({ ...FIS_DEFAULTS, w: 120, hs: 134, tableFlat: false, t: 6.75, alpha: 11 });
    expect(res.r.tableDeg).toBe(11);
    expect(slopeDeg(res.pts.E2, res.pts.T)).toBeCloseTo(11, 6);
    expect(Math.hypot(res.pts.E2[0], res.pts.E2[1])).toBeCloseTo(6.75, 6);
    expect(res.notes.some((n) => n.level === 'warn' && /Stół pod kątem/.test(n.text))).toBe(true);
  });
});

import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { TrainingSession, type TrainingHill } from '../../game/session';
import { finishOutrun, playScriptedJump } from '../../game/scripted';
import {
  HILL_SCHEMA_VERSION, PROFILE_COLUMNS, analyzeHill, definitionFromProfile, groundAtM, fisHill, ground, hillToProfileSvg, hillWidth, idealStats,
  landingZone, parseProfileSvg, pathToPoints, profileFromMeters, slope, type HillDefinition,
} from '../index';

const load = (id: string): HillDefinition => JSON.parse(readFileSync(`src/testdata/hills-v1/${id}.json`, 'utf8')) as HillDefinition;

describe('profile.svg import (K5)', () => {
  it('round trip: Kuopio JSON -> profile.svg -> JSON gives an identical groundY', () => {
    const kuopio = load('kuopio');
    const s = kuopio.pk / 4;
    const parsed = parseProfileSvg(hillToProfileSvg(kuopio));
    const def = definitionFromProfile(parsed, {
      id: 'kuopio', pk: kuopio.pk, plsave: kuopio.plsave, vxfinal: kuopio.vxfinal,
      marginLeftM: kuopio.takeoffEdgeX * s + (kuopio.profile[0] as [number, number])[0],
    });
    expect(def.takeoffEdgeX).toBe(kuopio.takeoffEdgeX);
    expect(def.takeoffEdgeY).toBe(kuopio.takeoffEdgeY);
    expect(def.kr).toBe(120);
    expect(Array.from(profileFromMeters(def).groundY)).toEqual(Array.from(profileFromMeters(kuopio).groundY));
  });

  it('parses curves, relative commands and the markers', () => {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-80 -40 340 160" data-name="Test Hill" data-kr="90" data-hs="104">
      <path id="profile" d="M -50 -20 L -8 -3 Q 0 0 0 0 l 1 1.2 C 30 8 60 30 80 40 S 120 60 150 62"/>
      <circle id="takeoff" cx="0" cy="0" r="0.5"/>
      <line id="inrun" x1="-50" x2="-1" data-kind="wood"/><line id="windnet" x1="0" x2="60"/><line id="outrun-end" x1="150" x2="150"/></svg>`;
    const p = parseProfileSvg(svg);
    expect(p.name).toBe('Test Hill');
    expect(p.kr).toBe(90);
    expect(p.hs).toBe(104);
    expect(p.points.length).toBeGreaterThan(10);
    expect(p.points.every((q, i) => i === 0 || q[0] >= (p.points[i - 1] as [number, number])[0])).toBe(true);
    expect(p.marks.inrun).toEqual({ x1: -50, x2: -1, kind: 'wood' });
    expect(p.marks.outrunEnd).toBe(150);
    expect(pathToPoints('M0 0 H 10 V 5 L 20 5').at(-1)).toEqual([20, 5]);
    expect(() => parseProfileSvg('<svg><path id="profile" d="M 0 0 A 5 5 0 0 1 10 10"/><circle id="takeoff" cx="0" cy="0"/></svg>')).toThrow(/not supported/);
  });

  it('shifts the drawing so that the take-off circle is the origin, and grows the grid for margin and run-out', () => {
    const svg = `<svg data-name="Off" data-kr="90"><path id="profile" d="M 100 80 L 150 98 L 151 100 L 250 120 L 300 125"/><circle id="takeoff" cx="150" cy="98" r="1"/></svg>`;
    const parsed = parseProfileSvg(svg);
    const plain = definitionFromProfile(parsed, { pk: 0.8 });
    expect(plain.profile[0]).toEqual([-50, -18]);
    expect(plain.mapWidth).toBeUndefined(); // fits the classic grid
    expect(plain.columns).toBeUndefined();
    const wide = definitionFromProfile(parsed, { pk: 0.8, marginLeftM: 100, outrunM: 300 });
    expect(wide.takeoffEdgeX).toBe(Math.round((100 + 50) / 0.2));
    expect(wide.mapWidth).toBeGreaterThan(1024);
    expect(wide.columns).toBeGreaterThan(PROFILE_COLUMNS);
    const p = profileFromMeters(wide);
    expect(p.width).toBe(wide.mapWidth);
    expect(p.groundY.length).toBe(wide.columns);
    // free margin: flat at the height of the first point, then the inrun descends
    expect(p.groundY[0]).toBe(p.groundY[100]);
  });

  it('reports P/K/HS by chord, slopes, drop, and warns about a weak take-off', () => {
    const ok = analyzeHill(load('kuopio'));
    expect(ok.K?.chord).toBeGreaterThanOrEqual(120);
    expect(ok.K?.chord).toBeLessThan(121);
    expect(ok.P?.chord).toBeCloseTo(80, 0);
    expect(ok.K?.slopeDeg).toBeGreaterThan(32);
    expect(ok.dropAt1m).toBeGreaterThanOrEqual(0.9);
    const bad = analyzeHill({ kr: 90, hs: 108, profile: [[-50, -18], [0, 0], [1, 0.3], [60, 12], [120, 20]] });
    expect(bad.warnings.some((w) => /drop under the edge/.test(w))).toBe(true);
    expect(bad.warnings.some((w) => /slope at K/.test(w))).toBe(true);
  });
});

describe('FIS generator (K5)', () => {
  it.each([90, 120, 185])('K%i: valid profile, K by chord, slope >= 32 deg at K, edge detected, no warnings', (K) => {
    const def = fisHill({ K });
    const r = analyzeHill(def);
    expect(def.schemaVersion).toBe(HILL_SCHEMA_VERSION);
    expect(r.warnings).toEqual([]);
    expect(r.K?.chord).toBeGreaterThanOrEqual(K);
    expect(r.K?.chord).toBeLessThan(K + 0.3);
    expect(r.K?.slopeDeg).toBeGreaterThanOrEqual(32);
    expect(r.HS?.slopeDeg).toBeLessThan((r.K?.slopeDeg ?? 0) - 3);
    expect(r.dropAt1m).toBeGreaterThanOrEqual(0.9);
    const p = profileFromMeters(def);
    // the table is horizontal and the step under the edge is detected as a drop > 3 px
    expect(slope(p, p.takeoffEdgeX)).toBe(0);
    expect(ground(p, p.takeoffEdgeX + 3) - ground(p, p.takeoffEdgeX)).toBeGreaterThan(3);
    const z = landingZone(p);
    expect(z.startX).toBeGreaterThan(p.takeoffEdgeX);
    expect(z.endX).toBeGreaterThan(z.kX);
    expect(def.profile.every((q, i) => i === 0 || q[0] > (def.profile[i - 1] as [number, number])[0])).toBe(true);
  });

  it('the table angle is a parameter (tests only): 10 deg makes the last table metres slope', () => {
    const def = fisHill({ K: 120, tableDeg: 10 });
    const y = (x: number): number => groundAtM(def.profile, x);
    expect(y(-2)).toBeLessThan(y(0));
    expect(y(-2) - y(0)).toBeCloseTo(-2 * Math.tan((10 * Math.PI) / 180), 0);
  });
});

describe('generated hills (K5): tuned to K, longer than 1301 columns, playable', () => {
  const index = JSON.parse(readFileSync('src/testdata/hills-v1/index.json', 'utf8')) as { hills: string[]; generated: string[] };
  it('are listed apart from the 20 originals', () => {
    expect(index.hills.length).toBe(20);
    expect(index.generated).toEqual(['gen-k90', 'gen-k120', 'gen-k185']);
  });
  it.each([['gen-k90', 90], ['gen-k120', 120], ['gen-k185', 185]] as const)('%s: ideal script gate 15 lands at K +-2 m, rarely over HS', (id, K) => {
    const def = load(id);
    expect(def.kr).toBe(K);
    const st = idealStats(profileFromMeters(def), def.hs, 30);
    expect(Math.abs(st.mean - K)).toBeLessThanOrEqual(2);
    expect(st.overHs).toBeLessThanOrEqual(0.1);
    expect(st.falls).toBeLessThanOrEqual(0.1);
  });
  it('ground() follows the grid length; originals keep the Q8 quirk', () => {
    const def = load('gen-k185');
    const p = profileFromMeters(def);
    expect(p.groundY.length).toBeGreaterThan(PROFILE_COLUMNS);
    expect(hillWidth(p)).toBeGreaterThan(1024);
    expect(ground(p, 1500)).toBe(p.groundY[1500]);
    expect(ground(p, p.groundY.length - 1)).toBe(0);
    const k = profileFromMeters(load('kuopio'));
    expect(ground(k, 1299)).toBe(k.groundY[1299]);
    expect(ground(k, 1300)).toBe(0);
    expect(hillWidth(k)).toBe(1024);
  });
  it('training: the ideal script flies and the long run-out ends on every generated hill', () => {
    const hills: TrainingHill[] = index.generated.map((id) => {
      const def = load(id);
      return { def, profile: profileFromMeters(def) };
    });
    hills.forEach((h, i) => {
      const s = new TrainingSession(hills, () => 99 + i, null);
      s.selectHill(i);
      playScriptedJump(s);
      const dist = (s.lastResult?.distanceDm ?? 0) / 10;
      expect(dist, h.def.id).toBeGreaterThan(h.def.kr * 0.8);
      expect(dist, h.def.id).toBeLessThan(h.def.hs * 1.1);
      finishOutrun(s);
      expect(s.stage, h.def.id).toBe('done');
    });
  });
});

import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { classifyColor, idealStats, playIdeal, classifyName, importPackProfile, landingZone, profileFromMeters, slope, type HillDefinition, type PackBase } from '../index';

const orig = (id: string): HillDefinition => JSON.parse(readFileSync(`src/testdata/hills-v1/${id}.json`, 'utf8')) as HillDefinition;
const baseOf = (d: HillDefinition): PackBase => ({ kr: d.kr, hs: d.hs, pk: d.pk, plsave: d.plsave, vxfinal: d.vxfinal, gates: d.gates });
const TEMPLATES = [
  { id: 'kuopio', right: 320 },
  { id: 'lahti', right: 320 },
  { id: 'planica', right: 480 },
];

describe('H1 template profiles (profiles/*.svg)', () => {
  for (const t of TEMPLATES) {
    it(`${t.id}: the file imports and its ground table is the original's, moved by the margins (+80, +40)`, () => {
      const o = orig(t.id);
      const svg = readFileSync(`src/testdata/profiles/${t.id}.svg`, 'utf8');
      const imp = importPackProfile(svg, baseOf(o), { id: `pack-${t.id}`, name: o.name });
      expect(imp.canvas).toEqual({ w: 80 + 1024 + t.right, h: 552 });
      expect(imp.def.takeoffEdgeX).toBe(o.takeoffEdgeX + 80);
      expect(imp.def.takeoffEdgeY).toBe(o.takeoffEdgeY + 40);
      expect(imp.def.mapWidth).toBe(imp.canvas.w);
      const a = profileFromMeters(o);
      const b = profileFromMeters(imp.def);
      for (let x = 0; x <= 1300; x++) expect(b.groundY[x + 80]).toBe((a.groundY[x] as number) + 40);
      // the slope index (what the sim reads) and the landing zone move with it
      for (let x = 20; x < 1200; x += 7) expect(slope(b, x + 80)).toBe(slope(a, x));
      const za = landingZone(a);
      const zb = landingZone(b);
      expect([zb.startX - 80, zb.kX - 80, zb.endX - 80]).toEqual([za.startX, za.kX, za.endX]);
    });

    it(`${t.id}: ideal jump on the template vs the original (same seeds, gate 15)`, () => {
      const o = orig(t.id);
      const imp = importPackProfile(readFileSync(`src/testdata/profiles/${t.id}.svg`, 'utf8'), baseOf(o), { id: `pack-${t.id}`, name: o.name });
      const a = profileFromMeters(o);
      const b = profileFromMeters(imp.def);
      const sa = idealStats(a, o.hs, 40);
      const sb = idealStats(b, o.hs, 40);
      console.info(`[H1 parity] ${t.id}: K${o.kr} ideal jump, 40 seeds, gate 15: original mean ${sa.mean.toFixed(1)} m (${sa.min.toFixed(0)}..${sa.max.toFixed(0)}), template mean ${sb.mean.toFixed(1)} m (${sb.min.toFixed(0)}..${sb.max.toFixed(0)}), difference ${(sb.mean - sa.mean).toFixed(1)} m`);
      expect(Math.abs(sb.mean - sa.mean)).toBeLessThanOrEqual(0.05);
      // the same ride: every seed gives the same distance as on the original
      for (let seed = 1; seed <= 12; seed++) expect(playIdeal(b, seed).distanceDm).toBe(playIdeal(a, seed).distanceDm);
    });
  }

  it('the jumper starts 10 columns after the start of the drawn inrun, so the margin is not ridden', () => {
    const o = orig('kuopio');
    const imp = importPackProfile(readFileSync('src/testdata/profiles/kuopio.svg', 'utf8'), baseOf(o), { id: 'x', name: 'x' });
    expect(imp.def.startColumn).toBe(90);
    const g = profileFromMeters(imp.def).groundY;
    expect(g[0]).toBe(g[80]); // the margin is flat ground
  });
});

describe('H1 profile offset', () => {
  it('moves edge, start and ground together; the shape (metres) and the ride are unchanged', () => {
    const o = orig('lahti');
    const svg = readFileSync('src/testdata/profiles/lahti.svg', 'utf8');
    const a = importPackProfile(svg, baseOf(o), { id: 'x', name: 'x' });
    const b = importPackProfile(svg, baseOf(o), { id: 'x', name: 'x', offset: { dx: 25, dy: -7 } });
    expect(b.def.takeoffEdgeX).toBe(a.def.takeoffEdgeX + 25);
    expect(b.def.takeoffEdgeY).toBe(a.def.takeoffEdgeY - 7);
    expect(b.def.startColumn).toBe((a.def.startColumn as number) + 25);
    const ga = profileFromMeters(a.def).groundY;
    const gb = profileFromMeters(b.def).groundY;
    for (let x = 100; x < 1300; x += 13) expect(gb[x + 25]).toBe((ga[x] as number) - 7);
    for (let seed = 1; seed <= 6; seed++) expect(playIdeal(profileFromMeters(b.def), seed).distanceDm).toBe(playIdeal(profileFromMeters(a.def), seed).distanceDm);
  });
});

describe('H1 importer: colours, styles, errors', () => {
  const wrap = (body: string, head = '') => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 300">${head}${body}</svg>`;
  const base: PackBase = { kr: 90, pk: 0.8, plsave: 0.32, vxfinal: 140 };
  const lines = {
    inrun: 'M 50 50 L 150 100',
    landing: 'M 150 100 L 151 108 L 300 160 L 590 200',
    edge: 'M 150 100 L 150 124',
  };

  it('classifies colours loosely and names as fallback', () => {
    expect(classifyColor('#0000FF')).toBe('inrun');
    expect(classifyColor('#00f')).toBe('inrun');
    expect(classifyColor('rgb(10, 20, 240)')).toBe('inrun');
    expect(classifyColor('#FF0000')).toBe('edge');
    expect(classifyColor('#e80c0c')).toBe('edge');
    expect(classifyColor('#000')).toBe('landing');
    expect(classifyColor('#808080')).toBeNull();
    expect(classifyName('Layer 1 Inrun')).toBe('inrun');
    expect(classifyName('takeoff')).toBe('edge');
    expect(classifyName('landing')).toBe('landing');
  });

  it('reads Affinity-style CSS classes, transforms and inherited stroke', () => {
    const style = '<style>.cls-1{fill:none;stroke:#0000ff;stroke-width:2px}.cls-2{fill:none;stroke:#000000}.cls-3{stroke:#ff0000;fill:none}</style>';
    const svg = wrap(
      `<g transform="translate(10 5)"><path class="cls-1" d="M 40 45 L 140 95"/><path class="cls-2" d="M 140 95 L 141 103 L 290 155"/><line class="cls-3" x1="140" y1="95" x2="140" y2="119"/></g>`,
      style,
    );
    const imp = importPackProfile(svg, base, { id: 't', name: 't' });
    expect(imp.def.takeoffEdgeX).toBe(150);
    expect(imp.def.takeoffEdgeY).toBe(100);
    expect(imp.profilePx.at(-1)).toEqual([300, 160]);
  });

  it('falls back to layer names when the colours changed', () => {
    const svg = wrap(`<path id="inrun" stroke="#3030a0" d="${lines.inrun}"/><path id="landing" stroke="#202020" d="${lines.landing}"/><line id="takeoff" stroke="#c03030" x1="150" y1="100" x2="150" y2="124"/>`);
    expect(importPackProfile(svg, base, { id: 't', name: 't' }).def.takeoffEdgeX).toBe(150);
  });

  it('ignores hidden layers and the background image', () => {
    const svg = wrap(`<g style="display:none"><path stroke="#000000" d="M 0 0 L 600 300"/></g><image x="0" y="0" width="10" height="10" href="data:image/png;base64,AAAA"/>` +
      `<path stroke="#0000FF" d="${lines.inrun}"/><path stroke="#000000" d="${lines.landing}"/><path stroke="#FF0000" d="${lines.edge}"/>`);
    expect(importPackProfile(svg, base, { id: 't', name: 't' }).warnings.some((w) => /gap|luka/.test(w))).toBe(false);
  });

  it('errors: no red stroke, gap, X going back', () => {
    const ok = `<path stroke="#0000FF" d="${lines.inrun}"/><path stroke="#000000" d="${lines.landing}"/><path stroke="#FF0000" d="${lines.edge}"/>`;
    expect(() => importPackProfile(wrap(ok.replace('#FF0000', '#00FF00')), base, { id: 't', name: 't' })).toThrow(/red/);
    expect(() => importPackProfile(wrap(ok.replace('M 150 100 L 151 108', 'M 190 100 L 191 108')), base, { id: 't', name: 't' })).toThrow(/luka|nak/);
    expect(() => importPackProfile(wrap(ok.replace('L 300 160', 'L 100 160')), base, { id: 't', name: 't' })).toThrow(/X maleje|cofa/);
  });

  it('drawn right to left is turned around; analysis gives P/K/HS', () => {
    const svg = wrap(`<path stroke="#0000FF" d="M 150 100 L 50 50"/><path stroke="#000000" d="M 590 200 L 300 160 L 151 108 L 150 100"/><path stroke="#FF0000" d="${lines.edge}"/>`);
    const imp = importPackProfile(svg, base, { id: 't', name: 't' });
    expect(imp.def.profile.every((p, i) => i === 0 || p[0] >= (imp.def.profile[i - 1] as [number, number])[0])).toBe(true);
    expect(imp.report.K).not.toBeNull();
  });
});

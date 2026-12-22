import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parsePackConfig } from './packLayers';
import { cloneGuides, computeGuides, guidesAtTop, guidesIn, insertGuide, liftGuides, normalizeGuides, removeGuide, GUIDES, LEGACY_GUIDE_IDS, VARIANT_GUIDES, type GuideId } from './guides';
import { ColumnIndex } from './input';
import { guideLines, guidesOf, modelFrom, acceptGuides } from '../editor/state';
import { polyY } from '../../tools/lib/snowLine.mjs';
import { classifyColor, classifyName } from '../sim';

const open = (id: string) => {
  const cfg = parsePackConfig(JSON.parse(readFileSync(`src/testdata/pack/${id}.json`, 'utf8')));
  return modelFrom(cfg, readFileSync(`src/testdata/${cfg.profile}`, 'utf8'), id);
};
const ALL = GUIDES.map((g) => g.id);
/** the lines every hill has (the structure variants are empty by default) */
const BASIC = ALL.filter((id) => !VARIANT_GUIDES.includes(id));
const at = (pts: [number, number][], x: number): number => polyY(pts, x);

describe('guide lines (H2+)', () => {
  for (const id of ['kuopio', 'lahti', 'planica']) {
    it(`${id}: the lines have the geometry that was asked for`, () => {
      const m = open(id);
      const imp = m.built!.pack.imp;
      const g = cloneGuides();
      const r = computeGuides(imp, m.cfg.base.kr, m.cfg.base.pk, g, ALL);
      const ground = imp.profilePx as [number, number][];
      const edge = Math.round(imp.lines.edge!.x);
      const end = Math.floor(ground[ground.length - 1]![0]);
      for (const gid of BASIC) expect(r.lines[gid]?.length, gid).toBeGreaterThan(1);
      for (const gid of VARIANT_GUIDES) expect(r.lines[gid], gid).toBeUndefined();
      const snow = r.lines.snow!;
      const base = r.lines['base-hill']!;
      for (let x = edge + 5; x < end - 5; x += 7) {
        // landing < snow (y grows downwards), and the foundation is never above the snow line
        expect(at(snow, x)).toBeGreaterThan(at(ground, x) - 0.01);
        expect(at(base, x)).toBeGreaterThanOrEqual(at(snow, x) - 0.5);
      }
      // the foundation is wide where it is steep and meets the snow line where the hill flattens
      const gap = (x: number): number => at(base, x) - at(snow, x);
      expect(Math.max(...Array.from({ length: Math.floor((end - edge) / 5) }, (_, i) => gap(edge + 5 + i * 5)))).toBeGreaterThan(10);
      expect(gap(end - 2)).toBeLessThan(1);
      // the inrun foundation widens downwards towards the edge
      const ramp = r.lines['base-ramp']!;
      const x0 = ramp[0]![0];
      const d0 = at(ramp, x0 + 1) - at(ground, x0 + 1);
      const d1 = at(ramp, edge - 1) - at(ground, edge - 1);
      expect(d0).toBeLessThan(d1);
      expect(d0).toBeGreaterThan(g.params['base-ramp'].start - 1);
      expect(d1).toBeGreaterThan(g.params['base-ramp'].max - 1);
      // bands stand on the flat run-out behind K
      expect(r.bandStart).not.toBeNull();
      const xs = r.bandStart!;
      expect((xs - edge) * (m.cfg.base.pk / 4)).toBeGreaterThanOrEqual(m.cfg.base.kr);
      const bands = r.lines.bands!;
      expect(at(ground, xs + 3) - at(bands, xs + 3)).toBeCloseTo(g.params.bands.height, 0);
    });
  }

  it('writes the chosen lines into the SVG without touching the drawn profile, and removes them again', () => {
    const m = open('kuopio');
    const before = Array.from(m.built!.hill.profile.groundY);
    const g = guidesOf(m);
    for (const k of ALL) g.on[k] = true;
    m.cfg.guides = JSON.parse(JSON.stringify(g));
    const done = acceptGuides(m, ['bands', 'base-ramp']);
    expect(done.sort()).toEqual(['bands', 'base-ramp']);
    expect(guidesIn(m.svg)).toEqual(expect.arrayContaining(['bands', 'base-ramp'])); // kuopio.svg already had the snow line
    expect(m.svgDirty).toBe(true);
    acceptGuides(m, ['bands']); // replaces, never doubles
    expect((m.svg.match(/id="bands"/g) ?? []).length).toBe(1);
    for (const id of ALL as GuideId[]) m.svg = insertGuide(m.svg, id, [[1, 1], [5, 5]]);
    expect(guidesIn(m.svg).length).toBe(ALL.length);
    // an SVG with every guide line imports to the same physics profile (the guides are never read as profile lines)
    const again = modelFrom(m.cfg, m.svg, 'kuopio');
    expect(again.error).toBeNull();
    expect(Array.from(again.built!.hill.profile.groundY)).toEqual(before);
    m.svg = removeGuide(m.svg, 'bands');
    expect(guidesIn(m.svg)).not.toContain('bands');
  });

  it('the cache follows the parameters and old snow settings carry over', () => {
    const m = open('kuopio');
    const a = guideLines(m)!;
    expect(a.lines.snow?.length).toBeGreaterThan(5);
    const g = guidesOf(m);
    g.on.bands = false;
    m.cfg.guides = JSON.parse(JSON.stringify(g));
    expect(guideLines(m)!.lines.bands).toBeUndefined();
    g.on.bands = true;
    m.cfg.guides = JSON.parse(JSON.stringify(g));
    expect(guideLines(m)!.lines.bands?.length).toBeGreaterThan(1);
    const old = normalizeGuides(undefined, { start: 20, max: 60, endK: 0.5 });
    expect(old.params.snow).toEqual({ start: 20, max: 60, endK: 0.5 });
    expect(old.on.snow).toBe(true);
  });
});

describe('guide lines in the SVG file (C: placement and namespace)', () => {
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">\n  <g transform="matrix(1,0,0,1,0,-7)">\n    <g id="profil"><path id="landing" d="M0 0 L9 9"/></g>\n    <path id="snow" inkscape:label="x" d="M1 2 L3 4"/>\n  </g>\n</svg>\n';
  it('insertGuide writes at the top level (outside any transformed group) and declares xmlns:inkscape', () => {
    const out = insertGuide('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 9 9">\n  <g transform="translate(0,-7)"><path id="inrun" d="M0 0 L1 1"/></g>\n</svg>\n', 'bands', [[1, 1], [5, 5]]);
    expect(guidesAtTop(out)).toBe(true);
    expect(out).toMatch(/<\/g>\n {2}<path id="bands"[^>]*\/>\n<\/svg>\n$/);
    expect(out).toContain('xmlns:inkscape="http://www.inkscape.org/namespaces/inkscape"');
    expect((insertGuide(out, 'bands', [[1, 1], [2, 2]]).match(/xmlns:inkscape/g) ?? []).length).toBe(1);
  });
  it('liftGuides moves old guide lines out of the group with the same numbers, and is a no-op afterwards', () => {
    expect(guidesAtTop(svg)).toBe(false);
    const out = liftGuides(svg);
    expect(guidesAtTop(out)).toBe(true);
    expect(out).toContain('<path id="snow" inkscape:label="x" d="M1 2 L3 4"/>');
    expect(out).toContain('<path id="landing" d="M0 0 L9 9"/>'); // the profile stays where it was
    expect(out.indexOf('id="snow"')).toBeGreaterThan(out.lastIndexOf('</g>'));
    expect(liftGuides(out)).toBe(out);
  });
  it('the profiles in the repository have their guide lines at the top level', () => {
    for (const f of ['src/testdata/profiles/kuusamo.svg', 'src/testdata/profiles/kuopio.svg']) {
      const s = readFileSync(f, 'utf8');
      expect(guidesAtTop(s), f).toBe(true);
      expect(s, f).toMatch(/xmlns:inkscape=/);
    }
  });
});

/** filled spans [top, bottom] of a closed outline in the column x */
const spans = (fill: [number, number][], x: number): [number, number][] => {
  const c = new ColumnIndex({ pts: fill, closed: true }).crossings(x + 0.5);
  const out: [number, number][] = [];
  for (let i = 0; i + 1 < c.length; i += 2) if (c[i + 1]! - c[i]! > 0.05) out.push([c[i]!, c[i + 1]!]);
  return out;
};
const setup = (id: string) => {
  const m = open(id);
  const imp = m.built!.pack.imp;
  const ground = imp.profilePx as [number, number][];
  const edge = Math.round(imp.lines.edge!.x);
  const end = Math.floor(ground[ground.length - 1]![0]);
  const run = (g = cloneGuides(), only: readonly GuideId[] = ALL) => computeGuides(imp, m.cfg.base.kr, m.cfg.base.pk, g, only);
  return { m, imp, ground, edge, end, run };
};
const HILLS = ['k15', 'k40', 'k90', 'k120', 'k185', 'k240', 'kuopio', 'kuusamo', 'lahti', 'planica'];

describe('base-hill under the take-off', () => {
  it.each(HILLS)('%s: starts on the snow line, no tail under the drop', (id) => {
    const { edge, run } = setup(id);
    const r = run(cloneGuides(), ['snow', 'base-hill']);
    const gap = (x: number): number => at(r.lines['base-hill']!, x) - at(r.lines.snow!, x);
    for (let x = edge + 1; x <= edge + 4; x++) expect(gap(x), `x ${x - edge}`).toBeLessThan(3);
    // it never dives and comes back up right behind the edge
    for (let x = edge + 1; x < edge + 25; x++) expect(gap(x + 1) - gap(x), `x ${x - edge}`).toBeGreaterThan(-2);
  });
});

describe('base-hill shape (editor rebuild)', () => {
  it.each(HILLS)('%s: smooth, out of the snow line at the take-off, back into it on the flat run-out', (id) => {
    const { m, edge, end, run } = setup(id);
    const g = cloneGuides();
    const r = run(g, ['snow', 'base-hill']);
    const gap = (x: number): number => at(r.lines['base-hill']!, x) - at(r.lines.snow!, x);
    // starts on the snow line, reaches (nearly) full depth on the steep part, ends on the snow line
    expect(gap(edge + 1)).toBeLessThan(1);
    const gaps = Array.from({ length: end - edge - 4 }, (_, i) => gap(edge + 2 + i));
    expect(Math.max(...gaps)).toBeGreaterThan(g.params['base-hill'].max * 0.8);
    expect(gap(end - 1)).toBeLessThan(1);
    // smooth: the depth has one hump (rises, then falls), no jumps (short hills descend over few columns, so up to 3 px)
    const peak = gaps.indexOf(Math.max(...gaps));
    for (let i = 1; i < gaps.length; i++) {
      expect(Math.abs(gaps[i]! - gaps[i - 1]!), `${id} x ${i}`).toBeLessThan(3);
      if (i < peak) expect(gaps[i]! - gaps[i - 1]!, `${id} rise x ${i}`).toBeGreaterThan(-0.35);
      else if (i > peak + 1) expect(gaps[i]! - gaps[i - 1]!, `${id} fall x ${i}`).toBeLessThan(0.35);
    }
    // "start" moves the point where it leaves the snow line further down the hill
    g.params['base-hill'].start = m.cfg.base.kr * 0.3;
    const later = run(g, ['snow', 'base-hill']);
    const gap2 = (x: number): number => at(later.lines['base-hill']!, x) - at(later.lines.snow!, x);
    const s = m.cfg.base.pk / 4;
    for (let x = edge + 1; (x - edge) * s < m.cfg.base.kr * 0.25; x += 3) expect(gap2(x)).toBeLessThan(1);
  });
});

describe('structure variants', () => {
  for (const id of ['k40', 'k90', 'k120', 'k240']) {
    it(`${id}: pylon inrun (Lahti) has a thin deck and two columns standing on one level`, () => {
      const { ground, imp, edge, run } = setup(id);
      const g = cloneGuides();
      g.params['base-ramp'].shape = 'pylon';
      const r = run(g, ['base-ramp', 'ramp-pylon']);
      const deck = r.lines['base-ramp']!;
      const x0 = Math.ceil(ground[0]![0]);
      for (let x = x0 + 2; x < edge - 2; x += 9) expect(Math.abs(at(deck, x) - at(ground, x) - g.params['base-ramp'].deck)).toBeLessThan(0.6);
      const fill = r.fills['ramp-pylon']!;
      const footY = imp.lines.edge!.y1 + g.params['base-ramp'].foot;
      const cols: number[] = [];
      for (let x = x0; x < edge; x++) {
        const s = spans(fill, x);
        if (s.length) {
          cols.push(x);
          expect(s[0]![1]).toBeCloseTo(footY, 0);
        }
      }
      expect(cols.filter((x, i) => i === 0 || x - cols[i - 1]! > 1).length).toBe(2);
      expect(cols.length).toBeLessThan((edge - x0) * 0.5); // open air under most of the inrun
    });

    it(`${id}: hanging landing slope (Oslo) is a thin deck with pillars over open air`, () => {
      const { edge, end, run } = setup(id);
      const g = cloneGuides();
      const solid = run(g, ['snow', 'base-hill']);
      g.params['base-hill'].shape = 'hanging';
      const r = run(g, ['snow', 'base-hill', 'hill-supports', 'hill-ground']);
      const gx = r.fills['hill-ground']!.map((p) => p[0]);
      const a = Math.min(...gx);
      const b = Math.max(...gx);
      const mid = Math.round((a + b) / 2);
      expect(Math.abs(at(r.lines['base-hill']!, mid) - at(r.lines.snow!, mid) - g.params['base-hill'].deck)).toBeLessThan(0.7);
      expect(spans(r.fills['hill-ground']!, mid)[0]![0] - at(r.lines['base-hill']!, mid)).toBeGreaterThan(g.params['base-hill'].gap - 3);
      // outside the hanging part nothing changes
      for (const x of [edge + 2, end - 3]) if (x < a - 16 || x > b + 16) expect(Math.abs(at(r.lines['base-hill']!, x) - at(solid.lines['base-hill']!, x))).toBeLessThan(0.7);
      // no wedge of sky at the ends: where the slab is not open yet, the ground starts at the foundation line
      for (const x of [a + 1, b - 2]) expect(spans(r.fills['hill-ground']!, x)[0]?.[0] ?? at(r.lines['base-hill']!, x + 0.5)).toBeLessThan(at(r.lines['base-hill']!, x + 0.5) + 3);
      const sup = r.fills['hill-supports']!;
      let pillarCols = 0;
      for (let x = a; x < b; x++) if (spans(sup, x).length) pillarCols++;
      expect(pillarCols).toBeGreaterThan(5);
      expect(pillarCols).toBeLessThan((b - a) / 2);
    });
  }

  it('switching a variant off takes its lines out of the SVG again', () => {
    const { m } = setup('k120');
    const g = guidesOf(m);
    g.params['base-ramp'].shape = 'pylon';
    g.params['base-hill'].shape = 'hanging';
    m.cfg.guides = JSON.parse(JSON.stringify(g));
    acceptGuides(m, ALL);
    expect(guidesIn(m.svg)).toEqual(expect.arrayContaining(VARIANT_GUIDES));
    g.params['base-ramp'].shape = 'solid';
    g.params['base-hill'].shape = 'solid';
    m.cfg.guides = JSON.parse(JSON.stringify(g));
    acceptGuides(m, ALL);
    for (const id of VARIANT_GUIDES) expect(guidesIn(m.svg)).not.toContain(id);
  });

  it('the dropped lines (town, snow-split, trees, stands, fence) are taken out when a file is opened, and old configs do not bring them back', () => {
    const old = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 9 9">\n  <path id="landing" d="M0 0 L9 9"/>\n${LEGACY_GUIDE_IDS.map((id) => `  <path id="${id}" d="M1 1 L2 2 Z"/>\n`).join('')}</svg>\n`;
    const out = liftGuides(old);
    for (const id of LEGACY_GUIDE_IDS) expect(out).not.toContain(`id="${id}"`);
    expect(out).toContain('id="landing"');
    const n = normalizeGuides({ on: { town: true, trees: true, bands: true }, params: { 'base-hill': { max: 30, fullDeg: 18 }, stands: { height: 3 } } } as never);
    expect(Object.keys(n.on).sort()).toEqual([...ALL].sort());
    expect(Object.keys(n.params)).not.toContain('stands');
    expect(n.on.bands).toBe(true);
    // the old foundation rule kept its depth; its "full from" slope becomes the slope where it starts to fade
    expect(n.params['base-hill']).toMatchObject({ max: 30, fadeDeg: 18 });
    expect('fullDeg' in n.params['base-hill']).toBe(false);
  });
});

describe('structure lines and the profile import', () => {
  // the importer skips the older guide ids by name; the new ones must not look like a profile line by colour or by any name
  it.each(VARIANT_GUIDES)('%s is neutral for the importer', (id) => {
    const meta = GUIDES.find((g) => g.id === id)!;
    expect(classifyColor(meta.color)).toBeNull();
    expect(classifyName(`${id} ${meta.label} (linia pomocnicza)`)).toBeNull();
  });
});

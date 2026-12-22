import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parsePackConfig } from '../vector/packLayers';
import { acceptSnow, addLayer, markers, modelFrom, moveLayer, pMeters, hsMeters, removeLayer, renameLayer, safetyOf, setAuto, setMarker, slug, snowPoints, stripOf } from './state';
import { insertSnow, removeSnow } from '../../tools/lib/snowLine.mjs';

const open = (id: string) => {
  const cfg = parsePackConfig(JSON.parse(readFileSync(`src/testdata/pack/${id}.json`, 'utf8')));
  return modelFrom(cfg, readFileSync(`src/testdata/${cfg.profile}`, 'utf8'), id);
};

describe('hill editor model (H2)', () => {
  it('opens the three packs without an import error', () => {
    for (const id of ['kuopio', 'lahti', 'planica']) {
      const m = open(id);
      expect(m.error).toBeNull();
      expect(m.built).not.toBeNull();
      expect(m.autoP && m.autoHs).toBe(true);
    }
  });

  it('K is a chord distance: the marker sits where the chord from the edge has that length', () => {
    const m = open('kuopio');
    const k = markers(m).find((x) => x.name === 'K')!;
    expect(Math.hypot(k.x, k.y)).toBeGreaterThanOrEqual(120);
    expect(Math.hypot(k.x, k.y)).toBeLessThan(121.5);
    setMarker(m, 'K', 100);
    expect(m.cfg.base.kr).toBe(100);
    // P and HS follow K while automatic
    expect(pMeters(m)).toBeCloseTo((2 / 3) * 100, 5);
    expect(hsMeters(m)).toBeCloseTo(120, 5);
    const k2 = markers(m).find((x) => x.name === 'K')!;
    expect(k2.x).toBeLessThan(k.x);
    // the physics K follows too
    expect(m.built!.pack.imp.def.kr).toBe(100);
  });

  it('P and HS are data only: they never change the physics profile or the tuning numbers', () => {
    const m = open('lahti');
    const before = Array.from(m.built!.hill.profile.groundY);
    const base = { ...m.cfg.base };
    setMarker(m, 'P', 50);
    setMarker(m, 'HS', 130);
    expect(m.autoP || m.autoHs).toBe(false);
    expect(Array.from(m.built!.hill.profile.groundY)).toEqual(before);
    expect(m.built!.pack.imp.def.plsave).toBe(base.plsave);
    expect(m.built!.pack.imp.def.vxfinal).toBe(base.vxfinal);
    expect(m.built!.pack.imp.def.kr).toBe(base.kr);
    setAuto(m, 'P', true);
    expect(pMeters(m)).toBeCloseTo((2 / 3) * base.kr, 5);
  });

  it('safety report and strip are available for every pack hill', () => {
    for (const id of ['kuopio', 'lahti', 'planica']) {
      const m = open(id);
      const r = safetyOf(m)!;
      expect(r.dropOk).toBe(true);
      expect(stripOf(m).length).toBeGreaterThan(300);
    }
  });

  it('layers: the first one is the terrain, order moves through z, rename keeps ids unique', () => {
    const m = open('kuopio');
    m.cfg.layers = [];
    const a = addLayer(m, 'FRONT1.png');
    const b = addLayer(m, 'BACK1.png');
    const c = addLayer(m, 'BACK2.png');
    expect(a.id).toBe('teren');
    expect(b.id).toBe('back1');
    expect(m.cfg.layers.map((l) => l.z)).toEqual([0, 1, 2]);
    moveLayer(m, 'back1', -1);
    const order = [...m.cfg.layers].sort((x, y) => x.z - y.z).map((l) => l.id);
    expect(order).toEqual(['back1', 'teren', 'back2']);
    expect(renameLayer(m, 'back2', 'teren')).toBe('back2'); // taken
    expect(renameLayer(m, 'back2', 'Daleki plan')).toBe('daleki-plan');
    removeLayer(m, c.id === 'back2' ? 'daleki-plan' : c.id);
    expect(m.cfg.layers).toHaveLength(2);
    expect(slug('Łódź 2027!')).toBe('odz-2027');
  });

  it('snow line: live points, accepted into the SVG once, removable', () => {
    const m = open('kuopio');
    const pts = snowPoints(m);
    expect(pts.length).toBeGreaterThan(5);
    const n = acceptSnow(m);
    expect(n).toBe(pts.length);
    expect(m.svgDirty).toBe(true);
    expect((m.svg.match(/id="snow"/g) ?? []).length).toBe(1);
    acceptSnow(m); // a second accept replaces, never adds
    expect((m.svg.match(/id="snow"/g) ?? []).length).toBe(1);
    // the drawn black line is untouched: the import of the SVG with the green line gives the same physics profile
    const again = modelFrom(m.cfg, m.svg, 'kuopio');
    expect(Array.from(again.built!.hill.profile.groundY)).toEqual(Array.from(open('kuopio').built!.hill.profile.groundY));
    expect(removeSnow(m.svg)).not.toContain('id="snow"');
    expect(insertSnow(removeSnow(m.svg), pts)).toContain('id="snow"');
  });
});

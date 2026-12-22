import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { applyRule, DEFAULT_RULES } from '../light/styles';
import { PolyCore, PolyMountains, PolyStyle, resolveStyle } from './poly';
import { previewLayers, previewSvg } from './preview';
import type { SceneStyle } from './types';

/** the styles of the site, and frozen copies of removed ones that still cover features of the format */
const raw = (id: string): unknown => JSON.parse(readFileSync(`${id === 'tatra' ? 'public/styles' : 'src/vector/style/fixtures'}/${id}.json`, 'utf8'));
const IDS = (JSON.parse(readFileSync('public/styles/index.json', 'utf8')) as { styles: string[] }).styles;
const paletteOf = (id: string): unknown => {
  const name = (raw(id) as { palette: unknown }).palette;
  return typeof name === 'string' ? JSON.parse(readFileSync(`public/palettes/${name}.json`, 'utf8')) : undefined;
};
const style = (id: string): SceneStyle => PolyStyle.normalize(raw(id), paletteOf(id));
const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;
const colours = (svg: string): string[] => [...new Set((svg.match(/#[0-9a-f]{6}\b/gi) ?? []).map((c) => c.toLowerCase()))];

describe('style files', () => {
  it('lists the one style of the site', () => {
    expect(IDS).toEqual(['tatra']);
  });

  it.each(IDS)('%s is valid, with 24–32 colours or a palette file of about 100', (id) => {
    expect(PolyStyle.validate(raw(id), paletteOf(id))).toEqual([]);
    const s = style(id);
    expect(s.id).toBe(id);
    const n = PolyStyle.colourCount(s);
    const [lo, hi] = s.paletteName ? [80, 256] : [24, 32];
    expect(n).toBeGreaterThanOrEqual(lo!);
    expect(n).toBeLessThanOrEqual(hi!);
  });
});

describe('validation', () => {
  const good = raw('alpine') as Record<string, any>;

  it('rejects a broken colour, a ramp of the wrong length, an unknown ramp and version', () => {
    const bad = clone(good);
    bad.version = 3;
    bad.palette.snow[1] = 'white';
    bad.palette.rock = bad.palette.rock.slice(0, 3);
    bad.palette.neon = ['#ff00ff'];
    const problems = PolyStyle.validate(bad);
    expect(problems.some((p) => p.includes('wersja'))).toBe(true);
    expect(problems.some((p) => p.includes('snow[1]'))).toBe(true);
    expect(problems.some((p) => p.includes('rock'))).toBe(true);
    expect(problems.some((p) => p.includes('neon'))).toBe(true);
    expect(() => PolyStyle.normalize(bad)).toThrow(/Zły styl/);
  });

  it('rejects an unknown season, time and fog plan', () => {
    const bad = clone(good);
    bad.seasons.spring = {};
    bad.times.noon = {};
    bad.fog.plans.moon = { haze: 1 };
    expect(PolyStyle.validate(bad)).toHaveLength(3);
  });

  it('fills in what is missing', () => {
    const s = PolyStyle.normalize({ version: 1, id: 'bare', palette: good.palette });
    expect(s.grade).toEqual({ warmth: 0, blueCut: 0, saturation: 1 });
    expect(s.seasons.summer.snowKeep).toBe(0);
    expect(s.fog).toEqual({ air: null, plans: {} });
    expect(s.times).toEqual({});
  });
});

describe('colour', () => {
  it('the rule of the style code is the game one', () => {
    for (const rule of Object.values(DEFAULT_RULES)) {
      for (const hex of ['#3c78b4', '#fbf8f1', '#1c3328', '#a8553a']) {
        for (const depth of [0, 0.4, 1]) expect(PolyStyle.applyRule(hex, rule, depth)).toBe(applyRule(hex, rule, depth).toLowerCase());
      }
    }
  });

  it('the grade takes saturation from the blues more than from the rest', () => {
    const g = { warmth: 0, blueCut: 0.5, saturation: 1 };
    const sat = (h: string): number => {
      const [r, gg, b] = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
      return Math.max(r!, gg!, b!) - Math.min(r!, gg!, b!);
    };
    expect(sat(PolyStyle.grade('#2060c0', g))).toBeLessThan(sat('#2060c0') * 0.7);
    expect(sat(PolyStyle.grade('#c06020', g))).toBe(sat('#c06020'));
  });
});

describe('palette mapping', () => {
  it.each(IDS)('%s: the generators get only colours of the palette', (id) => {
    for (const season of ['winter', 'summer'] as const) {
      const look = resolveStyle(style(id), season, 'day');
      const ok = PolyStyle.allowed(look);
      const core = PolyStyle.asCore(look) as Record<string, unknown>;
      const mountains = PolyStyle.asMountains(look) as Record<string, unknown>;
      for (const [k, v] of [...Object.entries(core), ...Object.entries(mountains)]) {
        if (k === 'label' || k === 'cover' || k === 'core') continue;
        const list = Array.isArray(v) ? v : typeof v === 'string' ? [v] : k === 'house' ? Object.values(v as object).flat() : [];
        for (const c of list) expect(ok.has(c as string), `${id} ${season} ${k} ${c}`).toBe(true);
      }
    }
  });

  it('summer turns the fields and slopes green and keeps the snow of the mountains', () => {
    const look = resolveStyle(style('alpine'), 'summer', 'day');
    const m = PolyStyle.asMountains(look) as { field: string[]; snow: string[] };
    expect(m.field).toEqual(look.ramps.grass);
    expect(m.snow).toEqual(look.ramps.snow);
  });

  it('a built thing in a style is drawn in palette colours only', () => {
    const look = resolveStyle(style('scandinavian-hills'), 'winter', 'day');
    const pal = PolyStyle.asCore(look) as { only: string[] };
    for (const kind of Object.keys(PolyCore.kinds).filter((k) => PolyCore.kinds[k]!.group === 'structure')) {
      const s = PolyCore.makeSprite(kind, { palette: pal, seed: 3 });
      for (const c of colours(s.body)) expect(pal.only, `${kind} ${c}`).toContain(c);
    }
  });
});

describe('the picture of a style', () => {
  it('is deterministic', () => {
    for (const id of IDS) expect(previewSvg(style(id), 'winter', 'dusk')).toBe(previewSvg(style(id), 'winter', 'dusk'));
  });

  it('changes with the seed of a plan', () => {
    const s = style('alpine');
    const other = clone(s);
    (other.generators.mountains as { plans: { massif: { seed: number } } }).plans.massif.seed += 1;
    expect(previewSvg(other, 'winter', 'day')).not.toBe(previewSvg(s, 'winter', 'day'));
  });

  it('has snow on the mountains in winter only, unless a style keeps some in summer', () => {
    const s = style('alpine');
    const massif = (st: SceneStyle, season: 'winter' | 'summer'): string => previewLayers(st, season, 'day').find((l) => l.key === 'massif')!.body;
    expect(massif(s, 'winter')).toContain('-snow');
    expect(massif(s, 'summer')).not.toContain('-snow');
    const glacier = clone(s);
    glacier.seasons.summer.snowKeep = 0.5;
    expect(massif(glacier, 'summer')).toContain('-snow');
  });

  it('shows no sun in overcast or fog', () => {
    for (const t of ['overcast', 'fog'] as const) expect(previewLayers(style('alpine'), 'winter', t)[0]!.body).not.toContain('sun');
    expect(previewLayers(style('alpine'), 'winter', 'day')[0]!.body).toContain('sun');
  });

  it('gives every time of day its own colours', () => {
    const s = style('scandinavian-hills');
    const pics = (['day', 'dusk', 'night', 'overcast'] as const).map((t) => previewSvg(s, 'winter', t));
    expect(new Set(pics).size).toBe(4);
  });
});

describe('generators without a style', () => {
  it('still take a palette id', () => {
    const o = { seed: 3, base: 120, count: 2, height: 60, variation: 0.75, valley: 45, blunt: 0.35, rough: 0.25, facet: 13, snowLine: 55, gullies: 25, irregularity: 0.6, haze: 0.1, mist: 0.4, green: 0, wooded: false, forest: 0, treeHeight: 8, treeRows: 2, forestLine: 4, palette: 'winter-day', light: 135, contrast: 1, id: 't' };
    const svg = PolyMountains.range(o, 320, 200);
    expect(svg).toContain('#');
    expect(svg).toBe(PolyMountains.range(o, 320, 200));
  });
});

describe('belts, summits and painted sprites of a range', () => {
  const o = { seed: 3, base: 120, count: 2, height: 80, variation: 0.75, valley: 45, blunt: 0.2, rough: 0.25, facet: 13, snowLine: 0, gullies: 25, irregularity: 0.6, haze: 0.1, mist: 0.2, green: 0, wooded: false, forest: 0, treeHeight: 8, palette: 'summer', light: 135, contrast: 1, id: 't' };
  const draw = (extra: object): string => PolyMountains.range({ ...o, ...extra }, 320, 200);

  it('each of them changes the drawing and stays deterministic', () => {
    const plain = draw({});
    for (const extra of [{ belts: [{ type: 'conifer', to: 40 }] }, { firn: 25 }, { flat: 0.6, wall: 0.7 }, { smooth: 1 }, { flip: true }, { belts: [{ type: 'conifer', to: 40 }], beltEdge: 'round' }, { stamps: [{ x: 0, y: -10, h: 12, k: 'broadleaf', s: 0, sn: 0, sd: 1 }] }]) {
      expect(draw(extra)).not.toBe(plain);
      expect(draw(extra)).toBe(draw(extra));
    }
  });
});

describe('winter snow by climate', () => {
  it('Finland: snowy forest, white meadows and frozen lakes in winter, green in summer', () => {
    const s = style('finnish');
    const look = resolveStyle(s, 'winter', 'day', 5);
    const m = PolyStyle.asMountains(look) as { wood: string[]; green: string[]; water: string[] };
    expect(look.snow.cover).toBeGreaterThanOrEqual(0.9);
    expect(m.wood.filter((c) => look.ramps.snow.includes(c)).length).toBeGreaterThanOrEqual(2);
    expect(m.green).toEqual(look.ramps.snow);
    expect(m.water[0]).toBe(look.ramps.snow[0]);
    const summer = PolyStyle.asMountains(resolveStyle(s, 'summer', 'day', 5)) as { wood: string[]; water: string[] };
    expect(summer.wood).toEqual(look.ramps.forest);
    expect(summer.water).toEqual(look.ramps.water);
  });

  it('a hill picks its snow cover from the style range by its seed: the same seed the same cover', () => {
    const s = style('beskids');
    const covers = [1, 2, 3, 4, 5, 6, 7, 8].map((seed) => resolveStyle(s, 'winter', 'day', seed).snow.cover);
    expect(resolveStyle(s, 'winter', 'day', 3).snow.cover).toBe(covers[2]);
    for (const c of covers) {
      expect(c).toBeGreaterThanOrEqual(0.3);
      expect(c).toBeLessThanOrEqual(0.85);
    }
    expect(new Set(covers).size).toBeGreaterThan(1);
  });
});

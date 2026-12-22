// Barrier sections and heights, distance styles and the substructure settings.
import { describe, expect, it } from 'vitest';
import { cameraAt } from '../compose';
import { CAMERA_AT, cameraFloor, hillLines } from '../frame';
import { layerFiles } from '../layerModel';
import { BOARD_STYLES, RAIL_KINDS, defaultVector, normalizeVector, type VectorRecipe } from '../recipe';
import { buildScene, sceneHash } from '../scene';
import { scenesToSvg } from '../svgExport';
import type { Shape } from '../types';
import { readHill } from './adapter';
import { railPlan } from './objects';
import { SUBSTRUCTURE_ROLES } from './substructure';
import { KNOLL_PRESETS, newKnoll, normalizeKnoll, planKnoll } from './knoll';
import { slopeCurve, zoneStrokes } from '../../game/render/pack/slopeOverlay';
import { loadTestHill } from './testHills';

const hill = loadTestHill('k120');
const lines = readHill(hill.frame);
const base = normalizeVector(hill.cfg.vector ?? defaultVector(1));
const recipe = (patch: Partial<VectorRecipe>): VectorRecipe => normalizeVector({ ...base, ...patch });
const shapes = (patch: Partial<VectorRecipe>, role?: string): Shape[] => {
  const all = buildScene(recipe(patch), hill.frame).layers.find((l) => l.id === 'hill')!.shapes;
  return role ? all.filter((s) => s.role === role) : all;
};
const span = (list: Shape[]): [number, number] => [Math.min(...list.map((s) => s.box[0])), Math.max(...list.map((s) => s.box[2]))];
const metres = (x: number, y: (x: number) => number): number => Math.hypot(x - lines.edge, y(x) - lines.inrun(lines.edge)) * lines.mPerPx;

describe('the camera', () => {
  it('keeps the jumper at 40% of the height, so the bottom of the view is free, and the baked ground reaches down far enough', () => {
    expect(CAMERA_AT).toEqual({ x: 0.35, y: 0.4 });
    expect(cameraAt(500, 300, { w: 2000, h: 800 }, { w: 320, h: 200 })).toEqual({ gx: 388, gy: 220 });
    const floor = cameraFloor(hill.frame);
    const L = hillLines(hill.frame.input);
    for (let x = L.start; x < L.end; x += 25) {
      const { gy } = cameraAt(x, L.profile(x), hill.frame.input, { w: 320, h: 200 });
      expect(floor(x)).toBeGreaterThanOrEqual(Math.min(hill.frame.input.h, gy + 200));
    }
  });
});

describe('barrier sections', () => {
  it('stand between the chosen distances from the edge', () => {
    const r = recipe({ railSpans: { inrun: { from: 20, to: 50 }, landing: { from: 40, to: 90 } } });
    const inrun = railPlan(r, 'inrun', lines)!;
    expect(metres(inrun.right, lines.inrun)).toBeCloseTo(20, 1);
    expect(metres(inrun.left, lines.inrun)).toBeCloseTo(50, 1);
    const land = railPlan(r, 'landing', lines)!;
    expect(metres(land.left, lines.landing)).toBeCloseTo(40, 1);
    expect(metres(land.right, lines.landing)).toBeCloseTo(90, 1);
    const [x0, x1] = span(shapes({ railSpans: r.railSpans }, 'barrier'));
    expect(x0).toBeGreaterThan(land.left - 3);
    expect(x1).toBeLessThan(land.right + 3);
  });

  it('take a height in metres; an empty or backwards section draws nothing', () => {
    const tall = railPlan(recipe({ railSpans: { landing: { height: 3 } } }), 'landing', lines)!;
    expect(tall.height * lines.mPerPx).toBeCloseTo(3, 5);
    expect(shapes({ railSpans: { landing: { from: 90, to: 40 } } }, 'barrier')).toEqual([]);
  });

  it('every kind draws on both places, only inside its section, and the plates move up over a tall one', () => {
    for (const { id } of RAIL_KINDS.filter((k) => k.id !== 'none')) {
      const patch = { rails: { inrun: id, landing: id }, railSpans: { landing: { from: 50, to: 70 } }, lamps: false };
      expect(shapes(patch, 'barrier').length, id).toBeGreaterThan(0);
      expect(shapes(patch, 'railing').length, id).toBeGreaterThan(0);
      expect(span(shapes(patch, 'barrier'))[1] - span(shapes(patch, 'barrier'))[0], id).toBeLessThan(90);
    }
    const top = (patch: Partial<VectorRecipe>): number => Math.min(...shapes(patch, 'board').map((s) => s.box[1]));
    expect(top({ railSpans: { landing: { height: 4 } } })).toBeLessThan(top({}));
  });

  it('lamps keep their places whatever the section is', () => {
    const lamps = (patch: Partial<VectorRecipe>): number[] => shapes(patch, 'railing').filter((s) => typeof s.fill === 'object').map((s) => s.box[0]);
    expect(lamps({ railSpans: { inrun: { from: 20, to: 30 } } })).toEqual(lamps({}));
  });

  it('only chosen values are stored', () => {
    expect(recipe({ railSpans: { inrun: {}, landing: { from: Number.NaN } } }).railSpans).toBeUndefined();
    expect(recipe({ railSpans: { landing: { height: 99 } } }).railSpans).toEqual({ landing: { height: 8 } });
  });
});

describe('colour and opacity of nets and panes', () => {
  const paints = (patch: Partial<VectorRecipe>): string => JSON.stringify(shapes(patch, 'barrier').map((s) => s.fill ?? s.stroke!.paint));

  it('take the chosen values; the others keep theirs', () => {
    const rails = { landing: 'glass' as const };
    expect(paints({ rails })).toContain('rgba(150,205,255,0.34)');
    expect(paints({ rails, railLooks: { landing: { color: '#FF0000', opacity: 0.7 } } })).toContain('rgba(255,0,0,0.7)');
    const net = paints({ rails: { landing: 'net' }, railLooks: { landing: { color: '#00AA00', opacity: 0.5 } } });
    expect(net).toContain('rgba(0,170,0,0.5)');
    expect(net).not.toContain('#E8652B');
    expect(paints({ railLooks: { landing: { color: '#FF0000' } } })).toBe(paints({}));
  });

  it('only chosen values are stored', () => {
    expect(recipe({ railLooks: { inrun: {}, landing: { color: 'x', opacity: 5 } } }).railLooks).toEqual({ landing: { opacity: 1 } });
  });
});

describe('distances on the landing hill', () => {
  const texts = (list: Shape[]): string[] => list.filter((s) => s.text).map((s) => s.text!.value);

  it('on a post without lines is the default and is not stored', () => {
    expect(recipe({ boardStyle: 'post' }).boardStyle).toBeUndefined();
    expect(recipe({ boardStyle: 'x' as 'post' }).boardStyle).toBeUndefined();
    expect(shapes({}, 'mark')).toEqual([]);
  });

  it('a hill saved with a line style in place of the boards keeps its lines', () => {
    const old = normalizeVector({ ...base, boards: true, boardStyle: 'bars' as 'post' });
    expect([old.boards, old.marks, old.boardStyle]).toEqual([false, 'bars', undefined]);
  });

  it('every board style and the numbered lines mark the same distances', () => {
    const places = texts(shapes({}, 'board'));
    for (const { id } of BOARD_STYLES) expect(texts(shapes({ boardStyle: id }, 'board')), id).toEqual(places);
    expect(texts(shapes({ boards: false, marks: 'ticks', markNumbers: true }, 'mark'))).toEqual(places);
  });

  it('boards and lines can be there together or each alone', () => {
    for (const boards of [true, false]) {
      for (const marks of ['ticks', 'bars', undefined] as const) {
        expect(shapes({ boards, marks }, 'board').length > 0, `${boards} ${marks}`).toBe(boards);
        expect(shapes({ boards, marks }, 'mark').length > 0, `${boards} ${marks}`).toBe(!!marks);
      }
    }
    // flat plates say the numbers themselves
    expect(texts(shapes({ boardStyle: 'side', marks: 'ticks', markNumbers: true }, 'mark'))).toEqual([]);
  });

  it('the lines stay on the white side and need no numbers', () => {
    for (const marks of ['ticks', 'bars'] as const) {
      const list = shapes({ marks }, 'mark');
      expect(list.some((s) => s.text)).toBe(false);
      expect(list.length).toBeGreaterThan(3);
      for (const s of list) {
        // move x y, line x y
        const [, x0, y0, , x1, y1] = s.d as [number, number, number, number, number, number];
        expect(y0).toBeGreaterThan(lines.landing(x0));
        expect(y1).toBeGreaterThan(y0);
        expect(y1).toBeLessThanOrEqual(lines.lip(x1));
      }
    }
  });

  it('the zone as strokes: P to HS, the first colour before K, the second from K on', () => {
    const curve = slopeCurve(hill.hill.def);
    const list = zoneStrokes(80, 120, 144, curve, { toK: 'blue', toHs: 'red' });
    const x = (m: number): number => curve.columnAt(m)!;
    expect(list[0]!.x0).toBeCloseTo(x(80), 5);
    expect(list.at(-1)!.x0).toBeCloseTo(x(144), 5);
    expect(list.filter((s) => s.color === 'blue').every((s) => s.x0 < x(120))).toBe(true);
    expect(list.find((s) => s.color === 'red')!.x0).toBeCloseTo(x(120), 5);
    expect(list.length).toBeGreaterThan(10);
    expect(recipe({ zoneStyle: 'ticks' }).zoneStyle).toBe('ticks');
  });
});

describe('dot patterns on the knoll', () => {
  const pattern = newKnoll(45);

  it('the ready patterns are grids with dots, the empty one without', () => {
    for (const p of KNOLL_PRESETS) {
      const dots = p.dots();
      expect(new Set(dots.map((r) => r.length)).size, p.id).toBe(1);
      expect(dots.join('').includes('#'), p.id).toBe(p.id !== 'empty');
    }
  });

  it('lie in the white side along the slope, on every test hill', () => {
    for (const id of ['k40', 'k120', 'k240', 'lahti']) {
      const h = loadTestHill(id);
      const geo = readHill(h.frame);
      const plan = planKnoll({ ...pattern, at: geo.kr * 0.4, width: geo.kr * 0.15 }, geo)!;
      expect(plan.dots.length, id).toBeGreaterThan(60);
      for (const d of plan.dots) {
        expect(d.y, id).toBeGreaterThan(geo.landing(d.x));
        expect(d.y, id).toBeLessThan(geo.lip(d.x));
      }
    }
  });

  it('is turned with the slope: the right end of a row lies lower', () => {
    const plan = planKnoll({ ...pattern, dots: ['#..................#'] }, lines)!;
    const [a, b] = plan.dots;
    expect(b!.x).toBeGreaterThan(a!.x);
    expect(b!.y - a!.y).toBeGreaterThan((b!.x - a!.x) * 0.2);
  });

  it('is drawn behind the lines and the flat plates, and only when set', () => {
    expect(shapes({}, 'knoll')).toEqual([]);
    const all = shapes({ knoll: [pattern], marks: 'ticks', boardStyle: 'side' });
    const first = (role: string): number => all.findIndex((s) => s.role === role);
    expect(first('knoll')).toBeGreaterThan(first('snow-surface'));
    expect(first('mark')).toBeGreaterThan(first('knoll'));
    expect(first('board')).toBeGreaterThan(first('mark'));
  });

  it('is stored cleaned: rows of one length, only # and .', () => {
    const [p] = normalizeKnoll([{ at: 30, dots: ['#x#', '##########'], color: 'nope' }])!;
    expect(p!.dots).toEqual(['#.#.......', '##########']);
    expect(p!.color).toBe('#1D5C40');
    expect(normalizeKnoll([{ at: 1, dots: [] }])).toBeUndefined();
  });
});

describe('the substructure', () => {
  const rest = (list: Shape[]): Shape[] => list.filter((s) => !SUBSTRUCTURE_ROLES.includes(s.role ?? '') && s.role !== 'substructure');

  it('a colour changes only its part', () => {
    const own = shapes({ substructure: { colours: { beam: '#802020' } } });
    const before = shapes({});
    const changed = own.filter((s, i) => JSON.stringify(s) !== JSON.stringify(before[i]));
    expect(own).toHaveLength(before.length);
    expect(new Set(changed.map((s) => s.role))).toEqual(new Set(['inrun-beam']));
    expect(changed.some((s) => s.fill === '#802020')).toBe(true);
  });

  it('a texture lies over its part, cut to its shape', () => {
    const list = shapes({ substructure: { textures: { foundation: { file: 'k120-tex-foundation.svg', w: 16, h: 8 } } } });
    const tex = list.filter((s) => s.image);
    expect(tex).toHaveLength(1);
    expect(tex[0]).toMatchObject({ role: 'foundation', tile: [16, 8] });
    expect(tex[0]!.clip!.length).toBeGreaterThan(20);
    const svg = scenesToSvg(buildScene(recipe({ substructure: { textures: { foundation: { file: 'a.svg', w: 16, h: 8 } } } }), hill.frame, ['hill']).layers, { w: 10, h: 10, file: () => '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 2 1"><rect width="1" height="1"/></svg>' });
    expect(svg).toContain('<pattern');
  });

  it('the own file replaces all of it and nothing else', () => {
    const list = shapes({ substructure: { file: 'k120-substructure.svg' } });
    expect(list.filter((s) => SUBSTRUCTURE_ROLES.includes(s.role ?? ''))).toEqual([]);
    expect(list[0]).toMatchObject({ role: 'substructure', image: 'k120-substructure.svg' });
    expect(rest(list)).toEqual(rest(shapes({})));
  });

  it('its pictures belong to the hill layer, bad names are dropped, nothing set leaves the scene as it was', () => {
    const r = recipe({ substructure: { file: 'a.svg', textures: { beam: { file: 'b.svg', w: 10, h: 10 }, wall: { file: '../x.svg', w: 1, h: 1 } } } });
    expect(layerFiles(r, 'hill')).toEqual(['a.svg', 'b.svg']);
    expect(layerFiles(r, 'ground')).toEqual([]);
    expect(recipe({ substructure: { colours: { beam: 'nope' } } }).substructure).toBeUndefined();
    expect(sceneHash(buildScene(recipe({ substructure: {} }), hill.frame))).toBe(sceneHash(buildScene(base, hill.frame)));
  });
});

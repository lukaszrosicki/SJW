import { describe, expect, it } from 'vitest';
import { loadTestHill } from '../hill2/testHills';
import { sceneFiles, styledScene } from '../light/apply';
import { lightingOf, layerOfFile, recolourFile } from '../light/load';
import { emptyLightFile, type LightStyleId } from '../light/styles';
import { addCrowdLayer, layerInfo, layerList, layerStack, motionOf, removeCustomLayer, JUMPER } from '../layerModel';
import { normalizeVector, type VectorRecipe } from '../recipe';
import { buildScene, sceneHash } from '../scene';
import { checkSvgLayer } from '../svgLayers';
import type { Shape } from '../types';
import { builtinFigureSvg, builtinFigures } from './figures';
import { figuresFor, fillOf, newCrowd, normalizeCrowd, seatsOf, takenSeats, type CrowdBlock, type CrowdCfg } from './model';
import { fansOf, standsRect } from './scene';

const hill = loadTestHill('k120');
const base = (): VectorRecipe => normalizeVector(hill.cfg.vector);

const area: CrowdBlock = { id: 1, kind: 'area', points: [[0.3, 0.5], [0.6, 0.5], [0.7, 0.6], [0.2, 0.6]], rows: 5, size: 0.03, spacing: 0.01, jitter: 0.5, far: 0.8 };
const line: CrowdBlock = { id: 2, kind: 'line', points: [[0.1, 0.8], [0.3, 0.7]], rows: 1, size: 0.04, spacing: 0.02, jitter: 0, far: 1 };
const crowd = (patch: Partial<CrowdCfg> = {}): CrowdCfg => ({ ...newCrowd(), blocks: [area, line], ...patch });
const rect = { x: 0, y: 0, w: 1000, h: 400 };

describe('the places of a crowd', () => {
  it('rows run from the far edge to the near one; the far ones are smaller and stand closer', () => {
    const seats = seatsOf({ ...crowd(), blocks: [{ ...area, jitter: 0 }] }, rect, 7);
    const row = (i: number) => seats.filter((s) => s.row === i);
    expect([row(0)[0]!.y, row(4)[0]!.y]).toEqual([200, 240]);
    expect(row(0)[0]!.h).toBeCloseTo(0.03 * 400 * 0.8);
    expect(row(4)[0]!.h).toBeCloseTo(0.03 * 400);
    expect(row(0).every((s) => s.x >= 300 - 1e-6 && s.x <= 600 + 1e-6)).toBe(true);
    expect(row(4).length).toBe(Math.floor(500 / 10) + 1);
    expect(seats.map((s) => s.row)).toEqual([...seats.map((s) => s.row)].sort((a, b) => a - b));
  });

  it('a line is one row between its ends', () => {
    const seats = seatsOf({ ...crowd(), blocks: [line] }, rect, 7);
    expect(new Set(seats.map((s) => s.row))).toEqual(new Set([0]));
    for (const s of seats) expect(s.y).toBeCloseTo(320 - (s.x - 100) / 5);
  });

  it('the same settings give the same places, and another block does not reshuffle them', () => {
    const a = seatsOf(crowd(), rect, 7);
    expect(seatsOf(crowd(), rect, 7)).toEqual(a);
    expect(seatsOf({ ...crowd(), blocks: [line] }, rect, 7)).toEqual(a.filter((s) => s.block === 2));
    expect(seatsOf(crowd(), rect, 8)).not.toEqual(a);
  });

  it('a fuller stand keeps everyone in place and only adds spectators', () => {
    const seats = seatsOf(crowd(), rect, 7);
    const few = takenSeats(seats, 0.35);
    const full = takenSeats(seats, 1);
    expect(full).toEqual(seats);
    expect(few.every((s) => full.includes(s))).toBe(true);
    expect(few.length / seats.length).toBeGreaterThan(0.25);
    expect(few.length / seats.length).toBeLessThan(0.45);
    expect(takenSeats(seats, 0)).toEqual([]);
    expect([fillOf(crowd(), 'empty'), fillOf(crowd(), 'few'), fillOf(crowd(), 'full')]).toEqual([0, 0.35, 1]);
  });

  it('the places lie on the picture: moving and scaling it takes them along', () => {
    const a = seatsOf(crowd(), rect, 7);
    const b = seatsOf(crowd(), { x: 50, y: -20, w: 2000, h: 800 }, 7);
    expect(b.length).toBe(a.length);
    b.forEach((s, i) => {
      expect(s.x).toBeCloseTo(50 + a[i]!.x * 2);
      expect(s.y).toBeCloseTo(-20 + a[i]!.y * 2);
      expect(s.h).toBeCloseTo(a[i]!.h * 2);
    });
  });
});

describe('figures', () => {
  it('the built-in ones are valid SVG files of the size they claim, arms down and up', () => {
    for (const season of ['winter', 'summer'] as const) {
      for (const f of builtinFigures(season)) {
        for (const p of [f, f.up!]) {
          const check = checkSvgLayer(builtinFigureSvg(p.file)!);
          expect(check.errors).toEqual([]);
          expect(check.size).toEqual({ w: p.w, h: p.h });
        }
      }
    }
    expect(builtinFigureSvg('k120-stadium.svg')).toBeUndefined();
  });

  it('own sets are picked like layer variants; without a fitting one the built-in figures stand', () => {
    const fig = (file: string) => [{ file, w: 10, h: 20 }];
    const c = crowd({ sets: [{ season: 'summer', figures: fig('s.svg') }, { weather: 'night', figures: fig('n.svg') }, { season: 'summer', weather: 'night', figures: fig('sn.svg') }] });
    const first = (style: LightStyleId) => figuresFor(c, style)[0]!.file;
    expect([first('day'), first('night'), first('summer-day'), first('summer-night')]).toEqual(['crowd-builtin-winter-1.svg', 'n.svg', 's.svg', 'sn.svg']);
    expect(figuresFor(crowd({ sets: [{ figures: fig('all.svg') }] }), 'dusk')[0]!.file).toBe('all.svg');
  });

  it('reads only what it understands, and reading twice changes nothing', () => {
    const c = normalizeCrowd({ host: 'custom-1', blocks: [area, { kind: 'area', points: [[0, 0]] }, { ...line, id: 1 }], sets: [{ figures: [{ file: '../x.svg', w: 1, h: 1 }, { file: 'a.svg', w: 4, h: 8, up: { file: 'b.svg', w: 4, h: 0 } }] }], few: 9 })!;
    expect(c.blocks.map((b) => b.id)).toEqual([1, 2]);
    expect(c.sets![0]!.figures).toEqual([{ file: 'a.svg', w: 4, h: 8 }]);
    expect(c.few).toBe(1);
    expect(normalizeCrowd(c)).toEqual(c);
  });
});

describe('the crowd layer of a hill', () => {
  const withCrowd = (patch: Partial<VectorRecipe> = {}): { r: VectorRecipe; id: `custom-${number}` } => {
    const r = base();
    const id = addCrowdLayer(r, 'kibice', 'stadium');
    r.extra![0]!.crowd!.blocks = [area, line];
    return { r: normalizeVector({ ...r, ...patch }), id };
  };
  const shapes = (r: VectorRecipe, id: string, style: LightStyleId, stands: 'empty' | 'few' | 'full'): Shape[] =>
    styledScene(buildScene(r, hill.frame), r, lightingOf(r, emptyLightFile(), style), stands).layers.find((l) => l.id === id)?.shapes ?? [];

  it('stands right in front of its stands layer, behind the jumper, and takes its parallax and motion', () => {
    const { r, id } = withCrowd({ parallax: { stadium: { x: 0.8, y: 0.7 } }, motion: { stadium: { kind: 'sway', dx: 1, dy: 0, period: 3 } } });
    const stack = layerStack(r);
    expect(stack[stack.indexOf('stadium') + 1]).toBe(id);
    expect(stack.indexOf(id)).toBeLessThan(stack.indexOf(JUMPER));
    expect([layerInfo(r, id).parallax, layerInfo(r, id).parallaxY]).toEqual([0.8, 0.7]);
    expect(motionOf(r, id)).toEqual(r.motion!.stadium);
    removeCustomLayer(r, id);
    expect(layerList(r).some((l) => l.crowd)).toBe(false);
  });

  it('shows nobody without an attendance, and then the scene is as without the layer', () => {
    const { r, id } = withCrowd();
    expect(shapes(r, id, 'day', 'empty')).toEqual([]);
    const plain = base();
    const styled = (x: VectorRecipe) => sceneHash(styledScene(buildScene(x, hill.frame), x, lightingOf(x, emptyLightFile(), 'day')));
    expect(styled(r)).toBe(styled(plain));
  });

  it('few is a part of full, in the same places', () => {
    const { r, id } = withCrowd();
    const few = shapes(r, id, 'day', 'few');
    const full = shapes(r, id, 'day', 'full');
    expect(few.length).toBeGreaterThan(0);
    const at = new Set(full.map((s) => JSON.stringify(s)));
    expect(few.every((s) => at.has(JSON.stringify(s)))).toBe(true);
    expect(full.every((s) => s.image!.startsWith('crowd-builtin-winter') && s.fan!.up)).toBe(true);
    expect(shapes(r, id, 'summer-day', 'full').map((s) => s.box[3])).toEqual(full.map((s) => s.box[3]));
  });

  it('both pictures of every spectator are loaded: arms down and arms up', () => {
    const { r } = withCrowd();
    const files = sceneFiles(styledScene(buildScene(r, hill.frame), r, lightingOf(r, emptyLightFile(), 'day'), 'full'));
    expect(files.some((f) => /^crowd-builtin-winter-[1-6][.]svg$/.test(f))).toBe(true);
    expect(files.some((f) => /^crowd-builtin-winter-[1-6]-up[.]svg$/.test(f))).toBe(true);
  });

  it('the figures belong to the layer, so the lighting style colours them', () => {
    const { r, id } = withCrowd();
    const file = sceneFiles(styledScene(buildScene(r, hill.frame), r, lightingOf(r, emptyLightFile(), 'night'), 'full')).find((f) => f.startsWith('crowd-'))!;
    expect(layerOfFile(r, file)).toBe(id);
    const text = builtinFigureSvg(file)!;
    expect(recolourFile(r, lightingOf(r, emptyLightFile(), 'night'), file, text)).not.toBe(text);
    expect(recolourFile(r, lightingOf(r, emptyLightFile(), 'day'), file, text)).toBe(text);
  });

  it('goes with the stands: their picture place moves it, hiding them hides it', () => {
    const { r, id } = withCrowd({ mode: 'manual', files: { stadium: 'st.svg' }, place: { stadium: { x: 100, y: 10, sx: 0.5, sy: 0.5 } } });
    const layer = { w: 1000, h: 400 };
    expect(standsRect(r, r.extra![0]!.crowd!, layer)).toEqual({ x: 100, y: 10, w: 500, h: 200 });
    expect(fansOf(r, id, layer, 'full').length).toBeGreaterThan(0);
    expect(shapes({ ...r, layers: { stadium: false } }, id, 'day', 'full')).toEqual([]);
    const hidden = normalizeVector({ ...r, variants: { stadium: [{ weather: 'night' }] } });
    expect(shapes(hidden, id, 'night', 'full')).toEqual([]);
    expect(shapes(hidden, id, 'day', 'full').length).toBeGreaterThan(0);
  });
});

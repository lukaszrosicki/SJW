import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { buildPackHill } from '../game/pack';
import { parsePackConfig } from './packLayers';
import { parallel, yOf } from './curve';
import { cameraFloor, hillLines, layerSize, type SceneFrame } from './frame';
import { frameFrom, hillScene } from './hillScene';
import { FRONT_CLEAR, frontRoof, frontTrees } from './layers/front';
import { makeRng } from './rng';
import { VEC_LAYERS, defaultVector, normalizeVector, vectorSeed } from './recipe';
import { buildScene, sceneHash } from './scene';
import { groupLayers, planTiles, tileBytes } from './tiles';
import type { VecScene } from './types';

const FOV = { w: 320, h: 200 };

function load(id: string) {
  const cfg = parsePackConfig(JSON.parse(readFileSync(`src/testdata/pack/${id}.json`, 'utf8')));
  const svg = readFileSync(`src/testdata/${cfg.profile}`, 'utf8');
  const { pack } = buildPackHill(cfg, svg);
  const frame = frameFrom(pack.imp, svg, cfg, FOV) as SceneFrame;
  return { cfg, svg, pack, frame };
}

const k120 = load('k120');
const sceneOf = (frame: SceneFrame, seed = 971): VecScene => buildScene(defaultVector(seed), frame);

describe('vector graphics: recipe', () => {
  it('fills up and clamps a partial recipe', () => {
    const r = normalizeVector({ peaks: 99, trees: -1, lamps: false }, 5);
    expect(r).toEqual({ ...defaultVector(5), peaks: 1.6, trees: 0, lamps: false });
  });

  it('the recipes of the test hills are complete (normalising changes nothing)', () => {
    for (const id of ['k15', 'k40', 'k90', 'k120', 'k185', 'k240']) {
      const cfg = parsePackConfig(JSON.parse(readFileSync(`src/testdata/pack/${id}.json`, 'utf8')));
      expect(cfg.vector, id).toBeDefined();
      expect(normalizeVector(cfg.vector), id).toEqual(cfg.vector);
    }
  });

  it('every hill shipped in the pack builds its vector scene', () => {
    const { hills } = JSON.parse(readFileSync('public/hills/pack/index.json', 'utf8')) as { hills: string[] };
    expect(hills.length).toBeGreaterThan(0);
    for (const id of hills) {
      const cfg = parsePackConfig(JSON.parse(readFileSync(`public/hills/pack/${id}.json`, 'utf8')));
      const svg = readFileSync(cfg.profile, 'utf8');
      expect(hillScene(buildPackHill(cfg, svg).pack.imp, svg, cfg, FOV)?.layers.length, id).toBeGreaterThan(0);
    }
  });

  it('a hill without a recipe has no scene', () => {
    const { cfg, svg, pack } = load('kuopio');
    expect(cfg.vector).toBeUndefined();
    expect(hillScene(pack.imp, svg, cfg, FOV)).toBeNull();
  });

});

describe('vector graphics: determinism', () => {
  it('the random stream depends only on seed and salt', () => {
    const run = (seed: number, salt: number) => Array.from({ length: 5 }, makeRng(seed, salt).next);
    expect(run(1, 2)).toEqual(run(1, 2));
    expect(run(1, 3)).not.toEqual(run(1, 2));
    expect(run(2, 2)).not.toEqual(run(1, 2));
  });

  it('the same seed, recipe and hill give the same shapes; another seed other ones', () => {
    const a = sceneHash(sceneOf(k120.frame));
    expect(sceneHash(sceneOf(load('k120').frame))).toBe(a);
    expect(sceneHash(sceneOf(k120.frame, 972))).not.toBe(a);
  });

  it('never calls Math.random', () => {
    const real = Math.random;
    Math.random = () => {
      throw new Error('Math.random in a vector scene');
    };
    try {
      expect(() => sceneOf(k120.frame)).not.toThrow();
    } finally {
      Math.random = real;
    }
  });

  it('one knob does not reshuffle the other layers', () => {
    const a = sceneOf(k120.frame);
    const b = buildScene({ ...defaultVector(971), clouds: 2 }, k120.frame);
    for (const l of a.layers) {
      const other = b.layers.find((x) => x.id === l.id)!;
      if (l.id === 'clouds') expect(other.shapes).not.toEqual(l.shapes);
      else expect(other.shapes).toEqual(l.shapes);
    }
  });

  it('layers can be switched off', () => {
    const scene = buildScene({ ...defaultVector(1), layers: { front: false, clouds: false } }, k120.frame);
    expect(scene.layers.map((l) => l.id)).toEqual(VEC_LAYERS.map((l) => l.id).filter((id) => id !== 'front' && id !== 'clouds' && id !== 'stadium' && !id.startsWith('glow'))); // the stadium and the lights show only with something of the user
  });
});

describe('vector graphics: geometry', () => {
  const scene = sceneOf(k120.frame);
  const lines = hillLines(k120.frame.input);

  it('parallax layers cover the view at every camera position, the ground covers the canvas', () => {
    for (const l of scene.layers) {
      if (l.parallax === 1) expect([l.w, l.h]).toEqual([Math.ceil(k120.frame.input.w), Math.ceil(k120.frame.input.h)]);
      else expect({ w: l.w, h: l.h }).toEqual(layerSize(k120.frame, l.parallax, l.parallaxY));
    }
  });

  it('the surfaces follow the profile of the SVG', () => {
    const profile = k120.pack.imp.profilePx;
    const edge = k120.frame.input.edge.x;
    const inrun = yOf(k120.frame.input.inrun);
    for (const [x, y] of profile) {
      if (x < edge) expect(lines.inrun(x)).toBeCloseTo(inrun(x), 6);
      else if (x > edge + 0.5) expect(lines.landing(x)).toBeCloseTo(y, 6);
    }
    // the white side of the landing hill starts exactly on the profile
    const white = scene.layers.find((l) => l.id === 'hill')!.shapes.find((s) => s.role === 'snow-surface')!;
    expect(white.d[1]).toBeCloseTo(edge, 1);
    expect(white.d[2]).toBeCloseTo(lines.landing(edge), 1);
  });

  it('a parallel curve keeps its distance on a slope', () => {
    const pts = parallel((x) => x, 0, 100, 5);
    for (const [x, y] of pts.slice(1, -1)) expect(Math.abs(y - x) / Math.SQRT2).toBeCloseTo(5, 1);
  });

  it('the snow and the dark band stay under the riding surface', () => {
    for (let x = lines.edge + 1; x < lines.end; x += 7) {
      expect(lines.lip(x)).toBeGreaterThan(lines.landing(x) + 4);
      expect(lines.bandBottom(x)).toBeGreaterThan(lines.lip(x));
      expect(lines.ground(x)).toBeGreaterThan(lines.lip(x));
    }
    for (let x = lines.start; x < lines.edge; x += 7) expect(lines.ground(x)).toBeGreaterThan(lines.inrun(x) + 4);
  });

  it('foreground firs stay well below the profile on every Modern hill', () => {
    for (const id of ['k15', 'k40', 'k90', 'k120', 'k185', 'k240']) {
      const { frame } = load(id);
      const l = hillLines(frame.input);
      const trees = frontTrees(frame, defaultVector(vectorSeed(id)), l);
      expect(trees.length).toBeGreaterThan(0);
      for (const t of trees) {
        for (let x = t.x - t.h * 0.3; x <= t.x + t.h * 0.3; x += 3) {
          expect(t.y - t.h).toBeGreaterThanOrEqual(frontRoof(l, x) - 1);
          expect(t.y - t.h).toBeGreaterThanOrEqual(l.profile(x) + FRONT_CLEAR - 1);
        }
      }
    }
  });
});

describe('vector graphics: the bake plan', () => {
  it('merges the layers that move together', () => {
    expect(groupLayers(sceneOf(k120.frame)).map((g) => g.id)).toEqual(['sky', 'clouds', 'mtn-far', 'fog-far', 'ridges', 'fog-mid', 'valley', 'fog-valley', 'forest', 'ground+hill+bands+front']);
  });

  it('keeps every tile within the safe canvas size and K240 in Full HD within the memory budget', () => {
    const { frame } = load('k240');
    const scene = sceneOf(frame, vectorSeed('k240'));
    let bytes = 0;
    for (const g of groupLayers(scene)) {
      const tiles = planTiles(g, 5, 1024, g.parallax === 1 ? scene.floor : undefined);
      for (const t of tiles) {
        expect(t.w).toBeLessThanOrEqual(1024);
        expect(t.h).toBeLessThanOrEqual(1024);
        expect(t.px + t.w).toBeLessThanOrEqual(Math.ceil(g.w * 5));
      }
      bytes += tileBytes(tiles);
    }
    expect(bytes / 1048576).toBeLessThan(256);
  });

  it('cuts off only what the game camera can never show', () => {
    const f = k120.frame;
    const floor = cameraFloor(f);
    const profile = yOf([...f.input.inrun, ...f.input.landing]);
    const lines = hillLines(f.input);
    // the camera rule of PackRenderer.camera, for a jumper on the profile and one high in the air
    for (let x = lines.start; x <= lines.end; x += 5) {
      for (const air of [0, 40]) {
        const gx = Math.max(0, Math.min(f.input.w - f.fovW, x - f.fovW * 0.35));
        const gy = Math.max(0, Math.min(f.input.h - f.fovH, profile(x) - air - f.fovH * 0.55));
        for (let col = gx; col <= gx + f.fovW; col += 16) expect(floor(col)).toBeGreaterThanOrEqual(gy + f.fovH);
      }
    }
  });
});

describe('vector graphics: scale of far layers', () => {
  it('normalizes: 0.4 … 1, rounded, and 1 is left out', () => {
    expect(normalizeVector({ scale: { 'mtn-far': 0.7, ridges: 1, clouds: 0.1, sky: 0.734 } }, 1).scale).toEqual({ 'mtn-far': 0.7, clouds: 0.4, sky: 0.73 });
    expect(normalizeVector({ scale: { ridges: 1 } }, 1).scale).toBeUndefined();
    expect(normalizeVector({}, 1).scale).toBeUndefined();
  });
});

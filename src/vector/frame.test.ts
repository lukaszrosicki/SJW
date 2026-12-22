import { describe, expect, it } from 'vitest';
import { NO_FIT, designFrame, horizonOf, layerFit, layerSize, type SceneFrame } from './frame';
import type { ArtInput } from './input';

// layerFit reads only the canvas size of the input
const input = { w: 1263, h: 474 } as ArtInput;
const frame = (fov: { w: number; h: number }, design?: { w: number; h: number }): SceneFrame => ({ input, fovW: fov.w, fovH: fov.h, ...(design ? { design } : {}) });
const D = { w: 320, h: 200 };
const HORIZON = 0.53;

/** the screen span [from, to] of a fitted layer over the whole reach of the camera, grid px */
function covers(f: SceneFrame, p: number, py: number): boolean {
  const { w, h } = layerSize(f, p, py);
  const fit = layerFit(f, p, py, HORIZON);
  for (const gx of [0, input.w - f.fovW]) {
    const left = fit.ox - p * gx;
    if (left > 1e-6 || left + w * fit.e < f.fovW - 1e-6) return false;
  }
  for (const gy of [0, input.h - f.fovH]) {
    const top = fit.oy - py * gy;
    if (top > 1e-6 || top + h * fit.e < f.fovH - 1e-6) return false;
  }
  return true;
}

describe('far layers in a wider view (layerFit)', () => {
  it('the 16:10 view: no fit, the layer sizes as before', () => {
    expect(layerFit(frame(D), 0.12, 0.08, HORIZON)).toBe(NO_FIT);
    expect(layerFit(frame(D, D), 0.12, 0.08, HORIZON)).toBe(NO_FIT);
    expect(layerSize(frame({ w: 384, h: 216 }, D), 0.28, 0.18)).toEqual(layerSize(frame(D), 0.28, 0.18));
  });
  it('16:9 (384x216): every far layer covers the camera reach, scaled up, never down', () => {
    const f = frame({ w: 384, h: 216 }, D);
    for (const [p, py] of [[0, 0], [0.04, 0.02], [0.12, 0.08], [0.28, 0.18], [0.48, 0.32], [0.75, 0.55]] as const) {
      expect(covers(f, p, py)).toBe(true);
      expect(layerFit(f, p, py, HORIZON).e).toBeGreaterThanOrEqual(1);
    }
    // the sky has no parallax: 384 / 320
    expect(layerFit(f, 0, 0, HORIZON).e).toBeCloseTo(1.2, 5);
    // a near layer barely grows
    expect(layerFit(f, 0.75, 0.55, HORIZON).e).toBeLessThan(1.05);
  });
  it('the horizon row stays at the same part of the screen', () => {
    const f = frame({ w: 384, h: 216 }, D);
    const py = 0.08;
    const fit = layerFit(f, 0.12, py, HORIZON);
    // the camera HORIZON_AT (0.4) of its way down
    const gy = 0.4 * (input.h - f.fovH);
    const row = fit.oy + horizonOf(f, py, HORIZON) * fit.e - py * gy;
    expect(row / f.fovH).toBeCloseTo(HORIZON, 5);
  });
  it('21:9 and 4:3 views are covered too', () => {
    for (const v of [{ w: 504, h: 216 }, { w: 320, h: 240 }]) {
      const f = frame(v, D);
      for (const [p, py] of [[0, 0], [0.12, 0.08], [0.75, 0.55]] as const) expect(covers(f, p, py)).toBe(true);
    }
  });
  it('designFrame: the design view on the same hill', () => {
    expect(designFrame(frame({ w: 384, h: 216 }, D))).toMatchObject({ fovW: 320, fovH: 200 });
  });
});

describe('far layers drawn smaller (recipe.scale)', () => {
  it('scale 0.7: the layer is larger in its own px and drawn at about 0.7, still covering the reach', () => {
    for (const view of [D, { w: 384, h: 216 }]) {
      const f = frame(view, D);
      for (const [p, py] of [[0, 0], [0.12, 0.08], [0.28, 0.18]] as const) {
        const one = layerSize(f, p, py);
        const big = layerSize(f, p, py, 0.7);
        expect(big.w).toBeGreaterThanOrEqual(Math.floor(one.w / 0.7) - 1);
        const fit = layerFit(f, p, py, HORIZON, 0.7);
        expect(fit.e).toBeGreaterThanOrEqual(0.7);
        expect(fit.e).toBeLessThan(view.w === 320 ? 0.71 : 0.86);
        // covers: the same check as above, with the larger layer
        const { w, h } = big;
        for (const gx of [0, input.w - f.fovW]) {
          const left = fit.ox - p * gx;
          expect(left).toBeLessThanOrEqual(1e-6);
          expect(left + w * fit.e).toBeGreaterThanOrEqual(f.fovW - 1e-6);
        }
        for (const gy of [0, input.h - f.fovH]) {
          const top = fit.oy - py * gy;
          expect(top).toBeLessThanOrEqual(1e-6);
          expect(top + h * fit.e).toBeGreaterThanOrEqual(f.fovH - 1e-6);
        }
      }
    }
  });
  it('scale 0.7: the horizon stays on its screen row', () => {
    const f = frame({ w: 384, h: 216 }, D);
    const fit = layerFit(f, 0.12, 0.08, HORIZON, 0.7);
    const gy = 0.4 * (input.h - f.fovH);
    expect((fit.oy + horizonOf(f, 0.08, HORIZON, 0.7) * fit.e - 0.08 * gy) / f.fovH).toBeCloseTo(HORIZON, 5);
  });
});

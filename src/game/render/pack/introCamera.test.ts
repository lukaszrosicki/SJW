import { describe, expect, it } from 'vitest';
import { introCamera } from './introCamera';

const canvas = { w: 1024, h: 512 };
const fov = { w: 384, h: 216 };

describe('the drive of the camera', () => {
  it('ends exactly at the usual view', () => {
    const c = introCamera(canvas, fov, { x: 12, y: 40 }, 1);
    expect(c.gx).toBeCloseTo(12);
    expect(c.gy).toBeCloseTo(40);
    expect(c.scale).toBe(1);
  });

  it('a plane of any depth covers the view all the way', () => {
    for (const u of [0, 0.2, 0.5, 0.8, 1]) {
      const c = introCamera(canvas, fov, { x: 0, y: 30 }, u);
      for (const p of [0, 0.1, 0.4, 0.75, 1]) {
        const k = 1 + (c.scale - 1) * p;
        for (const [f, way, t] of [[fov.w, canvas.w - fov.w, c.tx], [fov.h, canvas.h - fov.h, c.ty]] as const) {
          const left = -t * way * p * k + t * f * (1 - k);
          const right = left + (f + way * p) * k;
          expect(left).toBeLessThanOrEqual(1e-6);
          expect(right).toBeGreaterThanOrEqual(f - 1e-6);
        }
      }
    }
  });
});

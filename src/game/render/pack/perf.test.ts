import { describe, expect, it } from 'vitest';
import { PERF, estimateStatic, frameStats, judge, makePerfRecord, percentile } from './perf';

const F320 = { w: 320, h: 200 };

describe('layer weight estimate (H2)', () => {
  it('memory is w × h × 4 B per layer and tiles come from the 2048 px tile size', () => {
    const e = estimateStatic([{ id: 'a', w: 1024, h: 512, k: 1 }, { id: 'b', w: 4096, h: 2048, k: 4 }], F320, 4);
    expect(e.layers[0]!.bytes).toBe(1024 * 512 * 4);
    expect(e.bytes).toBe(1024 * 512 * 4 + 4096 * 2048 * 4);
    expect(e.layers.map((l) => l.tiles)).toEqual([1, 2]);
    expect(e.tiles).toBe(3);
    expect(e.maxSide).toBe(4096);
    expect(e.level).toBe('ok');
  });
  it('warns above 4096 px, errors above 8192 px, memory 256 / 512 MB', () => {
    expect(estimateStatic([{ id: 'a', w: 4097, h: 100, k: 1 }], F320, 1).layers[0]!.level).toBe('warn');
    expect(estimateStatic([{ id: 'a', w: 100, h: 8193, k: 1 }], F320, 1).layers[0]!.level).toBe('bad');
    const big = Math.ceil(Math.sqrt(((PERF.memWarnMB + 1) * 1024 * 1024) / 4));
    expect(estimateStatic([{ id: 'a', w: big, h: big, k: 1 }], F320, 1).notes.some((n) => /pamięć/.test(n.text))).toBe(true);
    const huge = Math.ceil(Math.sqrt(((PERF.memBadMB + 1) * 1024 * 1024) / 4));
    expect(estimateStatic([{ id: 'a', w: huge, h: huge, k: 1 }], F320, 1).level).toBe('bad');
  });
  it('painted pixels: a picture that covers the screen paints the whole screen, a small one only itself', () => {
    const e = estimateStatic([{ id: 'full', w: 4096, h: 2048, k: 4 }, { id: 'small', w: 100, h: 50, k: 1 }], F320, 6);
    expect(e.layers[0]!.pixelsPerFrame).toBe(1920 * 1200);
    expect(e.layers[1]!.pixelsPerFrame).toBe(600 * 300);
    expect(e.overdraw).toBeGreaterThan(1);
  });
  it('a wide FOV: the screen height comes from the FOV, not from 16:10', () => {
    const e = estimateStatic([{ id: 'full', w: 4096, h: 2048, k: 4 }], { w: 384, h: 216 }, 5);
    expect(e.layers[0]!.pixelsPerFrame).toBe(1920 * 1080);
  });
});

describe('benchmark statistics (H2)', () => {
  it('percentiles and verdicts', () => {
    const times = Array.from({ length: 100 }, (_, i) => i + 1);
    expect(percentile(times, 95)).toBe(95);
    expect(percentile(times, 99)).toBe(99);
    const st = frameStats(times);
    expect(st.mean).toBe(50.5);
    expect(st.worst).toBe(100);
    expect(judge(frameStats([5, 5, 5, 5]), PERF.budget60)).toBe('ok');
    expect(judge(frameStats([5, 5, 5, 40]), PERF.budget60)).toBe('warn');
    expect(judge(frameStats([20, 20, 20]), PERF.budget60)).toBe('bad');
    expect(judge(frameStats([8, 8, 8]), PERF.budget144)).toBe('bad');
  });
  it('record for the hill file', () => {
    const r = makePerfRecord('2026-11-21', 812.4, frameStats([3, 4, 5]), { fov: 320, n: 6, layers: 2, memMB: 11.6 });
    expect(r).toMatchObject({ loadMs: 812, frames: 3, meanMs: 4, worstMs: 5, memMB: 12, v60: 'ok', v144: 'ok' });
  });
});

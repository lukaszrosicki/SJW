import { describe, expect, it } from 'vitest';
import { DEV_DEFAULTS, parseDevState, serializeDevState, type DevState } from './devState';

describe('dev panel state <-> URL (O1.1)', () => {
  it('an empty query is the defaults, and the defaults give an empty query', () => {
    expect(parseDevState('')).toEqual(DEV_DEFAULTS);
    expect(serializeDevState(DEV_DEFAULTS, '')).toBe('');
  });
  it('round-trips a full state and keeps unrelated keys (physics, draft)', () => {
    const s: DevState = { ...DEV_DEFAULTS, panel: true, hill: 'gen-k120', gate: 12, seed: 4242, wind: -3.5, gusts: false, snow: 2 };
    const url = serializeDevState(s, '?physics=classic&draft=1');
    expect(url).toContain('physics=classic');
    expect(url).toContain('draft=1');
    expect(parseDevState(url)).toEqual(s);
    expect(serializeDevState(s, url)).toBe(url); // idempotent
  });
  it('round-trips the pack settings (H1 / H2 layers)', () => {
    const s: DevState = { ...DEV_DEFAULTS, pack: { layers: { teren: { offsetX: 100, offsetY: 20 }, tlo: { file: 'BACK2.png', parallaxX: 0.3, brightness: 80, mirror: true } }, fov: 240, aspect: 'fixed', n: 8, win: 1280, px: -3, py: 5, lines: true, zone: false, perf: true, smooth: false } };
    const url = serializeDevState(s, '');
    expect(parseDevState(url)).toEqual(s);
    expect(serializeDevState(parseDevState(url), url)).toBe(url);
    expect(parseDevState('?fov=250&pn=99').pack).toMatchObject({ fov: null, n: 16 });
    expect(parseDevState('?ar=fixed').pack.aspect).toBe('fixed');
    expect(parseDevState('?ar=wide').pack.aspect).toBeNull();
    expect(parseDevState('?pl={"teren":{"file":"../x.png","k":99,"evil":1}}').pack.layers).toEqual({ teren: { k: 16 } });
  });
  it('clamps and drops what is not valid', () => {
    expect(parseDevState('?wind=9&gate=99&snow=7&hill=../x')).toMatchObject({ wind: 5, gate: 30, snow: 3, hill: null });
  });
  it('the wind is in the FIS sign: +2.5 in the URL is a headwind of 2.5 m/s', () => {
    expect(parseDevState('?wind=2.5').wind).toBe(2.5);
    expect(parseDevState('?wind=-5').wind).toBe(-5);
    expect(parseDevState('?wind=random').wind).toBeNull();
  });
});

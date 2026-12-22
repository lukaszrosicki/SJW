import { describe, expect, it } from 'vitest';
import { dirtyRects, type CellRect } from './dirty';
import { motionParts, normalizeMotion } from './motion';
import { analyzeSvgAnimation, clockValue, commonLoop, shiftSvg } from './svgTime';
import { frameAt, layerTiming, samplePlan } from './timeline';

const wrap = (body: string): string => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 10">${body}</svg>`;

describe('animated SVG: what is in the file', () => {
  it('reads SMIL clock values', () => {
    expect(['2s', '500ms', '1.5', '1min', '0:02', '-3s'].map(clockValue)).toEqual([2, 0.5, 1.5, 60, 2, -3]);
    expect(['click', 'a.end+1s', 'indefinite', ''].map(clockValue)).toEqual([null, null, null, null]);
  });

  it('a still file has no animation', () => {
    expect(analyzeSvgAnimation(wrap('<rect width="1" height="1" style="fill:#fff"/>'))).toEqual({ kind: 'none', duration: 0, problems: [] });
  });

  it('the loop is the common one of all periods; alternate doubles', () => {
    const smil = wrap('<rect><animate attributeName="x" dur="2s"/><animateTransform dur="3s"/></rect>');
    expect(analyzeSvgAnimation(smil)).toEqual({ kind: 'smil', duration: 6, problems: [] });
    const css = wrap('<style>@keyframes m{to{opacity:0}} .a{animation:m 1.5s ease-in-out infinite alternate}</style>');
    expect(analyzeSvgAnimation(css)).toMatchObject({ kind: 'css', duration: 3 });
    expect(commonLoop([7, 11]).cut).toBe(true);
  });

  it('says what will not play', () => {
    const a = analyzeSvgAnimation(wrap('<rect><animate attributeName="x" dur="2s" begin="other.end"/></rect>'));
    expect(a.problems.join()).toContain('zdarzenia');
  });
});

describe('animated SVG: a moment as a still copy', () => {
  it('moves every SMIL begin back by t and keeps its own offset', () => {
    const out = shiftSvg(wrap('<rect><animate attributeName="x" dur="2s"/><set attributeName="y" begin="1s;3s" to="1"/></rect>'), 0.5);
    expect(out).toContain('<animate attributeName="x" dur="2s" begin="-0.5s"/>');
    expect(out).toContain('begin="0.5s;2.5s"');
  });

  it('leaves an event start alone', () => {
    expect(shiftSvg(wrap('<animate dur="1s" begin="x.click"/>'), 1)).toContain('begin="x.click"');
  });

  it('shifts the CSS delay of the shorthand (added when missing) and of the longhand, and pauses', () => {
    const css = '@keyframes m{to{opacity:0}} .a{animation:m 2s linear infinite} .b{animation: 2s cubic-bezier(0.1, 0.2, 0.3, 1) 300ms m, m 1s steps(2, end)} .c{animation-delay: .5s, 1s}';
    const out = shiftSvg(wrap(`<style>${css}</style><rect style="animation-delay:0.25s"/>`), 0.5);
    expect(out).toContain('animation:m 2s -0.5s linear infinite}');
    expect(out).toContain('animation: 2s cubic-bezier(0.1, 0.2, 0.3, 1) -0.2s m, m 1s -0.5s steps(2, end)}');
    expect(out).toContain('animation-delay: 0s, 0.5s}');
    expect(out).toContain('style="animation-delay:-0.25s"');
    expect(out).toContain('*{animation-delay:-0.5s}*,*::before,*::after{animation-play-state:paused !important}');
    // the added rule comes first, so every rule of the file wins over its delay
    expect(out.indexOf('*{animation-delay')).toBeLessThan(out.indexOf('@keyframes'));
  });

  it('a file without CSS animation gets no style', () => {
    expect(shiftSvg(wrap('<rect/>'), 1)).toBe(wrap('<rect/>'));
  });
});

describe('frames', () => {
  it('samples one loop and shows the frames in turn', () => {
    const plan = samplePlan(2, 12);
    expect([plan.count, plan.fps, plan.times[1]]).toEqual([24, 12, 2 / 24]);
    expect([0, 0.1, 1.999, 2, 2.1].map((t) => frameAt(plan, t))).toEqual([0, 1, 23, 0, 1]);
    expect(samplePlan(60, 30).count).toBe(96);
  });

  it('a layer with two clips loops over both', () => {
    expect(layerTiming([{ fps: 12, count: 24 }, { fps: 6, count: 18 }])).toEqual({ fps: 12, count: 72 });
    expect(layerTiming([{ fps: 12, count: 1 }])).toEqual({ fps: 1, count: 1 });
  });
});

describe('the changing parts of a layer', () => {
  const grid = (rows: string[]): [number[], number, number] => [[...rows.join('')].map((c) => (c === '#' ? 1 : 0)), rows[0]!.length, rows.length];
  const covered = (rects: CellRect[], x: number, y: number): number => rects.filter((r) => x >= r.x && x < r.x + r.w && y >= r.y && y < r.y + r.h).length;

  it('covers every changed cell once, with separate rectangles for separate places', () => {
    const [mask, cols, rows] = grid(['##......', '##......', '........', '......##', '.....###']);
    const rects = dirtyRects(mask, cols, rows);
    expect(rects.length).toBe(2);
    for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
      if (mask[y * cols + x]) expect(covered(rects, x, y)).toBe(1);
      else expect(covered(rects, x, y)).toBeLessThanOrEqual(1);
    }
  });

  it('never overlaps and stays within the limit when the changes are scattered', () => {
    const cols = 60;
    const mask = Array.from({ length: cols * 40 }, (_, i) => ((i * 7919) % 23 === 0 ? 1 : 0));
    const rects = dirtyRects(mask, cols, 40);
    expect(rects.length).toBeLessThanOrEqual(24);
    for (let y = 0; y < 40; y++) for (let x = 0; x < cols; x++) {
      expect(covered(rects, x, y)).toBeLessThanOrEqual(1);
      if (mask[y * cols + x]) expect(covered(rects, x, y)).toBe(1);
    }
  });

  it('nothing changes: no rectangles', () => {
    expect(dirtyRects(new Uint8Array(12), 4, 3)).toEqual([]);
  });
});

describe('motion of a layer', () => {
  it('drift wraps round the width with a second copy', () => {
    expect(motionParts({ kind: 'drift', speed: 10 }, 0, 100)).toEqual([{ dx: 0, dy: 0, alpha: 1 }]);
    expect(motionParts({ kind: 'drift', speed: 10 }, 3, 100).map((p) => p.dx)).toEqual([30, -70]);
    expect(motionParts({ kind: 'drift', speed: -10 }, 3, 100).map((p) => p.dx)).toEqual([70, -30]);
  });

  it('a wave cuts the whole width into strips that only go up', () => {
    const parts = motionParts({ kind: 'wave', amp: 2, length: 30, period: 1 }, 0.3, 100);
    expect(parts[0]!.strip![0]).toBe(0);
    expect(parts.at(-1)!.strip![1]).toBe(100);
    parts.forEach((p, i) => i && expect(p.strip![0]).toBe(parts[i - 1]!.strip![1]));
    expect(parts.every((p) => p.dy <= 0 && p.dy >= -2)).toBe(true);
    expect(parts.some((p) => p.dy < -1)).toBe(true);
  });

  it('pulse and blink', () => {
    expect(motionParts({ kind: 'pulse', min: 0.5, period: 4 }, 2, 10)[0]!.alpha).toBeCloseTo(0.5);
    expect(motionParts({ kind: 'blink', on: 0.5, period: 1 }, 0.75, 10)).toEqual([]);
    expect(motionParts({ kind: 'blink', on: 0.5, period: 1 }, 0.25, 10)).toHaveLength(1);
  });

  it('stored values are clamped, unknown kinds dropped', () => {
    expect(normalizeMotion({ kind: 'drift', speed: 9999 })).toEqual({ kind: 'drift', speed: 200 });
    expect(normalizeMotion({ kind: 'spin' })).toBeUndefined();
  });
});

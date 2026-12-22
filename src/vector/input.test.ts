import { describe, expect, it } from 'vitest';
import { readSvgLines, splitProfile } from './input';

describe('vector scene input', () => {
  it('reads guide lines with the transforms of their groups', () => {
    const svg = '<svg viewBox="0 0 100 100"><g transform="translate(0,-7)"><path id="snow" d="M0 10 L10 20"/></g><path id="bands" d="M0 1 L5 1 L5 3 Z"/></svg>';
    const l = readSvgLines(svg, ['snow', 'bands']);
    expect(l.snow!.pts[0]).toEqual([0, 3]);
    expect(l.snow!.closed).toBe(false);
    expect(l.bands!.closed).toBe(true);
  });

  it('splits the profile at the edge so the drop belongs to neither side', () => {
    const { inrun, landing } = splitProfile([[0, 0], [10, 5], [10, 8], [20, 9]], 10);
    expect(inrun).toEqual([[0, 0], [10, 5]]);
    expect(landing).toEqual([[10, 8], [20, 9]]);
  });
});

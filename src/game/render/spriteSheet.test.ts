import { describe, expect, it } from 'vitest';
import { layoutSheets, sheetSvg } from './spriteSheet';

const item = (w: number, h: number, colour = 'red') => ({ w, h, svg: `<svg xmlns="http://www.w3.org/2000/svg" width="9" height="9" viewBox="0 0 9 9"><style>.a{fill:${colour}}</style><path class="a" d="M0 0h9v9z"/></svg>` });

describe('sprite sheet', () => {
  it('places every sprite once, without overlaps and inside the sheet', () => {
    const items = Array.from({ length: 90 }, (_, i) => item(20 + (i * 7) % 60, 10 + (i * 13) % 50));
    const sheets = layoutSheets(items, 200);
    expect(sheets.flatMap((s) => s.items)).toHaveLength(90);
    expect(new Set(sheets.flatMap((s) => s.items)).size).toBe(90);
    for (const s of sheets) {
      expect(Math.max(s.w, s.h)).toBeLessThanOrEqual(200);
      s.cells.forEach((a, i) => s.cells.forEach((b, j) => {
        if (j <= i) return;
        const [p, q] = [s.items[i]!, s.items[j]!];
        expect(a.x + p.w <= b.x || b.x + q.w <= a.x || a.y + p.h <= b.y || b.y + q.h <= a.y).toBe(true);
      }));
    }
  });
  it('writes one style and one nested picture per sprite', () => {
    const [sheet] = layoutSheets([item(30, 20), item(30, 10)]);
    const svg = sheetSvg(sheet!);
    expect(svg.match(/<style>/g)).toHaveLength(1);
    expect(svg).toContain('<svg class="v0" x="32" y="0"');
    expect(svg).toContain('width="30" height="10"');
  });
  it('keeps the gradients of the sprites apart', () => {
    const grad = (x: number) => ({ w: 9, h: 9, svg: `<svg viewBox="0 0 9 9"><defs><linearGradient id="g-a" x1="${x}"/></defs><style>.a{fill:url(#g-a)}.x{fill:red}</style><path id="outline" class="a"/></svg>` });
    const svg = sheetSvg(layoutSheets([grad(1), grad(2)])[0]!);
    expect(svg).toContain('.v0 .a{fill:url(#v0-g-a)}');
    expect(svg).toContain('.v1 .a{fill:url(#v1-g-a)}');
    expect(svg).toContain('id="v0-g-a" x1="1"');
    expect(svg).toContain('id="v1-g-a" x1="2"');
  });
});

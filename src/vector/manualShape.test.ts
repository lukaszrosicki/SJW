import { describe, expect, it } from 'vitest';
import { manualShape, mirroredRow } from './manualShape';

describe('mirroredRow (a far manual picture drawn smaller)', () => {
  it('copies to both sides until the width is covered, every other one mirrored', () => {
    const art = manualShape('m.svg', 300, 200, { x: 150, y: 40, sx: 1, sy: 1 });
    const row = mirroredRow(art, 700);
    expect(row[0]!.box[0]).toBeLessThanOrEqual(0);
    expect(row[row.length - 1]!.box[2]).toBeGreaterThanOrEqual(700);
    const i = row.indexOf(art);
    expect(i).toBe(1);
    expect(row[0]!.mirror).toBe(true);
    expect(row[2]!.mirror).toBe(true);
    expect(row[3]?.mirror).toBeUndefined();
    expect(row.every((s) => s.box[1] === 40 && s.box[3] === 240)).toBe(true);
  });
  it('a picture that already covers stays alone', () => {
    const art = manualShape('m.svg', 500, 200);
    expect(mirroredRow(art, 500)).toEqual([art]);
  });
});

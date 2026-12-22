import { describe, expect, it } from 'vitest';
import { backupSummary, makeBackup, parseBackup, restoreBackup, type Backup, type BackupStore } from './backup';

const memory = (init: Record<string, string> = {}, limit = Infinity): BackupStore & { all(): Record<string, string> } => {
  const m = new Map(Object.entries(init));
  return {
    get length() { return m.size; },
    key: (i) => [...m.keys()][i] ?? null,
    getItem: (k) => m.get(k) ?? null,
    setItem: (k, v) => { if (v.length > limit) throw new Error('full'); m.set(k, v); },
    removeItem: (k) => void m.delete(k),
    all: () => Object.fromEntries(m),
  };
};

describe('backup of the saves', () => {
  const saves = { 'sj2027.career.1': '{"version":2}', 'sj2027.season': 's', 'sj2027.hr.modern.pack-zakopane': '1400', 'sj2027.profiles': 'p' };

  it('takes the saves, not the drafts nor the data of other pages, and brings them back', () => {
    const b = makeBackup(memory({ ...saves, 'sj2027.draft': 'd', 'sj2027.lightDraft': 'd', other: 'x' }), '2026-12-22');
    expect(b.data).toEqual(saves);
    const read = parseBackup(JSON.stringify(b)) as Backup;
    expect(read.data).toEqual(saves);
    expect(backupSummary(read)).toBe('kariery: 1, Puchar Świata, rekordy skoczni: 1, skoczkowie');
    const target = memory({ 'sj2027.career.3': 'old', other: 'x' });
    expect(restoreBackup(target, read)).toBe(true);
    expect(target.all()).toEqual({ ...saves, other: 'x' });
  });
  it('keeps the present saves when the storage is full', () => {
    const target = memory({ 'sj2027.career.1': 'mine' }, 5);
    expect(restoreBackup(target, parseBackup(JSON.stringify(makeBackup(memory(saves), ''))) as Backup)).toBe(false);
    expect(target.all()).toEqual({ 'sj2027.career.1': 'mine' });
  });
  it('refuses files that are not a copy', () => {
    for (const t of ['nope', 'null', '{}', '{"format":"ski-jump-world-backup","version":9,"data":{"sj2027.season":"s"}}', '{"format":"ski-jump-world-backup","version":1,"data":{"x":"s"}}'])
      expect(parseBackup(t)).toHaveProperty('error');
  });
});

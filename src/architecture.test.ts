// The module boundaries (docs/02): which folder of src/ may import which. A new import that crosses them fails here.
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join, posix } from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, it } from 'vitest';

const ROOT = dirname(fileURLToPath(import.meta.url));

/** what each layer may import; `types` = with `import type` only */
const MAY: Record<string, { code: string[]; types?: string[] }> = {
  sim: { code: [] },
  formats: { code: ['sim'] },
  vector: { code: ['sim', 'formats'], types: ['audio', 'game'] },
  audio: { code: ['sim', 'vector'], types: ['game'] },
  game: { code: ['sim', 'formats', 'vector', 'audio'] },
  ui: { code: ['sim', 'formats', 'vector', 'audio', 'game'] },
  app: { code: ['sim', 'formats', 'vector', 'audio', 'game', 'ui'] },
};

const files = (readdirSync(ROOT, { recursive: true }) as string[]).map((f) => f.replaceAll('\\', '/')).filter((f) => /\.ts$/.test(f) && !/(\.(test|d)|fixtures|testHills)\.ts$/.test(f));

it('no folder imports what lies above it', () => {
  const bad: string[] = [];
  for (const f of files) {
    const layer = f.split('/')[0] as string;
    const rule = MAY[layer];
    if (!rule) continue; // the editors, main.ts and the small root modules may use everything
    for (const m of readFileSync(join(ROOT, f), 'utf8').matchAll(/^(import|export)(\s+type)?[^;]*?from\s+'(\.[^']+)'/gm)) {
      const to = posix.normalize(posix.join(posix.dirname(f), m[3] as string));
      if (to.startsWith('..') || !to.includes('/')) continue; // tools/ or a root module
      const other = to.split('/')[0] as string;
      if (other === layer || rule.code.includes(other) || (m[2] && rule.types?.includes(other))) continue;
      bad.push(`${f} → ${to}`);
    }
  }
  expect(bad).toEqual([]);
});

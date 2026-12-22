// Jumper HD: writes the vector frames of the jumper and the skis as SVG files, one Inkscape layer per body part, to look at them.
// The game draws them from the code (src/game/render/jumper/sets.ts); these files are not used by it.
// Run: node tools/jumper-art.mjs   (overwrites shots/jumper/)
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'vite';

const dir = 'shots/jumper/';
const server = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'error' });
try {
  const { loadAnimSki } = await server.ssrLoadModule('/src/formats/animSki.ts');
  const { buildFrames } = await server.ssrLoadModule('/src/game/render/jumper/sets.ts');
  const frames = buildFrames(loadAnimSki(new Uint8Array(readFileSync('src/testdata/ANIM.SKI'))));
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  for (const f of frames) writeFileSync(`${dir}${String(f.n).padStart(3, '0')}.svg`, f.svg);
  console.log(`${frames.length} frames -> ${dir}`);
} finally {
  await server.close();
}

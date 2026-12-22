// Kopiuje zbudowaną grę (../dist) do public/play, żeby była pod /play/.
// Z --build najpierw buduje grę (npm run build w katalogu głównym).
import { cpSync, rmSync, existsSync } from 'node:fs';
import { execSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
if (process.argv.includes('--build')) execSync('npm run build', { cwd: root, stdio: 'inherit' });
const dist = join(root, 'dist');
if (!existsSync(join(dist, 'index.html'))) throw new Error('Brak dist/index.html — zbuduj grę (npm run build).');
const out = join(dirname(fileURLToPath(import.meta.url)), '..', 'public', 'play');
rmSync(out, { recursive: true, force: true });
cpSync(dist, out, { recursive: true });
console.log('Gra skopiowana do', out);

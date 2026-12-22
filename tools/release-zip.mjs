// Ski Jump World: the release package to download (step 4b). npm run zip -> release/SkiJumpWorld.zip:
//   SkiJumpWorld/Graj.bat, SkiJumpWorld/serwer.ps1 (a local web server in PowerShell, nothing to install), SkiJumpWorld/CZYTAJ.txt (from tools/zip/), SkiJumpWorld/gra/ (npm run build).
// The zip is made by the tar of Windows 10+ (bsdtar, -a picks zip by the extension): no new npm dependency. It is called by its
// full path: a plain `tar` can be the GNU tar of Git, which writes a TAR archive under the name .zip (Windows cannot open it).
import { execFileSync, execSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import { join } from 'node:path';

const out = 'release';
const dir = join(out, 'SkiJumpWorld');
execSync('npm run build', { stdio: 'inherit' });
rmSync(dir, { recursive: true, force: true });
mkdirSync(dir, { recursive: true });
cpSync('dist', join(dir, 'gra'), { recursive: true });
for (const f of ['Graj.bat', 'serwer.ps1', 'CZYTAJ.txt']) cpSync(join('tools', 'zip', f), join(dir, f));
const zip = join(out, 'SkiJumpWorld.zip');
if (existsSync(zip)) rmSync(zip);
if (process.platform === 'win32') execFileSync(join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'tar.exe'), ['-a', '-c', '-f', 'SkiJumpWorld.zip', 'SkiJumpWorld'], { cwd: out, stdio: 'inherit' });
else execFileSync('zip', ['-qr', 'SkiJumpWorld.zip', 'SkiJumpWorld'], { cwd: out, stdio: 'inherit' });
if (readFileSync(zip).subarray(0, 4).toString('latin1') !== 'PK\x03\x04') throw new Error(`${zip} is not a ZIP archive`);
console.log(`${zip}: ${(statSync(zip).size / 1048576).toFixed(1)} MB`);

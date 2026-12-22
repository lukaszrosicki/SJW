// Step 3 (docs/21_GENERATOR_SKOCZNI.md): builds the hills of a list in one command.
//   node tools/build-hills.mjs                         every hill of content/hills/world-cup.json: profile, pack file (and the scene, see below)
//   node tools/build-hills.mjs --only zakopane,oslo    only these
//   node tools/build-hills.mjs --no-scene              profiles and pack files only (the scene of a hill is kept if it has one)
//   node tools/build-hills.mjs --scene-only            the scenes only (hills already built)
//   node tools/build-hills.mjs --list content/hills/x.json
// For each hill: the profile from the spec (src/sim/hillgen/hillGen.ts, deterministic from the seed) → profiles/<id>.svg with the
// guide lines, public/hills/pack/<id>.json and its entry in index.json; a Modern check by simulation (the jumpers "ideal", "good",
// "average", "weak" from the default gate, the game's own physics). A hill with `build` is drawn from code (docs/25) and gets no
// scene files; only a spec without it gets layers from its style, built by the hill editor in a headless Chrome / Edge
// (tools/lib/scene-build.mjs). Stops with exit code 1 when a profile breaks a FIS check.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'vite';
import { buildScenes } from './lib/scene-build.mjs';

const args = process.argv.slice(2);
const opt = (name) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
};
const listFile = opt('--list') ?? 'content/hills/world-cup.json';
const only = opt('--only')?.split(',').map((s) => s.trim()).filter(Boolean);
const noScene = args.includes('--no-scene');
const sceneOnly = args.includes('--scene-only');
const force = args.includes('--force');

const list = JSON.parse(readFileSync(listFile, 'utf8'));
const specs = list.hills.filter((h) => !only || only.includes(h.id));
if (only) for (const id of only) if (!specs.some((h) => h.id === id)) throw new Error(`brak skoczni ${id} w ${listFile}`);

const port = Number(opt('--port') ?? 5195);
const server = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'error' });
const load = (p) => server.ssrLoadModule(p);

const { newHillVector } = await load('/src/vector/recipe.ts');
/** the variants chosen for a hill in the editor stay when it is built again in the same style */
const keepVariants = (v, old) => (old?.vector?.style === v.style && old.vector.styleVariants ? { ...v, styleVariants: old.vector.styleVariants } : v);
/** the recipe a scene is built on: no layers of the generators yet, the style and its sprite look (as the editor's style bar) */
function freshVector(spec) {
  // a scenery hill (docs/25): the recipe is the style and the build of the spec, nothing to bake
  if (spec.build) return { version: 1, seed: spec.seed, scenery: spec.style, build: spec.build };
  const style = JSON.parse(readFileSync(`public/styles/${spec.style}.json`, 'utf8'));
  const v = newHillVector(spec.seed);
  v.style = spec.style;
  v.poly = { style: 'alpine', palette: spec.style, light: style.generators?.mountains?.scene?.light ?? 135, seed: spec.seed, snow: style.seasons?.winter?.spriteSnow ?? 0.55 };
  if (spec.character?.noInrunSupports) v.inrunSupports = false;
  return v;
}
const packFile = (id) => `public/hills/pack/${id}.json`;

let failed = 0;
if (!sceneOnly) {
  const { generateProfile } = await load('/src/sim/hillgen/hillGen.ts');
  const { classicGeom } = await load('/src/sim/hillgen/classicProfile.ts');
  const { geomSvg } = await load('/src/sim/hillgen/profileGeom.ts');
  const { computeGuides, insertGuide, normalizeGuides } = await load('/src/vector/guides.ts');
  const { importPackProfile } = await load('/src/sim/index.ts');
  const { trackFromProfile } = await load('/src/sim/modern/track.ts');
  const { placeGates } = await load('/src/sim/modern/gates.ts');
  const { BOTS, jumpWithBot } = await load('/src/sim/modern/bots.ts');
  const { createModernJump, kmh } = await load('/src/sim/modern/jump.ts');

  const rows = [];
  const ids = [];
  for (const spec of specs) {
    const g = generateProfile(spec);
    const res = g.res;
    const mpu = res.r.mPerUnit;
    const out = geomSvg(classicGeom(res), { mPerUnit: mpu, generator: 'classic-profile' });
    const pk = Math.round(mpu * 4 * 1000) / 1000;
    const old = existsSync(packFile(spec.id)) ? JSON.parse(readFileSync(packFile(spec.id), 'utf8')) : null;
    // --no-scene keeps the scene a hill already has (same style); otherwise the scene is built again on a fresh recipe below
    // a scenery hill (docs/25) has no files to build: its recipe stays as it is
    const vector = spec.build ? freshVector(spec) : old?.vector?.scenery || (noScene && old?.vector?.style === spec.style) ? old.vector : keepVariants(freshVector(spec), old);

    const config = {
      schemaVersion: 2,
      id: spec.id,
      name: spec.name,
      author: 'SJ4 · generator skoczni (krok 3)',
      profile: `profiles/${spec.id}.svg`,
      base: { kr: res.r.k, hs: res.r.hs, p: Math.round(res.r.p), pk, plsave: 0.32, vxfinal: 131.3, gates: 30 },
      layers: [],
      view: { fov: 320, n: null },
      guides: normalizeGuides(old?.guides),
      recipe: { kind: 'classic-profile', version: 2, params: g.params, hill: { seed: spec.seed, style: spec.style, character: spec.character ?? {} } },
      vector,
      modernSpeedKmh: g.speedKmh,
      ...(old?.attendance ? { attendance: old.attendance } : spec.build ? { attendance: 'full' } : {}),
    };
    const imp = importPackProfile(out.svg, config.base, { id: `pack-${spec.id}`, name: spec.name, startX: out.startX });
    const lines = computeGuides(imp, res.r.k, pk, config.guides);
    let svg = out.svg;
    for (const [id, pts] of Object.entries(lines.lines)) svg = insertGuide(svg, id, pts, lines.fills[id]);

    // Modern check: the game's track (session.ts modernTrack without a hand-placed gate) and the reference jumpers
    const def = { ...imp.def, modernSpeedKmh: g.speedKmh };
    const track = placeGates(trackFromProfile(def.id, def.profile, def.kr, def.hs, 0), {}, { speedKmh: g.speedKmh });
    const jump = (bot, gate = track.defaultGate) => jumpWithBot(() => createModernJump(track, { gate }), BOTS[bot]);
    const d = Object.fromEntries(['ideal', 'good', 'average', 'weak'].map((b) => [b, jump(b).distance]));
    const top = jump('ideal', track.gateH.length).distance;
    const notes = [...g.notes];
    if (Math.abs(d.good - spec.k) > 3) notes.push({ level: 'warn', text: `good ${d.good} m daleko od K` });
    if (d.ideal > spec.hs + 1) notes.push({ level: 'warn', text: `ideal ${d.ideal} m za HS z belki domyślnej` });
    if (d.weak < spec.k * 0.55) notes.push({ level: 'warn', text: `weak tylko ${d.weak} m` });
    const bad = notes.filter((n) => n.level === 'bad');
    if (bad.length) failed++;
    rows.push({ id: spec.id, k: spec.k, hs: spec.hs, ...g.fis, gate: `${track.defaultGate}/${track.gateH.length}`, kmh: kmh(track.vTarget).toFixed(1), ...d, top, notes });

    if (!bad.length || force) {
      writeFileSync(`profiles/${spec.id}.svg`, svg);
      writeFileSync(`public/hills/pack/${spec.id}.json`, JSON.stringify(config, null, 2) + '\n');
      ids.push(spec.id);
    }
  }

  const indexFile = 'public/hills/pack/index.json';
  const index = JSON.parse(readFileSync(indexFile, 'utf8'));
  // the game opens the first hill of the index; hills already there keep their place, new ones are added by size
  const kOf = new Map(list.hills.map((h) => [h.id, h.k]));
  index.hills = [...index.hills, ...ids.filter((id) => !index.hills.includes(id)).sort((a, b) => kOf.get(a) - kOf.get(b))];
  writeFileSync(indexFile, JSON.stringify(index) + '\n');

  console.log('| skocznia | K / HS | HS/K | najazd ° | wys. najazdu m | stół m | stok w K ° | stok w HS ° | belka dom. | km/h | ideal / good / average / weak m | ideal z belki 30 m |');
  console.log('|---|---|---|---|---|---|---|---|---|---|---|---|');
  for (const r of rows) {
    console.log(`| ${r.id} | ${r.k} / ${r.hs} | ${r.hsPerK} | ${r.inrunDeg} | ${r.inrunHeight} | ${r.tableLen} | ${r.slopeAtK} | ${r.slopeAtHs} | ${r.gate} | ${r.kmh} | ${r.ideal} / ${r.good} / ${r.average} / ${r.weak} | ${r.top} |`);
  }
  for (const r of rows) for (const n of r.notes) console.log(`${n.level === 'bad' ? 'BŁĄD' : n.level === 'warn' ? 'uwaga' : 'info'} ${r.id}: ${n.text}`);
}

if (!noScene && !failed) {
  // the generators add their layers to the recipe they find: building on a fresh one gives the same scene every time
  if (sceneOnly) {
    for (const spec of specs) {
      const cfg = JSON.parse(readFileSync(packFile(spec.id), 'utf8'));
      cfg.vector = keepVariants(freshVector(spec), cfg);
      writeFileSync(packFile(spec.id), `${JSON.stringify(cfg, null, 2)}\n`);
    }
  }
  const layered = specs.map((h) => h.id).filter((id) => !JSON.parse(readFileSync(packFile(id), 'utf8')).vector?.scenery);
  if (layered.length && !(await buildScenes(layered, { port })).ok) failed++;
}
await server.close();
process.exit(failed && !force ? 1 : 0);

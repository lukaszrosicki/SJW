// SPDX-License-Identifier: GPL-3.0-or-later
// Hills and lakes generator V1 <-> the game, as the tab "Pagórki i jeziora" of the hill editor (src/editor/slopesTab.ts) and of the
// style editor: takes the hill that is open there, shows the hills behind its jump and gives back own layers of the hill (winter and
// summer files, parallax). An ES module on top of the classic script of generator-pagorkow-v1.html.
import { buildPackHill } from '../src/game/pack';
import { parsePackConfig } from '../src/vector/packLayers';
import { fovOf } from '../src/game/render/pack/viewOptions';
import { cameraAt, composeFrame } from '../src/vector/compose';
import { layerSize } from '../src/vector/frame';
import { readHill } from '../src/vector/hill2/adapter';
import { frameFrom } from '../src/vector/hillScene';
import { addCustomLayer, removeCustomLayer } from '../src/vector/layerModel';
import { lightingOf, recolourFile } from '../src/vector/light/load';
import { sceneFiles, styledScene } from '../src/vector/light/apply';
import { LIGHT_STYLES } from '../src/vector/light/styles';
import { normalizeVector, vectorSeed } from '../src/vector/recipe';
import { buildScene } from '../src/vector/scene';
import { drawShapes } from '../src/vector/render';
import { loadSvgPictures } from '../src/vector/svgLayers';
import { choosable, hillStyle, stylePalettes, stylePreset } from './style-game.js';

const BASE = import.meta.env.BASE_URL;
/** the name of a layer of this tool in a hill: by its place back to front (key near-1 … near-8 of a style's order) */
const labelOf = (i) => 'Góry: bliskie ' + (i + 1);
/** the layers of this tool, and the ones of the first versions (a plan of the mountains generator, the lake, the town) it takes over */
const MINE = /^Góry: bliskie \d+$/;
const OLD = new Set(['Góry: niski plan', 'Góry: jezioro', 'Góry: pagórki z boku', 'Góry: dolina', 'Góry: bliski las', 'Góry: woda 1', 'Góry: woda 2', 'Góry: woda 3', 'Góry: las']);
/** every layer of the mountains generators: behind the jump */
const BEHIND = /^Góry: /;
/** the built-in planes these hills stand in for */
const REPLACED = ['valley', 'fog-valley', 'forest'];
const FAR_LABELS = ['Góry: grzbiet', 'Góry: masywy', 'Góry: dalekie'];

let host = null; // the editor (SlopesHost)
/** the scenery style of the hill (docs/20_STYL.md); each style keeps its own project */
let style = null;
let game = null; // { id, pack, frame, fov }
let settings = { style: 'day', replace: true };

const el = (id) => document.getElementById(id);
const status = (text) => { el('gameStatus').textContent = text; };
const stored = (id = game.id) => 'sj2027.hills.' + id + (style ? '.' + style.id : '');
const readStored = (id) => JSON.parse(localStorage.getItem(stored(id)) ?? 'null');
const remember = () => { if (host?.memory) return; localStorage.setItem(stored(), JSON.stringify({ project: projectData(), settings })); };
const recipeCopy = (id = game.id) => normalizeVector(host.cfg.vector && JSON.parse(JSON.stringify(host.cfg.vector)), vectorSeed(id));

/** the palette ids of the winter and the summer file */
function palettes() {
  const winter = scene.palette;
  const summer = PolyMountains.tones[winter + '-summer'] ? winter + '-summer' : style ? stylePalettes(style.id).summer : 'summer';
  return { winter, summer };
}

function fileText(i, palette) {
  const p = parallaxOf(layers[i], i), size = layerSize(game.frame, p.px, p.py);
  return '<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + size.w + ' ' + size.h +
    '" width="' + size.w + '" height="' + size.h + '">' + layerMarkup(i, viewFrame, palette) + '</svg>';
}

/** the hill's recipe with the hills put in, and the texts of their files */
function build() {
  const r = recipeCopy();
  for (const l of [...(r.extra ?? [])]) if (MINE.test(l.label) || OLD.has(l.label)) removeCustomLayer(r, l.id);
  // The game computes the weathers itself, so only day colours are written: winter and summer.
  const pal = palettes();
  const texts = {};
  let after = 'clouds'; // behind everything else of the hill, back to front
  // the near hills lie in front of the far mountains
  for (const label of FAR_LABELS) { const far = r.extra?.find((l) => l.label === label); if (far) { after = far.id; break; } }
  for (const i of visibleIdx()) {
    const id = addCustomLayer(r, labelOf(i), after);
    after = id;
    const stem = game.id + '-' + keyOf(i);
    const p = parallaxOf(layers[i], i);
    r.files = { ...r.files, [id]: stem + '.svg' };
    r.variants = { ...r.variants, [id]: [{ season: 'summer', file: stem + '-summer.svg' }] };
    r.parallax = { ...r.parallax, [id]: { x: p.px, y: p.py } };
    texts[stem + '.svg'] = fileText(i, pal.winter);
    texts[stem + '-summer.svg'] = fileText(i, pal.summer);
  }
  r.layers = { ...r.layers };
  // only switches off: an old plane the user switched off stays off
  if (settings.replace) for (const layer of REPLACED) r.layers[layer] = false;
  return { recipe: normalizeVector(r, vectorSeed(game.id)), texts };
}

// ---- the jump in the jumper's frame ----
/** everything of the hill that stands in front of the hills, as one picture over the profile canvas */
async function drawArt() {
  const turn = game;
  const recipe = recipeCopy();
  const light = lightingOf(recipe, host.light, settings.style);
  const full = styledScene(buildScene(recipe, game.frame), recipe, light);
  const behind = new Set(['sky', 'clouds', ...REPLACED, ...(recipe.extra ?? []).filter((l) => BEHIND.test(l.label) || l.label.startsWith('Niebo')).map((l) => l.id)]);
  const front = full.layers.filter((l) => !behind.has(l.id)).sort((a, z) => a.z - z.z);
  const { pics } = await loadSvgPictures(sceneFiles({ ...full, layers: front }), BASE, (f) => host.textOf(f), (f, text) => recolourFile(recipe, light, f, text));
  const { w, h } = game.frame.input;
  const canvas = document.createElement('canvas');
  canvas.width = w * 2;
  canvas.height = h * 2;
  const g = canvas.getContext('2d');
  for (const l of front) drawShapes(g, l.shapes, 2, 0, 0, { w: canvas.width, h: canvas.height }, (f) => pics.get(f));
  for (const png of pics.values()) URL.revokeObjectURL(png.src);
  if (turn !== game) return;
  gameView.art = canvas.toDataURL();
  render();
}

/** the game camera with the jumper `at` (0..1) of the way from the start to the end of the profile */
function cameraAtPart(at) {
  const geo = readHill(game.frame, game.pack.imp.report);
  const px = geo.start + at * (geo.end - geo.start);
  return cameraAt(px, px <= geo.edge ? geo.inrun(px) : geo.landing(px), game.pack.imp.canvas, game.fov);
}

// ---- the game picture ----
let timer = 0;
let drawing = 0;
function schedule() {
  clearTimeout(timer);
  timer = setTimeout(() => drawGame().catch((e) => status('Błąd podglądu: ' + e.message)), 300);
}

async function drawGame() {
  if (!game) return;
  const turn = ++drawing;
  const { recipe, texts } = build();
  const light = lightingOf(recipe, host.light, settings.style);
  const picture = styledScene(buildScene(recipe, game.frame), recipe, light);
  const { pics, notes } = await loadSvgPictures(sceneFiles(picture), BASE, (f) => texts[f] ?? host.textOf(f), (f, text) => recolourFile(recipe, light, f, text));
  if (turn !== drawing) return;
  const geo = readHill(game.frame, game.pack.imp.report);
  const { fov, pack } = game;
  const k = geo.marks.K ? [geo.marks.K.x, geo.marks.K.y] : [geo.edge + 100, geo.landing(geo.edge + 100)];
  const points = [['Start', [geo.start + 12, geo.inrun(geo.start + 12)]], ['Próg', [geo.edge, geo.edgeTop[1]]], ['Punkt K', k], ['Wybieg', [geo.end - fov.w * 0.45, geo.landing(geo.end - fov.w * 0.45)]]];
  const canvas = el('gameCanvas');
  canvas.width = 2572;
  canvas.height = 400;
  const g = canvas.getContext('2d');
  points.forEach(([label, [x, y]], i) => {
    const shot = document.createElement('canvas');
    shot.width = 640;
    shot.height = 400;
    composeFrame(shot.getContext('2d'), picture, { n: 640 / fov.w, ...cameraAt(x, y, pack.imp.canvas, fov), pics: (f) => pics.get(f) });
    const px = i * 644;
    const py = 0;
    g.drawImage(shot, px, py);
    g.fillStyle = 'rgba(0,0,0,.55)';
    g.fillRect(px + 6, py + 374, 90, 20);
    g.fillStyle = '#fff';
    g.font = '14px system-ui';
    g.fillText(label, px + 12, py + 389);
    for (const png of pics.values()) URL.revokeObjectURL(png.src);
  });
  canvas.dataset.drawn = String(turn);
  if (notes.length) status('Uwaga: ' + notes.join('; '));
}

// ---- opening and saving ----
async function open(next) {
  host = next;
  style = await hillStyle(next);
  if (host !== next) return;
  const { id, svg } = host;
  const cfgPack = parsePackConfig(JSON.parse(JSON.stringify(host.cfg)));
  const { pack } = buildPackHill(cfgPack, svg);
  const fov = fovOf(cfgPack.view?.fov ?? 320);
  const frame = frameFrom(pack.imp, svg, cfgPack, fov);
  if (!frame) return status('Nie umiem odczytać profilu tej skoczni.');
  game = null;
  gameView = null;
  styleParallax = style?.parallax ?? {};
  if (style) {
    // the style is a preset of the page: its palette, and its own start layout of the hills when it has one
    const s = PolyStyle.settings(style, 'hills');
    PRESETS[stylePreset(style)] = {
      scene: { ...PRESETS.winter.scene, ...(s.scene ?? {}), palette: style.id },
      layers: (s.layers ?? PRESETS.winter.layers).filter((L) => BASES[L?.type]).map((L) => make(BASES[L.type], L)),
    };
    choosable('preset', stylePreset(style), 'Styl: ' + style.name);
    choosable('palette', style.id, PolyCore.palettes[style.id].label);
    choosable('palette', style.id + '-summer', PolyCore.palettes[style.id + '-summer'].label);
    preset = stylePreset(style);
  } else if (preset.startsWith('style:')) preset = 'winter';
  applyPreset(preset);
  let note = style ? ', styl ' + style.name + ': układ startowy.' : ': układ startowy.';
  const project = host.project !== undefined ? host.project : readStored(id);
  if (project) {
    try {
      loadProjectData(JSON.parse(JSON.stringify(project.project)));
      settings = { ...settings, ...project.settings };
      note = ': Twój ostatni układ pagórków.';
    } catch { /* a layout of an older version: the start layout stays */ }
  }
  game = { id, pack, frame, fov };
  viewFrame = { W: frame.input.w, H: frame.input.h, fovW: frame.fovW, fovH: frame.fovH, horizon: recipeCopy().horizon };
  gameView = { camera: cameraAtPart, art: '' };
  el('gameSave').disabled = false;
  if (host.memory) el('gameSave').textContent = 'Pokaż w podglądzie stylu';
  el('replace').checked = settings.replace;
  el('gameStyle').value = settings.style;
  el('gameView').hidden = false;
  built = '';
  shown = '';
  render();
  drawArt().catch((e) => status('Błąd rysunku skoczni: ' + e.message));
  status('Skocznia ' + id + note);
}

async function save() {
  const { recipe, texts } = build();
  el('gameSave').disabled = true;
  try {
    status(await host.save(recipe, texts));
  } finally {
    el('gameSave').disabled = false;
  }
}

// ---- panel ----
const box = document.createElement('section');
box.innerHTML = '<h2>Skocznia</h2>' +
  '<div class="row"><button id="gameSave" class="primary" disabled>Zapisz do skoczni</button></div>' +
  '<div class="hint" id="gameStatus">Skocznię z gry daje edytor skoczni, zakładka „6 · Pagórki i jeziora” (hill-editor.html).</div>' +
  '<label class="slider"><span>Podgląd: styl</span><output></output><select id="gameStyle">' + LIGHT_STYLES.map((s) => '<option value="' + s.id + '">' + s.label + '</option>').join('') + '</select></label>' +
  '<label class="check"><input type="checkbox" id="replace"> wyłącz wbudowane: dolinę, mgłę doliny i las</label>';
document.querySelector('aside').prepend(box);
// the browser may restore old form values on reload
el('gameStyle').value = settings.style;
el('replace').checked = settings.replace;

const shots = document.createElement('div');
shots.id = 'gameView';
shots.hidden = true;
shots.innerHTML = '<div class="hint">Tak to wygląda w grze:</div><canvas id="gameCanvas" style="width:100%;display:block"></canvas>';
document.querySelector('.stage').after(shots);

let shown = '';
const draw = render;
render = function () {
  draw();
  if (!game) return;
  remember();
  // moving the camera alone does not change the four pictures
  const now = JSON.stringify([projectData(), settings]);
  if (now === shown) return;
  shown = now;
  schedule();
};

box.addEventListener('input', (e) => {
  const t = e.target;
  if (t.id === 'gameStyle') settings.style = t.value;
  else if (t.id === 'replace') settings.replace = t.checked;
  else return;
  if (!game) return;
  shown = '';
  render();
  drawArt().catch((err) => status('Błąd rysunku skoczni: ' + err.message));
});
el('gameSave').onclick = () => save().catch((e) => status('Błąd zapisu: ' + e.message));

// The editor calls open() with the hill it has and refresh() when the tab is shown again (colours or layers may differ).
// SlopeGame is the name the editor's tab looks for (src/editor/slopesTab.ts).
window.SlopeGame = window.HillsGame = { open, build, project: () => JSON.parse(JSON.stringify({ project: projectData(), settings })), refresh: () => { if (!game) return; shown = ''; render(); drawArt(); } };

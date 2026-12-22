// SPDX-License-Identifier: GPL-3.0-or-later
// Sky generator V1 <-> the game, as the tab "Niebo" of the hill editor (src/editor/slopesTab.ts): takes the hill that is open
// there, shows the sky and clouds in four frames of the game and gives back own layers of the hill: the day file plus variants
// for summer, dusk, night and overcast (painted as they are, the weather rules do not recolour them). An ES module on top of
// the classic script of generator-nieba-v1.html.
import { buildPackHill } from '../src/game/pack';
import { parsePackConfig } from '../src/vector/packLayers';
import { fovOf } from '../src/game/render/pack/viewOptions';
import { cameraAt, composeFrame } from '../src/vector/compose';
import { readHill } from '../src/vector/hill2/adapter';
import { frameFrom } from '../src/vector/hillScene';
import { addCustomLayer, removeCustomLayer } from '../src/vector/layerModel';
import { lightingOf, recolourFile } from '../src/vector/light/load';
import { sceneFiles, styledScene } from '../src/vector/light/apply';
import { normalizeVector, vectorSeed } from '../src/vector/recipe';
import { buildScene } from '../src/vector/scene';
import { drawShapes } from '../src/vector/render';
import { loadSvgPictures } from '../src/vector/svgLayers';
import { choosable, hillStyle, stylePreset } from './style-game.js';

const BASE = import.meta.env.BASE_URL;
const LABELS = { sky: 'Niebo', cloud1: 'Niebo: chmury 1', cloud2: 'Niebo: chmury 2', cloud3: 'Niebo: chmury 3' };
// not <id>-sky.svg: that is the hand-drawn file of the built-in sky layer (manualFile)
const STEMS = { sky: 'poly-sky', cloud1: 'poly-cloud-1', cloud2: 'poly-cloud-2', cloud3: 'poly-cloud-3' };
/** the layers this tool owns in a hill are known by their names */
const OWN = new Set(Object.values(LABELS));
/** the built-in planes the new sky stands in for */
const REPLACED = ['sky', 'clouds'];
/** the weathers with a picture of their own; morning and fog the game computes from the day */
const DRAWN = ['dusk', 'night', 'overcast'];
/** the game style of each weather of the preview */
const STYLE_OF = { day: 'day', dusk: 'dusk', night: 'night', overcast: 'overcast', summer: 'summer-day' };

let host = null; // the editor (SlopesHost)
/** the scenery style of the hill (docs/20_STYL.md); each style keeps its own sky project */
let style = null;
let game = null; // { id, pack, frame, fov }
let settings = { replace: true };

const el = (id) => document.getElementById(id);
const status = (text) => { el('gameStatus').textContent = text; };
const stored = (id = game.id) => 'sj2027.sky.' + id + (style ? '.' + style.id : '');
const readStored = (id) => JSON.parse(localStorage.getItem(stored(id)) ?? 'null');
const remember = () => !host?.memory && localStorage.setItem(stored(), JSON.stringify({ project: projectData(), settings }));
const recipeCopy = (id = game.id) => normalizeVector(host.cfg.vector && JSON.parse(JSON.stringify(host.cfg.vector)), vectorSeed(id));

/** the hill's recipe with the sky put in, and the texts of its files */
function build() {
  const r = recipeCopy();
  for (const l of [...(r.extra ?? [])]) if (OWN.has(l.label)) removeCustomLayer(r, l.id);
  const texts = {};
  let after = 'sky'; // right in front of the built-in sky: behind the clouds, mountains and everything else
  for (const key of visibleKeys()) {
    const id = addCustomLayer(r, LABELS[key], after);
    after = id;
    const stem = game.id + '-' + STEMS[key];
    const file = (w) => stem + (w === 'day' ? '' : '-' + w) + '.svg';
    r.files = { ...r.files, [id]: file('day') };
    // a summer variant outranks a weather one (pickVariant), so summer gets the drawn weathers too, on the same files
    r.variants = {
      ...r.variants,
      [id]: [{ season: 'summer', file: file('summer') }, ...DRAWN.flatMap((w) => [{ weather: w, file: file(w), asDrawn: true }, { season: 'summer', weather: w, file: file(w), asDrawn: true }])],
    };
    const p = parallaxOf(key);
    r.parallax = { ...r.parallax, [id]: { x: p.px, y: p.py } };
    for (const w of ['day', 'summer', ...DRAWN]) texts[file(w)] = fileText(key, w, viewFrame);
  }
  r.layers = { ...r.layers };
  // only switches off: an old plane the user switched off stays off
  if (settings.replace) for (const layer of REPLACED) r.layers[layer] = false;
  return { recipe: normalizeVector(r, vectorSeed(game.id)), texts };
}

// ---- the jump in the jumper's frame ----
/** everything of the hill in front of the sky, as one picture over the drawing */
async function drawArt() {
  const turn = game;
  const recipe = recipeCopy();
  const light = lightingOf(recipe, host.light, STYLE_OF[weather]);
  const full = styledScene(buildScene(recipe, game.frame), recipe, light);
  const behind = new Set([...REPLACED, ...(recipe.extra ?? []).filter((l) => OWN.has(l.label)).map((l) => l.id)]);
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
  draw();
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
  const light = lightingOf(recipe, host.light, STYLE_OF[weather]);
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
    g.drawImage(shot, px, 0);
    g.fillStyle = 'rgba(0,0,0,.55)';
    g.fillRect(px + 6, 374, 90, 20);
    g.fillStyle = '#fff';
    g.font = '14px system-ui';
    g.fillText(label, px + 12, 389);
  });
  for (const png of pics.values()) URL.revokeObjectURL(png.src);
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
  if (style) {
    // the style is a preset of the page: its sky and clouds, drawn in its looks (lookOf)
    const s = PolyStyle.settings(style, 'sky');
    PRESETS[stylePreset(style)] = { scene: { ...PRESETS.winter.scene, ...s.scene }, clouds: { ...PRESETS.winter.clouds, ...s.clouds } };
    choosable('preset', stylePreset(style), 'Styl: ' + style.name);
    preset = stylePreset(style);
  } else if (preset.startsWith('style:')) preset = 'winter';
  applyPreset(preset);
  let note = style ? ', styl ' + style.name + ': układ startowy.' : ': układ startowy.';
  const project = host.project !== undefined ? host.project : readStored(id);
  if (project) {
    try {
      loadProjectData(project.project);
      settings = { ...settings, ...project.settings };
      note = ': Twoje ostatnie niebo.';
    } catch { /* a layout of an older version */ }
  }
  game = { id, pack, frame, fov };
  viewFrame = { W: frame.input.w, H: frame.input.h, fovW: frame.fovW, fovH: frame.fovH, horizon: recipeCopy().horizon };
  gameView = { camera: cameraAtPart, art: '' };
  el('gameSave').disabled = false;
  if (host.memory) el('gameSave').textContent = 'Pokaż w podglądzie stylu';
  el('replace').checked = settings.replace;
  el('gameView').hidden = false;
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
  '<div class="hint" id="gameStatus">Skocznię z gry daje edytor skoczni, zakładka „8 · Niebo” (hill-editor.html).</div>' +
  '<label class="check"><input type="checkbox" id="replace"> wyłącz wbudowane niebo i chmury</label>';
document.querySelector('aside').prepend(box);
el('replace').checked = settings.replace;

const shots = document.createElement('div');
shots.id = 'gameView';
shots.hidden = true;
shots.innerHTML = '<div class="hint">Tak to wygląda w grze (pogoda jak w podglądzie):</div><canvas id="gameCanvas" style="width:100%;display:block"></canvas>';
document.querySelector('.stage').after(shots);

let shown = '';
let artFor = 'day';
const draw = render;
render = function () {
  draw();
  if (!game) return;
  remember();
  // the jump behind the frame is coloured by the weather of the preview
  if (artFor !== weather) {
    artFor = weather;
    drawArt().catch((e) => status('Błąd rysunku skoczni: ' + e.message));
  }
  // moving the camera alone does not change the four pictures
  const now = JSON.stringify([projectData(), settings, weather]);
  if (now === shown) return;
  shown = now;
  schedule();
};

box.addEventListener('input', (e) => {
  if (e.target.id !== 'replace') return;
  settings.replace = e.target.checked;
  if (!game) return;
  shown = '';
  render();
  drawArt().catch((err) => status('Błąd rysunku skoczni: ' + err.message));
});
el('gameSave').onclick = () => save().catch((e) => status('Błąd zapisu: ' + e.message));

// The editor calls open() with the hill it has and refresh() when the tab is shown again (colours or layers may differ).
// SlopeGame is the name the editor's tab looks for (src/editor/slopesTab.ts).
window.SlopeGame = window.SkyGame = { open, build, project: () => JSON.parse(JSON.stringify({ project: projectData(), settings })), refresh: () => { if (!game) return; shown = ''; render(); drawArt(); } };

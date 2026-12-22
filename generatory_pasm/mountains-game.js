// SPDX-License-Identifier: GPL-3.0-or-later
// Mountains generator V1 <-> the game, as the tabs "Góry" and "Pagórki i jeziora" of the hill editor (src/editor/slopesTab.ts):
// ?part=far makes the far ranges, ?part=near the forest hills, valley and lakes; each saves only its own layers.
// takes the hill that is open there, shows the mountains behind its jump and gives back own layers of the hill (winter
// and summer files, parallax). An ES module on top of the classic script of generator-gor-v1.html.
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
const LABELS = { far: 'Góry: dalekie', massif: 'Góry: masywy', ridge: 'Góry: grzbiet', low: 'Góry: niski plan', water: 'Góry: jezioro', side: 'Góry: pagórki z boku', valley: 'Góry: dolina', near: 'Góry: bliski las' };
const STEMS = { far: 'mountain-1', massif: 'mountain-2', ridge: 'mountain-ridge', low: 'mountain-low', water: 'mountain-lake', side: 'mountain-side', valley: 'mountain-valley', near: 'mountain-near' };
// names of the layers of the first version of this tool: the near tab removes them, the files stay on disk
const LEGACY = ['Góry: woda 1', 'Góry: woda 2', 'Góry: woda 3', 'Góry: las'];
/** the layers this tool owns in a hill are known by their names */
const OWN = new Set([...Object.values(LABELS), ...LEGACY]);
/** the built-in planes the new mountains stand in for: those of the far part, those of the near part */
const REPLACED_ALL = { far: ['mtn-far', 'fog-far', 'ridges', 'fog-mid'], near: ['valley', 'fog-valley', 'forest'] };
const REPLACED = PART === 'far' ? REPLACED_ALL.far : PART === 'near' ? REPLACED_ALL.near : [...REPLACED_ALL.far, ...REPLACED_ALL.near];
/** the layers of this part (a lake of the old far slot is dropped: lakes lie in front of the massifs now) */
const MINE = new Set([...partKeys().map((k) => LABELS[k]), ...(PART === 'far' ? [] : LEGACY)]);
const FAR_LABELS = [LABELS.ridge, LABELS.massif, LABELS.far];

let host = null; // the editor (SlopesHost)
/** the scenery style of the hill (docs/20_STYL.md); each style keeps its own project of the mountains */
let style = null;
let game = null; // { id, pack, frame, fov }
let settings = { style: 'day', replace: true };

const el = (id) => document.getElementById(id);
const status = (text) => { el('gameStatus').textContent = text; };
const stored = (id = game.id) => 'sj2027.mountains.' + id + (style ? '.' + style.id : '');
const readStored = (id) => JSON.parse(localStorage.getItem(stored(id)) ?? 'null');
// the two tabs write the same project: each puts in only what it owns
const SETTINGS = PART === 'near' ? 'settingsNear' : 'settings';
const remember = () => { if (host?.memory) return; const old = readStored(); localStorage.setItem(stored(), JSON.stringify({ ...old, project: mergedProject(old?.project), [SETTINGS]: settings })); };
const recipeCopy = (id = game.id) => normalizeVector(host.cfg.vector && JSON.parse(JSON.stringify(host.cfg.vector)), vectorSeed(id));

function fileText(key, palette) {
  const size = layerSize(game.frame, parallaxOf(key).px, parallaxOf(key).py);
  return '<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + size.w + ' ' + size.h +
    '" width="' + size.w + '" height="' + size.h + '">' + planMarkup(key, viewFrame, palette) + '</svg>';
}

/** the hill's recipe with the mountains put in, and the texts of their files */
function build() {
  const r = recipeCopy();
  for (const l of [...(r.extra ?? [])]) if (MINE.has(l.label)) removeCustomLayer(r, l.id);
  // The game computes the weathers itself, so only day colours are written: winter and summer.
  const own = style ? stylePalettes(style.id) : null;
  const winter = own ? own.winter : scene.palette === 'fjord' ? 'fjord' : 'winter-day';
  const texts = {};
  let after = 'clouds'; // behind everything else of the hill, back to front
  // the near part lies in front of the far one
  if (PART === 'near') for (const label of FAR_LABELS) { const own = r.extra?.find((l) => l.label === label); if (own) { after = own.id; break; } }
  for (const key of visibleKeys().filter((k) => partKeys().includes(k))) {
    const id = addCustomLayer(r, LABELS[key], after);
    after = id;
    const stem = game.id + '-' + STEMS[key];
    r.files = { ...r.files, [id]: stem + '.svg' };
    r.variants = { ...r.variants, [id]: [{ season: 'summer', file: stem + '-summer.svg' }] };
    r.parallax = { ...r.parallax, [id]: { x: parallaxOf(key).px, y: parallaxOf(key).py } };
    texts[stem + '.svg'] = fileText(key, winter);
    texts[stem + '-summer.svg'] = fileText(key, own ? own.summer : 'summer');
  }
  r.layers = { ...r.layers };
  // only switches off: an old plane the user switched off stays off
  if (settings.replace) for (const layer of REPLACED) r.layers[layer] = false;
  return { recipe: normalizeVector(r, vectorSeed(game.id)), texts };
}

// ---- the jump in the jumper's frame ----
/** everything of the hill that stands in front of the mountains, as one picture over the profile canvas */
async function drawArt() {
  const turn = game;
  const recipe = recipeCopy();
  const light = lightingOf(recipe, host.light, settings.style);
  const full = styledScene(buildScene(recipe, game.frame), recipe, light);
  const behind = new Set(['sky', 'clouds', ...REPLACED, ...(recipe.extra ?? []).filter((l) => OWN.has(l.label) || l.label.startsWith('Niebo')).map((l) => l.id)]);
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
/** the other tab may have changed its part since this one was shown */
function adopt() {
  const project = readStored();
  if (!project) return;
  try { loadProjectData(project.project, true); } catch { /* a layout of an older version */ }
}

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
    // the style is a preset of the page: its mountains with the fog of its plans, in its palette
    const s = PolyStyle.settings(style, 'mountains');
    PRESETS[stylePreset(style)] = { scene: { ...PRESETS.winter.scene, ...s.scene, palette: style.id }, plans: { ...PRESETS.winter.plans, ...s.plans }, lakes: s.lakes ?? [] };
    choosable('preset', stylePreset(style), 'Styl: ' + style.name);
    choosable('palette', style.id, PolyCore.palettes[style.id].label);
    preset = stylePreset(style);
  } else if (preset.startsWith('style:')) preset = 'winter';
  applyPreset(preset, true);
  let note = style ? ', styl ' + style.name + ': układ startowy.' : ': układ startowy.';
  const project = host.project !== undefined ? host.project : readStored(id);
  if (project) {
    try {
      loadProjectData(JSON.parse(JSON.stringify(project.project)));
      settings = { ...settings, ...project[SETTINGS] };
      note = ': Twój ostatni układ gór.';
    } catch { /* a layout of an older version */ }
  }
  // a variant keeps its shapes, the style keeps its fog
  if (project && host.project !== undefined && style) for (const [k, fog] of Object.entries(style.fog.plans)) if (plans[k]) Object.assign(plans[k], fog);
  if (project && host.project !== undefined && style) for (const k of Object.keys(plans)) Object.assign(plans[k], PolyStyle.parallaxOf(style, k));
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
  '<div class="hint" id="gameStatus">Skocznię z gry daje edytor skoczni, zakładka „' + (PART === 'near' ? '6 · Pagórki i jeziora' : '5 · Góry') + '” (hill-editor.html).</div>' +
  '<label class="slider"><span>Podgląd: styl</span><output></output><select id="gameStyle">' + LIGHT_STYLES.map((s) => '<option value="' + s.id + '">' + s.label + '</option>').join('') + '</select></label>' +
  '<label class="check"><input type="checkbox" id="replace"> wyłącz wbudowane ' + (PART === 'far' ? 'góry i mgły' : PART === 'near' ? 'dolinę, mgłę doliny i las' : 'góry, mgły, dolinę i las') + '</label>';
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
window.SlopeGame = window.MountainGame = { open, build, project: () => JSON.parse(JSON.stringify({ project: mergedProject(), [SETTINGS]: settings })), refresh: () => { if (!game) return; adopt(); shown = ''; render(); drawArt(); } };

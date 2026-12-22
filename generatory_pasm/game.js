// SPDX-License-Identifier: GPL-3.0-or-later
// Slopes generator V6 <-> the game, as the tab "Zbocza" of the hill editor (src/editor/slopesTab.ts): takes the hill that
// is open there, shows the slopes inside the real game picture and gives back own layers of the hill (winter and summer
// files, parallax, order). An ES module on top of the classic script of generator-zboczy-v6.html.
import { buildPackHill } from '../src/game/pack';
import { parsePackConfig } from '../src/vector/packLayers';
import { fovOf } from '../src/game/render/pack/viewOptions';
import { cameraAt, composeFrame } from '../src/vector/compose';
import { cameraFloor, hillLines, layerSize } from '../src/vector/frame';
import { readHill } from '../src/vector/hill2/adapter';
import { frameFrom } from '../src/vector/hillScene';
import { addCustomLayer, layerIds, removeCustomLayer } from '../src/vector/layerModel';
import { lightingOf, recolourFile } from '../src/vector/light/load';
import { sceneFiles, styledScene } from '../src/vector/light/apply';
import { LIGHT_STYLES } from '../src/vector/light/styles';
import { normalizeVector, vectorSeed } from '../src/vector/recipe';
import { buildScene } from '../src/vector/scene';
import { drawShapes } from '../src/vector/render';
import { loadSvgPictures } from '../src/vector/svgLayers';
import { hillStyle, stylePalettes, stylePreset, choosable } from './style-game.js';

const BASE = import.meta.env.BASE_URL;
/** the layers this tool owns in a hill are known by their names */
const OWN = /^(Zbocze \d|Pagórek zboczy)$/;
// The summer palette (the greens of the game's summer ground) is PolyCore.palettes.summer (poly-core.js).

// parallax by slope count, back to front: the rear one is fitted to the jump, the nearer ones move a little faster
const PARALLAX = { 2: [1, 1.1], 3: [1, 1.05, 1.12], 4: [1, 1.03, 1.07, 1.12], 5: [1, 1.02, 1.05, 1.08, 1.12] };
const HILL_PARALLAX = 1.3;
const REFERENCE_CAMERA = 0.4;

let host = null; // the editor (SlopesHost)
/** the scenery style of the hill (docs/20_STYL.md): its palettes and settings; each style keeps its own project */
let style = null;
const projectKey = (id) => 'sj2027.slopes.' + id + (style ? '.' + style.id : '');
let game = null; // { id, svg, pack, frame, fov }
let settings = { style: 'day', noForest: false, parallax: {} };
// how the drawing is shown; not part of a hill's project
const view = { art: true, lines: false, frame: true, cam: 40 };

const el = (id) => document.getElementById(id);
const keyOf = (L) => (L.hill ? 'hill' : String(L.i));
const nameOf = (L) => (L.hill ? 'Pagórek zboczy' : 'Zbocze ' + (L.i + 1));
const used = () => layers.filter((L) => L.s.visible);
const parallaxOf = (L) => settings.parallax[keyOf(L)] ?? (L.hill ? HILL_PARALLAX : PARALLAX[cfg.count][L.i]);

// ---- geometry of one layer file ----
// The part of the profile canvas the file covers: its size is the size of the game layer, and at the reference camera it
// lines up with the profile. A layer faster than the hill is wider than the canvas: the picture is stretched sideways.
function crop(p) {
  const { x, y, w, h } = dims();
  const { fov, frame } = game;
  const size = p === 1 ? { w: Math.ceil(frame.input.w), h: Math.ceil(frame.input.h) } : layerSize(frame, p, p);
  const cx = REFERENCE_CAMERA * Math.max(0, w - fov.w);
  const cy = REFERENCE_CAMERA * Math.max(0, h - fov.h);
  return { x: p > 1 ? x : x + (1 - p) * cx, y: y + (1 - p) * cy, w: p > 1 ? w : size.w, h: size.h, size };
}

// The generator keeps a margin below the profile, which a layer file ends above. The nearer slopes are moved up into view
// as part of their own "offset", so the drawing, the editing and the game agree.
function raise(lifts) {
  const { y, h, b } = dims();
  for (const L of makeLayers()) {
    let lift = lifts?.[keyOf(L)];
    if (lift === undefined) {
      if (!L.hill && L.i === 0) continue;
      const c = crop(parallaxOf(L));
      const ys = ridgePoints(L).map((q) => q.y).sort((a, z) => a - z);
      lift = Math.max(0, Math.min(Math.floor(b - h), Math.round(ys[ys.length >> 1] * (1 - (c.y - y + c.h) / b))));
    }
    L.s.offset = +(L.s.offset - (lift / h) * 100).toFixed(2);
  }
}

function fileText(L) {
  const c = crop(parallaxOf(L));
  return '<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" viewBox="' + [c.x, c.y, c.w, c.h].map((v) => +v.toFixed(2)).join(' ') +
    '" width="' + c.size.w + '" height="' + c.size.h + '" preserveAspectRatio="none">\n' + layerMarkup(L) + '\n</svg>';
}

// The game computes the weathers itself, so only the day colours are written: winter as drawn, summer in greens.
function inPalette(palette, cover, make) {
  const own = [cfg.palette, hill.cover];
  cfg.palette = palette;
  if (cover) hill.cover = cover;
  layers = makeLayers();
  try {
    return make();
  } finally {
    [cfg.palette, hill.cover] = own;
    layers = makeLayers();
  }
}

/** the hill's recipe with the slopes put in, and the texts of their files */
function build() {
  const vector = host.cfg.vector;
  const r = normalizeVector(vector && JSON.parse(JSON.stringify(vector)), vectorSeed(game.id));
  for (const l of [...(r.extra ?? [])]) if (OWN.test(l.label)) removeCustomLayer(r, l.id);
  const own = style ? stylePalettes(style.id) : null;
  const winterPalette = own ? own.winter : cfg.palette === 'fjord' ? 'fjord' : 'winter-day';
  const winter = inPalette(winterPalette, null, () => used().map((L) => ({ L, text: fileText(L) })));
  const summer = inPalette(own ? own.summer : 'summer', 'grass', () => used().map((L) => fileText(L)));
  const texts = {};
  winter.forEach(({ L, text }, i) => {
    // the slopes stand behind the ground and the jump (back to front), the foreground hill in front of the run-out boards
    const ids = layerIds(r);
    const after = L.hill ? ids[ids.indexOf('front') - 1] : ids[ids.indexOf('ground') - 1];
    const id = addCustomLayer(r, nameOf(L), after);
    const stem = game.id + '-' + (L.hill ? 'slope-front' : 'slope-' + (L.i + 1));
    r.files = { ...r.files, [id]: stem + '.svg' };
    r.variants = { ...r.variants, [id]: [{ season: 'summer', file: stem + '-summer.svg' }] };
    const p = parallaxOf(L);
    if (p !== 1) r.parallax = { ...r.parallax, [id]: { x: p, y: p } };
    texts[stem + '.svg'] = text;
    texts[stem + '-summer.svg'] = summer[i];
  });
  r.layers = { ...r.layers };
  // the game's generated ground lies in front of the slopes and would cover them: the slopes take its place
  // only switches off: an old plane the user (or another tab) switched off stays off
  for (const [layer, off] of [['ground', used().length > 0], ['forest', settings.noForest]]) if (off) r.layers[layer] = false;
  return { recipe: normalizeVector(r, vectorSeed(game.id)), texts };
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
  const scene = styledScene(buildScene(recipe, game.frame), recipe, light);
  const { pics, notes } = await loadSvgPictures(sceneFiles(scene), BASE, (f) => texts[f] ?? host.textOf(f), (f, text) => recolourFile(recipe, light, f, text));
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
    composeFrame(shot.getContext('2d'), scene, { n: 640 / fov.w, ...cameraAt(x, y, pack.imp.canvas, fov), pics: (f) => pics.get(f) });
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
  if (notes.length) status('Uwaga: ' + notes.join('; '));
}

// ---- the line of the rear slope ----
// The editor's profile SVGs name their lines differently from the ref-* ones the generator reads, so the line comes from
// the game itself: the underside of the in-run (down to the foot of the take-off), then the white side of the landing hill.
// It reaches a little behind the structure, which hides the overlap.
function jumpLine(frame) {
  const lines = hillLines(frame.input);
  const { w } = dims();
  const at = (px) => ({ x: px, y: (px <= lines.edge ? lines.rampBase(Math.max(px, lines.start)) : lines.lip(Math.min(px, lines.end))) - 3 });
  const xs = [...grid(w, 160), lines.edge, lines.edge + 1].sort((a, b) => a - b);
  return xs.map(at);
}
const ownRear = defaultRear;
defaultRear = () => (game ? simplify(limit, 60, dims().w * 0.003) : ownRear());

// ---- the drawing: the jump itself, and what the jumper sees ----
let art = '';
/** the hill's own objects (everything of the game that lies on the profile) as one picture under the front hill */
async function drawArt() {
  const turn = game;
  const recipe = normalizeVector(host.cfg.vector && JSON.parse(JSON.stringify(host.cfg.vector)), vectorSeed(game.id));
  const ids = ['stadium', 'glow-back', 'hill', 'bands', 'front'];
  const light = lightingOf(recipe, host.light, settings.style);
  const scene = styledScene(buildScene(recipe, game.frame), recipe, light);
  const layers = scene.layers.filter((l) => ids.includes(l.id)).sort((a, z) => a.z - z.z);
  const files = sceneFiles({ ...scene, layers });
  const { pics } = await loadSvgPictures(files, BASE, (f) => host.textOf(f), (f, text) => recolourFile(recipe, light, f, text));
  const { w, h } = game.frame.input;
  const canvas = document.createElement('canvas');
  canvas.width = w * 2;
  canvas.height = h * 2;
  const g = canvas.getContext('2d');
  for (const l of layers) drawShapes(g, l.shapes, 2, 0, 0, { w: canvas.width, h: canvas.height }, (f) => pics.get(f));
  for (const png of pics.values()) URL.revokeObjectURL(png.src);
  if (turn !== game) return;
  art = canvas.toDataURL();
  render();
}

/** the game camera with the jumper `at` per cent of the way from the start to the end of the profile */
function cameraNow(at = view.cam) {
  const geo = readHill(game.frame, game.pack.imp.report);
  const px = geo.start + (at / 100) * (geo.end - geo.start);
  return cameraAt(px, px <= geo.edge ? geo.inrun(px) : geo.landing(px), game.pack.imp.canvas, game.fov);
}

function overlay() {
  const { x, y, w, h, b } = dims();
  const svg = el('scene');
  const { gx, gy } = cameraNow();
  // while looking (not editing) a layer with its own parallax lies where this camera shows it
  if (mode === 'preview') {
    for (const L of layers) {
      const p = parallaxOf(L);
      const g = svg.querySelector('#' + (L.hill ? 'front-hill' : 'snow-slope-' + String(L.i + 1).padStart(2, '0')));
      if (!g || p === 1 || !view.frame) continue;
      const c = crop(p);
      const ox = p > 1 ? (gx - p * gx) + x * (1 - c.size.w / c.w) : x + gx - p * gx - (c.x - x);
      const oy = y + gy - p * gy - (c.y - y);
      const sx = p > 1 ? c.size.w / c.w : 1;
      g.setAttribute('transform', 'translate(' + ox.toFixed(2) + ' ' + (oy - y).toFixed(2) + ') scale(' + sx + ' 1) ' + (g.getAttribute('transform') ?? ''));
    }
  }
  if (view.art && art) {
    const image = '<image href="' + art + '" x="' + x + '" y="' + y + '" width="' + w + '" height="' + h + '" pointer-events="none"/>';
    const front = svg.querySelector('#front-hill');
    if (front) front.insertAdjacentHTML('beforebegin', image);
    else svg.insertAdjacentHTML('beforeend', image);
  }
  if (view.frame) {
    const rx = x + gx;
    const ry = y + gy;
    const { w: fw, h: fh } = game.fov;
    svg.insertAdjacentHTML('beforeend', '<path d="M' + x + ' ' + y + 'h' + w + 'v' + b + 'h' + -w + 'Z M' + rx + ' ' + ry + 'h' + fw + 'v' + fh + 'h' + -fw + 'Z" fill="#000" fill-opacity=".45" fill-rule="evenodd" pointer-events="none"/>' +
      '<rect x="' + rx + '" y="' + ry + '" width="' + fw + '" height="' + fh + '" fill="none" stroke="#fff" stroke-width="2" vector-effect="non-scaling-stroke" pointer-events="none"/>');
  }
}

// ---- objects into view ----
const joined = (list) => (list.length ? list.slice(1).reduce((out, [a, z]) => (a <= out.at(-1)[1] ? (out.at(-1)[1] = Math.max(out.at(-1)[1], z)) : out.push([a, z]), out), [[...list[0]]]) : []);
const total = (zones) => zones.reduce((sum, [a, z]) => sum + z - a, 0);

/**
 * Where along the width (as parts of it) an object of height `size` standing on the ridge of `L` is seen: inside the
 * camera at some moment of the jump and not covered by a nearer slope. The jump's own structure is not counted.
 */
function seenZones(L, size) {
  const { w } = dims();
  const cameras = Array.from({ length: 51 }, (_, i) => cameraNow(i * 2));
  const ridge = ridgePoints(L);
  const nearer = makeLayers().filter((other) => other.i > L.i && other.s.visible).map((other) => ({ other, ridge: ridgePoints(other) }));
  const step = 0.01;
  const zones = [];
  for (let u = 0; u < 1 - step / 2; u += step) {
    const x = w * (u + step / 2);
    if (x < L.x0 || x > L.x1) continue;
    // the middle of what stands above the ridge
    const y = interpolate(ridge, x) - size * 0.4;
    if (nearer.some(({ other, ridge: r }) => x >= other.x0 && x <= other.x1 && interpolate(r, x) < y)) continue;
    if (cameras.some(({ gx, gy }) => x > gx && x < gx + game.fov.w && y > gy && y < gy + game.fov.h)) zones.push([+u.toFixed(3), +(u + step).toFixed(3)]);
  }
  // single columns are not a place to stand
  return joined(zones).filter(([a, z]) => z - a > step * 2.5);
}

/** moves the trees, rocks and outcrops of every slope to where they are seen, keeping their number */
function objectsIntoView() {
  remember();
  const { w, h } = dims();
  const missed = [];
  for (const L of makeLayers()) {
    if (!L.s.visible) continue;
    for (const kind of ['tree', 'rock']) {
      const old = mergedZones(L.s[kind + 'Zones']);
      const density = L.s[kind + 'Density'];
      if (!old.length || !density) continue;
      const seen = seenZones(L, (h * L.s[kind + 'Max']) / 100);
      if (!seen.length) {
        missed.push(nameOf(L));
        continue;
      }
      const count = old.reduce((sum, [a, z]) => sum + Math.max(1, Math.round((z - a) * density)), 0);
      L.s[kind + 'Zones'] = seen;
      L.s[kind + 'Density'] = Math.max(1, Math.min(300, Math.round(count / total(seen))));
    }
    // one zone is one outcrop: each keeps its width and moves to the nearest seen place
    if (L.s.outcropZones.length) {
      const seen = seenZones(L, 0);
      if (!seen.length) missed.push(nameOf(L));
      else {
        L.s.outcropZones = L.s.outcropZones.map(([a, z]) => {
          const mid = (a + z) / 2;
          const near = seen.map(([l, r]) => Math.max(l, Math.min(r, mid))).sort((q, t) => Math.abs(q - mid) - Math.abs(t - mid))[0];
          return [a + near - mid, z + near - mid];
        });
      }
    }
  }
  render();
  status(missed.length ? 'Obiekty w kadrze, oprócz: ' + [...new Set(missed)].join(', ') + ' (grzbiet poza kadrem: zmień przesunięcie warstwy).' : 'Obiekty przeniesione w widoczne miejsca. „Cofnij” przywraca.');
}

// ---- loading and saving ----
const projectNow = () => JSON.parse(JSON.stringify({ cfg, states, hill, preset, settings, size: profile && { w: profile.w, h: profile.h } }));
/** points drawn by hand are canvas px: a variant made on another hill is stretched to this one */
const stretched = (v, kx, ky) => {
  if (Array.isArray(v)) return v.map((x) => stretched(x, kx, ky));
  if (!v || typeof v !== 'object') return v;
  const out = Object.fromEntries(Object.entries(v).map(([k, x]) => [k, stretched(x, kx, ky)]));
  if (typeof v.x === 'number' && typeof v.y === 'number') Object.assign(out, { x: v.x * kx, y: v.y * ky });
  return out;
};
const remember = () => { if (!host?.memory) localStorage.setItem(stored(), JSON.stringify(projectNow())); };
const status = (text) => { el('gameStatus').textContent = text; };
const stored = () => projectKey(game.id);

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
  art = '';
  loadProfile(svg, id);
  settings = { style: settings.style, noForest: settings.noForest, parallax: {} };
  // host.project: a variant of the style (null = the style's starting layout) instead of what the browser remembers
  const project = host.project !== undefined ? JSON.parse(JSON.stringify(host.project)) : JSON.parse(localStorage.getItem(projectKey(id)) ?? 'null');
  if (!project && style) {
    // the style's starting layout: one of the page's presets, its settings on top, its palette
    const s = PolyStyle.settings(style, 'slopes');
    applyPreset(s.layout === 'fjord' ? 'fjord' : 'winter');
    Object.assign(cfg, s.cfg ?? {}, { palette: style.id });
    preset = stylePreset(style);
  }
  if (style) {
    choosable('paletteChoice', style.id, PolyCore.palettes[style.id].label);
    choosable('preset', stylePreset(style), 'Styl: ' + style.name);
  }
  if (project) {
    cfg = { ...cfg, ...project.cfg };
    const kx = project.size ? profile.w / project.size.w : 1;
    const ky = project.size ? profile.h / project.size.h : 1;
    states = kx === 1 && ky === 1 ? project.states : stretched(project.states, kx, ky);
    hill = kx === 1 && ky === 1 ? project.hill : stretched(project.hill, kx, ky);
    preset = project.preset;
    settings = { ...settings, ...project.settings };
  }
  game = { id, svg, pack, frame, fov };
  limit = jumpLine(frame);
  reference = limit;
  // the slopes stand behind the jump, so nothing has to keep them below it: the rear line can be moved freely
  cfg.unlock = true;
  el('gameSave').disabled = false;
  if (host.memory) el('gameSave').textContent = 'Pokaż w podglądzie stylu';
  el('noForest').checked = settings.noForest;
  el('gameView').hidden = false;
  // the profile drawing with its lines is optional here: the game's own picture of the jump takes its place
  showProfile = view.lines;
  // a project from before the offsets carried its lifts apart
  if (!settings.raised) raise(settings.lift);
  delete settings.lift;
  settings.raised = true;
  el('in-offset').min = -60;
  syncUI();
  render();
  drawArt().catch((e) => status('Błąd rysunku skoczni: ' + e.message));
  status('Skocznia ' + id + (style ? ', styl ' + style.name : '') + (project ? ': Twój ostatni układ zboczy.' : ': układ startowy.'));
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
const box = document.createElement('div');
box.innerHTML = '<h2>Skocznia</h2>' +
  '<div class="row"><button id="gameSave" class="primary" disabled>Zapisz do skoczni</button></div>' +
  '<div class="hint" id="gameStatus">Skocznię z gry daje edytor skoczni, zakładka „4 · Zbocza” (hill-editor.html).</div>' +
  '<label class="slider"><span>Podgląd: styl</span><output></output><select id="gameStyle">' + LIGHT_STYLES.map((s) => '<option value="' + s.id + '">' + s.label + '</option>').join('') + '</select></label>' +
  '<div class="hint">Zapis wyłącza stary, generowany teren pod skocznią: zbocza go zastępują.</div>' +
  '<label class="row"><input type="checkbox" id="noForest"> wyłącz warstwę „bliskie lasy”</label>' +
  '<details><summary>Paralaksa w grze</summary><div id="gameLayers"></div></details>';
document.querySelector('aside').prepend(box);
// the browser may restore old form values on reload
box.querySelector('#gameStyle').value = settings.style;
box.querySelector('#noForest').checked = settings.noForest;

const shots = document.createElement('div');
shots.id = 'gameView';
shots.hidden = true;
shots.innerHTML = '<div class="hint">Biała ramka: tyle widzi skoczek (suwak nad rysunkiem). Poniżej czerwonej linii kamera nie zagląda nigdy. Tak to wygląda w grze:</div><canvas id="gameCanvas" style="width:100%;display:block"></canvas>';
document.querySelector('.stage').after(shots);

const bar = document.createElement('div');
bar.className = 'row';
bar.style.margin = '6px 0';
bar.innerHTML = '<label class="row"><input type="checkbox" id="viewArt" checked> skocznia</label>' +
  '<label class="row"><input type="checkbox" id="viewLines"> linie profilu</label>' +
  '<label class="row"><input type="checkbox" id="viewFrame" checked> kadr skoczka</label>' +
  '<button type="button" id="viewObjects">Obiekty w kadr</button>' +
  '<span class="hint">start</span><input type="range" id="viewCam" min="0" max="100" value="40" style="flex:1;min-width:200px" aria-label="Pozycja skoczka"><span class="hint">wybieg</span>';
document.querySelector('.stage').before(bar);
el('viewObjects').onclick = () => game && objectsIntoView();
for (const [id, key] of [['viewArt', 'art'], ['viewLines', 'lines'], ['viewFrame', 'frame'], ['viewCam', 'cam']]) {
  const input = el(id);
  input[input.type === 'checkbox' ? 'checked' : 'value'] = view[key];
  input.oninput = () => {
    view[key] = input.type === 'checkbox' ? input.checked : +input.value;
    showProfile = view.lines;
    if (game) render();
  };
}

// the buttons that put lines back to the start put them back into view too
for (const id of ['resetLayer', 'fit']) {
  const own = el(id)?.onclick;
  if (!own) continue;
  el(id).onclick = (e) => {
    own.call(el(id), e);
    if (!game) return;
    const keys = makeLayers().map(keyOf);
    raise(id === 'fit' ? undefined : Object.fromEntries(keys.filter((k) => k !== keys[active]).map((k) => [k, 0])));
    render();
  };
}

const ownPreset = applyPreset;
applyPreset = (name) => {
  ownPreset(name);
  if (game) raise();
};
// the drawing and the four game pictures on one screen
document.head.insertAdjacentHTML('beforeend', '<style>#scene { max-height: 55vh; } .stage { flex: none; } #gameView { margin-bottom: 8px; }</style>');

function panel() {
  el('gameLayers').innerHTML = used().map((L) => '<label class="slider"><span>' + nameOf(L) + ': paralaksa</span><output>' + parallaxOf(L) + '</output><input data-parallax="' + keyOf(L) + '" type="range" min="0.5" max="1.6" step="0.01" value="' + parallaxOf(L) + '"></label>').join('');
}

// below this line the game camera never looks (exact for parallax 1): what lies deeper is not seen in a jump
function cameraLine() {
  const { x, y, w } = dims();
  const floor = cameraFloor(game.frame);
  let d = '';
  for (let px = 0; px <= w; px += 8) d += (d ? ' L' : 'M') + (x + px) + ' ' + (y + floor(px) - 24).toFixed(1);
  el('scene').insertAdjacentHTML('beforeend', '<path d="' + d + '" fill="none" stroke="#ff5a5a" stroke-width="1.5" stroke-dasharray="7 5" vector-effect="non-scaling-stroke" pointer-events="none"/>');
}

const draw = render;
let building = false;
render = function () {
  draw();
  if (!game || building) return;
  overlay();
  cameraLine();
  panel();
  remember();
  schedule();
};

box.addEventListener('input', (e) => {
  const t = e.target;
  if (t.id === 'gameStyle') settings.style = t.value;
  else if (t.id === 'noForest') settings[t.id] = t.checked;
  else if (t.dataset.parallax !== undefined) {
    settings.parallax[t.dataset.parallax] = +t.value;
    // the panel is not rebuilt here: that would drop the slider in the middle of a drag
    t.parentElement.querySelector('output').textContent = t.value;
  } else return;
  if (!game) return;
  remember();
  if (t.dataset.parallax === undefined) drawArt().catch((err) => status('Błąd rysunku skoczni: ' + err.message));
  schedule();
});
el('gameSave').onclick = () => save().catch((e) => status('Błąd zapisu: ' + e.message));

// The editor calls open() with the hill it has and refresh() when the tab is shown again (colours or layers may differ).
window.SlopeGame = { open, build, project: projectNow, refresh: () => game && (render(), drawArt()) };
// inside the editor the profile is the one of the open hill: no loading of another one here
if (window.parent !== window) for (const id of ['demo', 'loadProfile']) el(id)?.setAttribute('hidden', '');

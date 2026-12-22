// The picture behind the main menu: a small hill on a Christmas evening, put together from the game's own scenery and jumper.
//   node tools/menu-art.mjs            public/menu/evening.webp (1920 × 1080)
//   node tools/menu-art.mjs --hills    and a small picture of every hill, public/menu/hills/<id>.webp
// Deterministic. Needs sharp, which comes with the site (cd site && npm install).
import { mkdirSync, readFileSync, existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { createServer } from 'vite';
import { shapesSvg } from './lib/shapes-svg.mjs';

const need = (p) => createRequire(new URL(p, import.meta.url))('sharp');
const sharp = existsSync('site/node_modules/sharp') ? need('../site/package.json') : createRequire(process.env.SHARP_FROM ?? import.meta.url)('sharp');

const W = 600;
const H = 337.5;
const TIME = 'dusk';
const HILL = 'chocholow';

const server = await createServer({ server: { middlewareMode: true }, appType: 'custom', logLevel: 'error' });
const load = (p) => server.ssrLoadModule(p);
const { buildPackHill, parsePackConfig } = await load('/src/game/pack.ts');
const { frameFrom } = await load('/src/vector/hillScene.ts');
const { sceneryScene } = await load('/src/vector/scenery/build.ts');
const { fanSvg } = await load('/src/vector/scenery/fans.ts');
const { PALETTES } = await load('/src/vector/scenery/palette.ts');
const { spruce } = await load('/src/vector/scenery/flora.ts');
const { trees } = await load('/src/vector/scenery/valley.ts');
const { house } = await load('/src/vector/scenery/town.ts');
const { tintShapes, alpha, mix } = await load('/src/vector/scenery/tint.ts');
const { Painter, Path } = await load('/src/vector/path.ts');
const { makeRng } = await load('/src/vector/rng.ts');

const cfg = parsePackConfig(JSON.parse(readFileSync(`public/hills/pack/${HILL}.json`, 'utf8')));
const profile = readFileSync(cfg.profile, 'utf8');
const hill = buildPackHill(cfg, profile);
const frame = frameFrom(hill.pack.imp, profile, cfg, { w: W, h: 250 });
const scene = sceneryScene('tatra', 4, frame, TIME, 'full', { country: 'PL', inrun: 'trestle', start: 'hut', legs: 4 });
const pic = (id) => {
  const t = fanSvg(id);
  return t ? `data:image/svg+xml;base64,${Buffer.from(t).toString('base64')}` : undefined;
};

// the camera: the whole landing hill, the town and the mountains; a few rows down so that the sky has room
const gx = Math.min(frame.input.w - W, 18);
const down = 26;
let out = '';
for (const l of [...scene.layers].sort((a, b) => a.z - b.z)) {
  const vx = l.parallax * gx;
  const vy = l.parallaxY * Math.max(0, frame.input.h - 250);
  const extra = l.parallax === 1 ? down : l.id === 'sky' ? 0 : down - 6;
  // the camera crew stands where the foreground comes
  out += `<g transform="translate(${-vx} ${-vy + extra})">${shapesSvg(l.shapes, pic)}</g>`;
}

// ---- the foreground: a snowdrift, a cottage with lit windows, the Christmas tree, a snowman ----
const pal = PALETTES.tatra;
const g = new Painter();
const r = makeRng(7, 3);
const k = { g, pal, r, season: 'winter', time: TIME, lit: true };
const drift = (y, tone) => {
  const [a, b, c, d, e, f] = y;
  g.fill(new Path().move(-4, a).cubic(90, b, 170, c, 270, d).cubic(370, e, 480, f, W + 4, f - 8).line(W + 4, H + 4).line(-4, H + 4).close(), tone);
};
drift([246, 232, 262, 272, 284, 262], mix(pal.snow[1], pal.snow[2], 0.4));
const t = trees(pal, 'winter');
/** a tree with its shade on the snow and a heap round its foot, as in the game */
const stand = (x, y, h) => {
  const lens = (cx, cy, a, b) => new Path().move(cx - a, cy).cubic(cx - a * 0.5, cy - b, cx + a * 0.5, cy - b, cx + a, cy).cubic(cx + a * 0.5, cy + b, cx - a * 0.5, cy + b, cx - a, cy).close();
  g.fill(lens(x + h * 0.16, y - h * 0.01, h * 0.5, h * 0.09), mix(pal.snow[0], pal.forest[1], 0.2));
  spruce(g, r, t, x, y, h);
  g.fill(lens(x, y + h * 0.01, h * 0.24, h * 0.07), mix(pal.snow[1], pal.snow[2], 0.35));
};
for (const [x, y, h] of [[300, 292, 34], [322, 297, 46], [345, 292, 38], [560, 282, 60], [590, 290, 84], [532, 284, 40], [12, 262, 70], [36, 268, 52]]) stand(x, y, h);
drift([268, 250, 284, 296, 300, 282], pal.snow[2]);
house(k, 458, 303, 90, 'timber');
g.as('glow', () => {
  g.fill(new Path().circle(452, 292, 74), { kind: 'radial', x: 452, y: 292, r: 74, stops: [[0, alpha('#ffc56a', 0.34)], [1, alpha('#ffc56a', 0)]] });
});
const lamps = (list, size) => g.as('glow', () => {
  for (const [x, y, c] of list) {
    g.fill(new Path().circle(x, y, size * 3.2), { kind: 'radial', x, y, r: size * 3.2, stops: [[0, alpha(c, 0.55)], [1, alpha(c, 0)]] });
    g.fill(new Path().circle(x, y, size), c);
  }
});
// a string of lights along the eaves
lamps(Array.from({ length: 13 }, (_, i) => [412 + i * 4.6, 283 + Math.sin(i * 1.5) * 1.1, ['#ffe9a8', '#ff8f7a', '#9fe0ff'][i % 3]]), 0.8);
drift([286, 276, 304, 312, 314, 300], pal.snow[3]);
// the Christmas tree
const tx = 356;
const ty = 312;
const th = 92;
stand(tx, ty, th);
const COLORS = ['#ffe28a', '#ff6a5c', '#7fd0ff', '#ffe28a', '#8fe39a'];
const balls = [];
for (let row = 1; row < 8; row++) {
  const q = row / 8;
  const half = th * 0.33 * Math.pow(q, 0.85);
  const n = 1 + Math.round(row * 0.8);
  for (let i = 0; i <= n; i++) balls.push([tx + (i / n - 0.5) * 2 * half * 0.82 + r.range(-1, 1), ty - th * (1 - q) - 3 + Math.sin((i / n) * Math.PI) * 3.5, COLORS[(row * 2 + i) % 5]]);
}
lamps(balls, 1.15);
g.as('glow', () => {
  const [sx, sy] = [tx, ty - th - 2];
  g.fill(new Path().circle(sx, sy, 17), { kind: 'radial', x: sx, y: sy, r: 17, stops: [[0, alpha('#ffe9a8', 0.75)], [1, alpha('#ffe9a8', 0)]] });
  g.poly(Array.from({ length: 10 }, (_, i) => [sx + Math.sin((i * Math.PI) / 5) * (i % 2 ? 2.2 : 5.4), sy - Math.cos((i * Math.PI) / 5) * (i % 2 ? 2.2 : 5.4)]), '#fff3c4');
  // the snow under the tree takes its light
  g.fill(new Path().move(tx - 60, ty + 6).cubic(tx - 30, ty - 3, tx + 30, ty - 3, tx + 60, ty + 6).cubic(tx + 30, ty + 13, tx - 30, ty + 13, tx - 60, ty + 6).close(), { kind: 'radial', x: tx, y: ty + 4, r: 60, stops: [[0, alpha('#ffd98a', 0.4)], [1, alpha('#ffd98a', 0)]] });
});
// a snowman with a scarf, a pair of skis in the snow beside him
const mx = 408;
const my = 317;
for (const [dx, dy, s] of [[0, -6.5, 8], [0, -17.5, 5.8], [0, -26, 4.3]]) {
  g.fill(new Path().circle(mx + dx, my + dy, s), pal.snow[1]);
  g.fill(new Path().circle(mx + dx - s * 0.13, my + dy - s * 0.13, s * 0.86), pal.snow[3]);
  g.fill(new Path().circle(mx + dx - s * 0.26, my + dy - s * 0.28, s * 0.56), pal.snow[4]);
}
g.fill(new Path().circle(mx - 1.6, my - 27, 0.6).circle(mx + 1.4, my - 27, 0.6).circle(mx, my - 18, 0.6).circle(mx, my - 15, 0.6), pal.ink);
g.poly([[mx - 0.4, my - 26], [mx + 5.4, my - 24.8], [mx - 0.4, my - 24.6]], '#f08a3c');
g.line([[mx - 4.2, my - 21.8], [mx, my - 20.6], [mx + 4.2, my - 21.8]], pal.red, 2.3, { cap: 'round', join: 'round' });
g.line([[mx - 2.4, my - 21], [mx - 3.6, my - 14.4]], pal.red, 2, { cap: 'round' });
g.poly([[mx - 4.4, my - 29.2], [mx - 3.2, my - 34.6], [mx + 3.2, my - 34.6], [mx + 4.4, my - 29.2]], pal.blue);
g.rect(mx - 5, my - 30.2, 10, 1.8, pal.white);
for (const [dx, a] of [[-15, 1.4], [-19.5, -1]]) g.line([[mx + dx, my + 1], [mx + dx + a, my - 35], [mx + dx + a - 1.6, my - 38]], pal.red, 1.8, { cap: 'round', join: 'round' });
g.line([[mx + 5.4, my - 18], [mx + 10.5, my - 24]], pal.trunk, 0.9, { cap: 'round' });
drift([312, 300, 322, 328, 330, 318], pal.snow[4]);
const front = shapesSvg(tintShapes(g.shapes, TIME, 0), pic);

// ---- the jumper: the sprites of the flight, as in the game ----
const { loadAnimSki } = await load('/src/formats/animSki.ts');
const { buildFrames } = await load('/src/game/render/jumper/sets.ts');
const { VARIANT_BASE, skiBackFor } = await load('/src/game/render/jumper/skiArt.ts');
const { skiVariantForId } = await load('/src/game/render/jumper/tween.ts');
const { extraSpecOf } = await load('/src/game/render/jumper/extra.ts');
const { expectedSkiAngle } = await load('/src/game/render/jumper/figures.ts');
const { skiFrameAngles } = await load('/src/game/render/jumper/skis.ts');
const { withLook } = await load('/src/game/render/jumper/look.ts');
const anim = loadAnimSki(new Uint8Array(readFileSync('src/testdata/ANIM.SKI')));
const frames = new Map(buildFrames(anim).map((f) => [f.n, f]));
const LOOK = { suit: 'red', skis: 'blue', helmet: 'white', gloves: 'black', bib: 'white' };
function jumper(n, x, y, scale, turn) {
  const v = skiVariantForId(n);
  const angle = extraSpecOf.get(n)?.angle ?? expectedSkiAngle(n);
  let ski = 71;
  let best = 99;
  for (const [f, q] of skiFrameAngles(anim)) if (f < 91 && Math.abs(q - angle) < best) [best, ski] = [Math.abs(q - angle), f];
  let s = '';
  const put = (id, dy) => {
    const f = frames.get(id);
    if (!f) return;
    const body = withLook(f.svg, LOOK).replace(/<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '').replace(/inkscape:\w+="[^"]*"/g, '').replace(/id="([\w-]+)"/g, `id="j${id}$1"`).replace(/url\(#([\w-]+)\)/g, `url(#j${id}$1)`);
    s += `<svg x="${-f.pivotX * 6}" y="${(dy - f.pivotY) * 6}" width="${f.w * 6}" height="${f.h * 6}" overflow="visible">${body}</svg>`;
  };
  const back = skiBackFor(v);
  if (back) put(VARIANT_BASE[back] + ski, -1);
  put(n, -2);
  put(VARIANT_BASE[v] + ski, -1);
  return `<g transform="translate(${x} ${y}) rotate(${turn}) scale(${scale / 6})">${s}</g>`;
}

const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="1920" height="1080"><rect width="${W}" height="${H}" fill="${scene.backdrop}"/>${out}${front}${jumper(Number(process.env.POSE ?? 111), 338, 92, 3.5, -9)}</svg>`;
mkdirSync('public/menu', { recursive: true });
const img = sharp(Buffer.from(svg), { limitInputPixels: false, unlimited: true });
await img.webp({ quality: 88, effort: 6 }).toFile('public/menu/evening.webp');
if (process.env.PNG) await sharp('public/menu/evening.webp').png().toFile(process.env.PNG);

// ---- a small picture of every hill for the lists: the run-out with the town and the mountains, or the whole small hill ----
if (process.argv.includes('--hills')) {
  mkdirSync('public/menu/hills', { recursive: true });
  const FW = 480;
  const FH = 270;
  for (const id of JSON.parse(readFileSync('public/hills/pack/index.json', 'utf8')).hills) {
    const c = parsePackConfig(JSON.parse(readFileSync(`public/hills/pack/${id}.json`, 'utf8')));
    if (!c.vector?.scenery) continue;
    const text = readFileSync(c.profile, 'utf8');
    const f = frameFrom(buildPackHill(c, text).pack.imp, text, c, { w: FW, h: FH });
    const one = sceneryScene(c.vector.scenery, c.vector.seed, f, 'day', 'full', c.vector.build);
    // the end of the landing hill on the left edge, the run-out along the bottom
    const cx = Math.max(0, f.input.w - FW - 24);
    const cy = Math.max(0, f.input.h - FH - 6);
    const parts = [...one.layers].sort((a, b) => a.z - b.z).map((l) => {
      const [vx, vy] = [l.parallax * cx, l.parallaxY * cy];
      const seen = l.shapes.filter((q) => q.box[0] < vx + FW && q.box[2] > vx && q.box[1] < vy + FH && q.box[3] > vy);
      return `<g transform="translate(${-vx} ${-vy})">${shapesSvg(seen, pic)}</g>`;
    });
    const small = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${FW} ${FH}" width="960" height="540"><rect width="${FW}" height="${FH}" fill="${one.backdrop}"/>${parts.join('')}</svg>`;
    await sharp(Buffer.from(small), { limitInputPixels: false, unlimited: true }).resize(448, 252).webp({ quality: 82, effort: 6 }).toFile(`public/menu/hills/${id}.webp`);
  }
}
await server.close();

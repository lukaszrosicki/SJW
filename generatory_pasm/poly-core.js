// SPDX-License-Identifier: GPL-3.0-or-later
// Shared drawing code for the low poly generators (slopes, sprites).
// Classic script on purpose: ES module imports are blocked on file:// pages.
// Deterministic: same options => same SVG. No Math.random, no Date.
'use strict';
const PolyCore = (() => {
  const f = n => +n.toFixed(2);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const mix = (a, b, t) => a + (b - a) * t;

  // mulberry32
  function rng(seed) {
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6D2B79F5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function blend(a, b, t) {
    const A = a.slice(1).match(/../g), B = b.slice(1).match(/../g);
    return '#' + A.map((v, i) => Math.round(mix(parseInt(v, 16), parseInt(B[i], 16), clamp(t, 0, 1)))
      .toString(16).padStart(2, '0')).join('');
  }

  // Every ramp goes from shadow to light.
  const palettes = {
    'winter-day': {
      label: 'Zimowy dzień', sky: '#1d8ae0', haze: '#2f7fc4',
      snow: ['#9fc4ee', '#bdd9f7', '#d8ebfd', '#f4faff'],
      slope: ['#80c0fa', '#9ccffc', '#c2e1fd', '#e9f6fe'],
      needle: ['#0d4a52', '#13605a', '#1d7a5c', '#2f9468'],
      rock: ['#2f4a72', '#456090', '#627aa4', '#8ba0c0'],
      grass: ['#3d7a45', '#559443', '#73ad3c', '#99c63f'],
      bush: ['#16505a', '#236a62', '#368468', '#55a074'],
    },
    fjord: {
      label: 'Fiord', sky: '#1583dd', haze: '#2a74bd',
      snow: ['#a3c3ea', '#c1daf5', '#dcecfc', '#f7fbff'],
      slope: ['#8db4f4', '#aac9f8', '#cfdffb', '#f0f5fe'],
      needle: ['#134a4a', '#1c6247', '#2d7f45', '#479c46'],
      rock: ['#3b5078', '#536690', '#6e7d99', '#98a4ba'],
      grass: ['#3c7a35', '#5a962c', '#80b222', '#a8cc2c'],
      bush: ['#1c5340', '#2c6c3c', '#47873a', '#6aa23c'],
    },
    dusk: {
      label: 'Zmierzch', sky: '#3b3f86', haze: '#4d4a8c',
      snow: ['#6667a6', '#8886c0', '#b3a4cf', '#f1cfd2'],
      slope: ['#7c79b8', '#938cc6', '#bcaed8', '#efd9e2'],
      needle: ['#181f43', '#232c53', '#34405f', '#55546a'],
      rock: ['#252950', '#3a3a66', '#5a4f7a', '#9a7686'],
      grass: ['#2c3b46', '#40504a', '#5e6a4c', '#8f8452'],
      bush: ['#1e2a45', '#2c3b52', '#43525a', '#6a6a60'],
    },
    overcast: {
      label: 'Pochmurno', sky: '#8196ac', haze: '#7d92a8',
      snow: ['#adbccd', '#c1ceda', '#d4dde6', '#e9eef3'],
      slope: ['#a3b5ca', '#b6c6d8', '#d0dbe6', '#edf2f6'],
      needle: ['#233f45', '#2f504e', '#406258', '#557464'],
      rock: ['#414d60', '#55627a', '#6e7a8c', '#909aa8'],
      grass: ['#4a6248', '#5d7549', '#74894d', '#8f9f58'],
      bush: ['#2c4747', '#3b594e', '#506c56', '#6a8262'],
    },
  };
  // The greens of the game's summer ground (src/vector/light/season.ts), so slopes, sprites and the hill match.
  palettes.summer = {
    ...palettes.fjord,
    label: 'Lato',
    snow: ['#4E7630', '#5F8C38', '#76A546', '#9CC25E'],
    slope: ['#4E7630', '#5F8C38', '#76A546', '#8DB956'],
  };

  // light: degrees, 0 = from the right, 90 = from above, 180 = from the left.
  const lightVector = deg => ({ x: Math.cos(deg * Math.PI / 180), y: Math.sin(deg * Math.PI / 180) });

  // Brightness 0..1 of a face with screen-space normal (nx right, ny up).
  function lit(light, nx, ny) {
    const l = lightVector(light), len = Math.hypot(nx, ny) || 1;
    return clamp(0.5 + 0.5 * (nx * l.x + ny * l.y) / len, 0, 1);
  }

  function tone(ramp, t) {
    const s = clamp(t, 0, 1) * (ramp.length - 1), i = Math.min(ramp.length - 2, Math.floor(s));
    return blend(ramp[i], ramp[i + 1], s - i);
  }

  // group: 'nature' lies on the slopes; 'structure' are the built things (poly-structures.js adds them).
  const kinds = {
    fir: { group: 'nature', label: 'Choinka', shapes: ['klasyczna', 'smukła', 'rozłożysta', 'młoda', 'stara', 'stożek'], height: 100 },
    rock: { group: 'nature', label: 'Kamień', shapes: ['głaz', 'kopuła', 'płaski', 'asymetryczny', 'blok'], height: 60 },
    grass: { group: 'nature', label: 'Płat trawy', shapes: ['owalny', 'wydłużony', 'poszarpany'], height: 30 },
    outcrop: { group: 'nature', label: 'Odsłonięta skała', shapes: ['półka', 'żebro', 'rumowisko'], height: 55 },
    bush: { group: 'nature', label: 'Krzak', shapes: ['kępa', 'niski', 'wysoki'], height: 36 },
    drift: { group: 'nature', label: 'Zaspa', shapes: ['łagodna', 'nawis', 'podwójna'], height: 28 },
  };

  // Collects faces in local coordinates: origin = anchor at the base, y down.
  // add(): a flat polygon; raw(): any SVG shape (with its corner points for the size); def(): gradients; meta: extra data
  // (light points, stretchable part) that the generator passes on in the kit.
  function canvas() {
    const faces = [], defs = [], meta = {};
    return {
      meta,
      add(points, fill, cls) { faces.push({ points, fill, cls }); },
      raw(markup, points) { faces.push({ raw: markup, points }); },
      def(markup) { defs.push(markup); },
      finish(tint, amount) {
        const all = faces.flatMap(q => q.points);
        const minX = Math.min(...all.map(p => p[0])), maxX = Math.max(...all.map(p => p[0]));
        const minY = Math.min(...all.map(p => p[1])), maxY = Math.max(...all.map(p => p[1]));
        const body = (defs.length ? `<defs>${defs.join('')}</defs>` : '') + faces.map(q => {
          if (q.raw) return q.raw;
          const plain = q.fill[0] === '#';
          const fill = amount && plain ? blend(q.fill, tint, amount) : q.fill;
          const cls = q.cls ? ` class="${q.cls}"` : '';
          const d = `M${q.points.map(p => `${f(p[0])} ${f(p[1])}`).join('L')}Z`;
          return plain ? `<path d="${d}" fill="${fill}" stroke="${fill}" stroke-width=".35" stroke-linejoin="round"${cls}/>` : `<path d="${d}" fill="${fill}"${cls}/>`;
        }).join('');
        return { body, minX, minY, width: f(maxX - minX), height: f(maxY - minY), anchor: { x: f(-minX), y: f(-minY) }, meta };
      },
    };
  }

  function fir(c, o, r, pal) {
    // [tiers, width/height, tier height, apex lean]
    const [tiers, aspect, tierH] = [[3, .56, .52], [4, .40, .44], [3, .72, .50], [2, .66, .66], [4, .58, .42], [1, .60, .94]][o.shape];
    const H = o.height, half = H * aspect * o.aspect / 2, lean = (r() - .5) * .05;
    const side = lightVector(o.light).x <= 0 ? -1 : 1; // which side is lit
    const th = H * tierH, step = tiers > 1 ? (H - th) / (tiers - 1) : 0;
    const strength = Math.abs(lightVector(o.light).x) * .5 + .5;
    c.add([[-H * .035, 0], [H * .035, 0], [H * .03, -H * .14], [-H * .03, -H * .14]], blend(pal.needle[0], '#3a2418', .5));
    for (let i = 0; i < tiers; i++) { // bottom tier first, upper ones sit deep in it
      const base = -H * .06 - i * step * .94, top = i === tiers - 1 ? -H : base - th;
      const u = tiers > 1 ? i / (tiers - 1) : 0, w = half * mix(1, .56, u) * (.92 + r() * .16);
      const apex = [lean * -top, top];
      const left = [-w * (.94 + r() * .12), base + (r() - .5) * H * .035];
      const right = [w * (.94 + r() * .12), base + (r() - .5) * H * .035];
      const split = (r() - .35) * w * .55 * side; // where the shadow border meets the base
      const foot = [split, base + H * (.012 + r() * .03)];
      const knee = [apex[0] + (split - apex[0]) * .45 - side * w * (.08 + r() * .2) * (i % 2 ? -.7 : 1), mix(top, base, .42 + r() * .22)];
      const litSide = side < 0 ? left : right, darkSide = side < 0 ? right : left;
      const light = .5 + .42 * strength + (r() - .5) * .12, dark = .5 - .38 * strength + (r() - .5) * .1;
      c.add([apex, litSide, foot, knee], tone(pal.needle, light));
      c.add([apex, knee, foot, darkSide], tone(pal.needle, dark));
      // a small half-tone facet breaks the lit side
      c.add([knee, foot, [mix(foot[0], litSide[0], .55), mix(foot[1], litSide[1], .55)]], tone(pal.needle, (light + dark) / 2 + .08));
    }
  }

  // One faceted stone with its base centred at (cx, 0).
  function stone(c, o, r, pal, cx, w, h, profile) {
    const rim = profile.map(([u, v], i) => {
      const edge = i === 0 || i === profile.length - 1;
      return [cx + w * (u + (edge ? 0 : (r() - .5) * .08)), -h * clamp(v + (edge ? 0 : (r() - .5) * .14), 0, 1)];
    });
    const hull = []; // upper convex hull: no dents on top of a stone
    const turn = (a, b, p) => (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]);
    for (const p of rim.slice().sort((a, b) => a[0] - b[0])) {
      while (hull.length > 1 && turn(hull[hull.length - 2], hull[hull.length - 1], p) <= 0) hull.pop();
      hull.push(p);
    }
    rim.splice(0, rim.length, ...hull);
    const ridge = [
      [cx - w * (.10 + r() * .12), -h * (.50 + r() * .14)],
      [cx + w * (.08 + r() * .14), -h * (.36 + r() * .18)],
    ];
    const near = p => (Math.hypot(p[0] - ridge[0][0], p[1] - ridge[0][1]) < Math.hypot(p[0] - ridge[1][0], p[1] - ridge[1][1]) ? 0 : 1);
    const shade = (pts, noise) => {
      const mx = pts.reduce((s, p) => s + p[0], 0) / pts.length - cx;
      const my = pts.reduce((s, p) => s + p[1], 0) / pts.length + h * .35;
      return tone(pal.rock, (lit(o.light, mx / w * 2, -my / h) - .5) * 1.25 + .46 + noise);
    };
    c.add(rim, pal.rock[1]);
    let current = 0;
    for (let i = 0; i < rim.length - 1; i++) {
      const n = near([(rim[i][0] + rim[i + 1][0]) / 2, (rim[i][1] + rim[i + 1][1]) / 2]);
      if (n > current) {
        const t = [rim[i], ridge[1], ridge[0]];
        c.add(t, shade(t, (r() - .5) * .16));
        current = n;
      }
      const t = [rim[i], rim[i + 1], ridge[current]];
      c.add(t, shade(t, (r() - .5) * .16));
    }
    // the front is split so that it does not read as one flat dark slab
    const foot = [cx + w * (r() - .5) * .3, 0];
    const front = [[rim[0], ridge[0], foot], [ridge[0], ridge[1], foot], [ridge[1], rim[rim.length - 1], foot]];
    front.forEach((t, i) => c.add(t, shade(t, [-.02, -.14, -.22][lightVector(o.light).x <= 0 ? i : 2 - i])));
    return rim;
  }

  // Snow lying on the top edge of a stone outline.
  function cap(c, o, r, pal, rim, h) {
    if (o.snow <= 0) return;
    const top = Math.min(...rim.map(p => p[1]));
    const upper = rim.filter(p => p[1] <= top + h * (.18 + .22 * o.snow));
    if (upper.length < 2) return;
    const under = upper.slice().reverse().map((p, i) => [p[0], p[1] + h * o.snow * (i % 2 ? .10 : .26) * (.7 + r() * .6)]);
    c.add([...upper, ...under], tone(pal.snow, .92));
    const half = Math.ceil(upper.length / 2);
    const dim = lightVector(o.light).x <= 0 ? upper.slice(-half) : upper.slice(0, half);
    if (dim.length > 1) c.add([...dim, [dim[0][0] + (dim[dim.length - 1][0] - dim[0][0]) * .5, dim[0][1] + h * o.snow * .16]], tone(pal.snow, .55));
  }

  // Snow drift that hides the foot of an object.
  function bury(c, o, r, pal, w, h) {
    if (o.snow <= 0 || o.bury === false) return;
    const d = h * (.08 + .30 * o.snow);
    const pts = [[-w * .64, h * .04], [-w * (.38 + r() * .08), -d * (.55 + r() * .3)], [-w * (.08 + r() * .12), -d * (.45 + r() * .3)],
      [w * (.16 + r() * .12), -d * (.85 + r() * .3)], [w * (.44 + r() * .06), -d * .4], [w * .66, h * .04], [w * .1, h * .12]];
    c.add(pts, tone(pal.snow, .74));
    c.add([pts[0], pts[1], pts[2], pts[6]], tone(pal.snow, lit(o.light, -1, 1) * .5 + .4));
    c.add([pts[3], pts[4], pts[5], pts[6]], tone(pal.snow, lit(o.light, 1, 1) * .5 + .4));
  }

  function rock(c, o, r, pal) {
    const h = o.height, w = h * [1.8, 1.55, 2.3, 1.9, 1.6][o.shape] * o.aspect;
    const profiles = [
      [[-.5, 0], [-.38, .54], [-.20, .85], [.06, 1], [.28, .80], [.43, .46], [.5, 0]],
      [[-.5, 0], [-.42, .50], [-.24, .84], [0, 1], [.24, .86], [.42, .52], [.5, 0]],
      [[-.5, 0], [-.36, .62], [-.14, .92], [.10, 1], [.32, .74], [.44, .42], [.5, 0]],
      [[-.5, 0], [-.40, .60], [-.22, .93], [-.02, 1], [.24, .70], [.40, .38], [.5, 0]],
      [[-.5, 0], [-.44, .70], [-.26, .94], [.18, 1], [.38, .80], [.46, .42], [.5, 0]],
    ];
    cap(c, o, r, pal, stone(c, o, r, pal, 0, w, h, profiles[o.shape]), h);
    bury(c, o, r, pal, w, h);
  }

  // Irregular flat patch split into facets around an off-centre point.
  function blob(c, o, r, ramp, w, h, n, ragged, base) {
    const pts = Array.from({ length: n }, (_, i) => {
      const a = (i + (r() - .5) * .6) / n * Math.PI * 2, k = 1 - ragged * r() * (i % 2 ? 1 : .3);
      return [Math.cos(a) * w / 2 * k, -h / 2 + Math.sin(a) * h / 2 * k];
    });
    const mid = [(r() - .5) * w * .25, -h * (.45 + r() * .25)];
    for (let i = 0; i < n; i++) {
      const a = pts[i], b = pts[(i + 1) % n];
      const nx = (a[0] + b[0]) / 2 / w * 2, ny = -((a[1] + b[1]) / 2 + h / 2) / h * 2;
      c.add([a, b, mid], tone(ramp, base + (lit(o.light, nx, ny) - .5) * .7 + (r() - .5) * .25));
    }
  }

  function grass(c, o, r, pal) {
    const h = o.height, w = h * [3.2, 5.2, 3.8][o.shape] * o.aspect;
    blob(c, o, r, pal.grass, w, h, [9, 11, 13][o.shape], [.18, .22, .5][o.shape], .55);
  }

  function outcrop(c, o, r, pal) {
    const h = o.height, w = h * [3.4, 2.4, 3.0][o.shape] * o.aspect;
    if (o.shape === 2) {
      for (const [x, k] of [[-.30, .65], [.28, .8], [0, 1]]) {
        stone(c, o, r, pal, w * x, w * .46 * k, h * k, [[-.5, 0], [-.36, .66], [-.06, 1], [.24, .76], [.5, 0]]);
      }
    } else {
      const top = o.shape === 0
        ? [[-.5, 0], [-.38, .50], [-.20, .78], [.02, .70], [.14, 1], [.34, .66], [.5, 0]]
        : [[-.5, 0], [-.24, .30], [-.10, .72], [.10, 1], [.20, .56], [.36, .42], [.5, 0]];
      cap(c, o, r, pal, stone(c, o, r, pal, 0, w, h, top), h);
    }
    bury(c, o, r, pal, w, h * .7);
  }

  function bush(c, o, r, pal) {
    const h = o.height, w = h * [1.5, 2.1, 1.0][o.shape] * o.aspect;
    for (const [x, k] of [[-.26, .68], [.28, .60], [0, 1]]) {
      const bw = w * .56 * (.6 + k * .4), bh = h * k;
      const pts = [[-.5, 0], [-.46, .46], [-.20, .78], [.04, 1], [.26, .74], [.47, .42], [.5, 0]]
        .map(([u, v]) => [w * x + u * bw + (r() - .5) * bw * .08, -v * bh]);
      const mid = [w * x + (r() - .5) * bw * .2, -bh * .42];
      for (let i = 0; i < pts.length - 1; i++) {
        const nx = (pts[i][0] + pts[i + 1][0]) / 2 - w * x;
        c.add([pts[i], pts[i + 1], mid], tone(pal.bush, lit(o.light, nx / bw * 2, .6) + (r() - .5) * .2));
      }
      c.add([pts[0], mid, pts[pts.length - 1]], tone(pal.bush, .15));
    }
    bury(c, o, r, pal, w, h * .6);
  }

  function drift(c, o, r, pal) {
    const h = o.height, w = h * [4.6, 3.6, 5.4][o.shape] * o.aspect;
    const crest = [
      [[-.5, 0], [-.24, .62], [.04, 1], [.28, .66], [.5, 0]],
      [[-.5, 0], [-.20, .50], [.16, 1], [.30, .90], [.5, 0]],
      [[-.5, 0], [-.28, .92], [-.02, .46], [.22, 1], [.5, 0]],
    ][o.shape].map(([u, v], i) => [u * w + (i % 4 ? (r() - .5) * w * .06 : 0), -v * h]);
    const mid = [(r() - .5) * w * .2, -h * .18];
    for (let i = 0; i < crest.length - 1; i++) {
      const dx = crest[i + 1][0] - crest[i][0], dy = crest[i + 1][1] - crest[i][1];
      c.add([crest[i], crest[i + 1], mid], tone(pal.snow, lit(o.light, dy, dx) * .85 + .1));
    }
    c.add([crest[0], mid, crest[crest.length - 1]], tone(pal.snow, .6));
  }

  const painters = { fir, rock, grass, outcrop, bush, drift };
  // A style (alpine, ...) gives the materials of the built things: materials(pal, o, rng) -> ramps and colours.
  const styles = {};
  const register = (kind, def, painter) => { kinds[kind] = { group: 'structure', ...def }; painters[kind] = painter; };

  /**
   * @param kind one of `kinds`
   * @param options shape, seed, palette, style, lights (windows and lamps lit), light, height, aspect, snow (0..1), tint, tintAmount
   * @returns body (SVG paths, origin = anchor), width, height, anchor (inside the bounding box), minX, minY
   */
  function makeSprite(kind, options = {}) {
    const o = { kind, shape: 0, seed: 1, snowRoof: true, palette: 'winter-day', style: 'alpine', lights: false, bury: true, light: 135, height: kinds[kind].height, aspect: 1, snow: .5, tintAmount: 0, ...options };
    o.shape = ((o.shape % kinds[kind].shapes.length) + kinds[kind].shapes.length) % kinds[kind].shapes.length;
    // a palette id, or the palette of a style (PolyStyle.asCore), which also lists the only colours the built things may use
    const own = !!o.palette && typeof o.palette === 'object';
    const pal = own ? o.palette : palettes[o.palette] || palettes['winter-day'];
    const c = canvas();
    const style = styles[o.style];
    painters[kind](c, o, rng(o.seed), pal, style ? style.materials(pal, o, rng(o.seed * 31 + 7), own ? pal.label : o.palette) : null);
    const out = c.finish(o.tint || pal.haze, o.tintAmount);
    // the built things are drawn in fixed colours: a style snaps each of them to the nearest colour of its palette
    if (pal.only && kinds[kind].group === 'structure') out.body = snapColours(out.body, pal.only);
    return out;
  }

  /** every #rrggbb colour of an SVG text replaced by the nearest one of `list` (weighted RGB distance) */
  function snapColours(text, list) {
    const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
    const pool = list.map((h) => [h, rgb(h)]);
    const memo = new Map();
    return text.replace(/#[0-9a-fA-F]{6}\b/g, (h) => {
      const key = h.toLowerCase();
      if (!memo.has(key)) {
        const [r, g, b] = rgb(key);
        let best = pool[0][0], d0 = Infinity;
        for (const [hex, [R, G, B]] of pool) {
          const rm = (r + R) / 2, d = (2 + rm / 256) * (r - R) ** 2 + 4 * (g - G) ** 2 + (2 + (255 - rm) / 256) * (b - B) ** 2;
          if (d < d0) { d0 = d; best = hex; }
        }
        memo.set(key, best);
      }
      return memo.get(key);
    });
  }

  const helpers = { f, clamp, mix, canvas, lightVector, bury, cap, snapColours };
  const api = { rng, blend, tone, lit, palettes, kinds, styles, helpers, register, makeSprite, only: {} };
  /** the shape to draw where a generator drew `shape`: one of the shapes the style allows (PolyStyle.install), else itself */
  api.shapeOf = (kind, shape) => {
    const list = api.only[kind];
    return list?.length ? list[shape % list.length] : shape;
  };
  return api;
})();
// the hill editor imports these scripts as modules: they find each other on globalThis
globalThis.PolyCore = PolyCore;

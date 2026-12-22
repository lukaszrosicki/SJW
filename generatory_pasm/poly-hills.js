// SPDX-License-Identifier: GPL-3.0-or-later
// Near hills, lakes and a town behind the jump in the low poly style. A hill is drawn the way the slopes are (a line through points,
// rows of facets under it, trees, stones and rock humps placed by hand, a brush that recolours facets); a lake is a faceted water
// surface. Needs poly-core.js and poly-mountains.js (its palettes and the town) loaded first.
// Classic script (works from file://). Deterministic: same options => same SVG. No Math.random, no Date.
// All sizes are in layer pixels, i.e. the game's view units (the view is 320 wide).
'use strict';
const PolyHills = (() => {
  const { rng, blend, tone, lit, makeSprite } = PolyCore;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const mix = (a, b, t) => a + (b - a) * t;
  const f = (n) => +n.toFixed(1);
  const hash = (a, b) => Math.floor(rng((a ^ Math.imul(b + 1, 0x9e3779b9)) >>> 0)() * 4294967296);
  const path = (pts) => 'M' + pts.map((p) => f(p.x) + ' ' + f(p.y)).join('L') + 'Z';
  const face = (pts, fill) => `<path d="${path(pts)}" fill="${fill}" stroke="${fill}" stroke-width=".5" stroke-linejoin="round"/>`;

  // ---- palettes ----
  /** what a hill (or the ground of a lake bank) can be covered with, and the ramps the trees and the stones are taken from */
  const COVERS = [
    ['snow', 'śnieg'], ['meadow', 'łąka'], ['field', 'pola'], ['conifer', 'las iglasty'], ['broadleaf', 'las liściasty'], ['dwarf', 'kosodrzewina'],
    ['scree', 'piargi'], ['rock', 'skała'], ['rock2', 'skała ciepła'], ['dolomite', 'dolomit'], ['volcanic', 'skała wulkaniczna'], ['firn', 'firn'],
  ];
  const TREE_RAMPS = [['conifer', 'iglaste'], ['forest', 'las'], ['forest2', 'las jasny'], ['dwarf', 'kosodrzewina'], ['broadleaf', 'liściaste']];
  const ROCK_RAMPS = [['rock', 'skała'], ['rock2', 'ciepła'], ['dolomite', 'dolomit'], ['volcanic', 'wulkaniczna'], ['scree', 'piargi']];
  /** the ramps a lake can be tinted with */
  const WATERS = [['water', 'woda'], ['firn', 'lód (firn)'], ['conifer', 'ciemna zieleń'], ['rock', 'stalowa'], ['meadow', 'szmaragdowa']];
  const SHORES = [['snow', 'śnieg'], ['meadow', 'trawa'], ['rock', 'skała'], ['scree', 'piargi']];

  /** the summer file of a layer: the style's summer tones, or the built-in summer palette */
  const summerOf = (o) => tonesOf(o).cover === 'green' || o.palette === 'summer';
  /** a material as it is in the season: snow melts to meadow in summer (eternal snow is 'firn' and stays) */
  const melted = (o, name) => (name === 'snow' && summerOf(o) ? 'meadow' : name);
  /** the cover of a hill (`key` = 'cover' or 'under') in the season; `coverSummer` / `underSummer` = '' means: the same, melted */
  const coverOf = (o, key) => (summerOf(o) && o[key + 'Summer']) || (o[key] ? melted(o, o[key]) : o[key]);

  /** the tones a hill draws from: the palette id of PolyMountains.tones, or tones made by a style */
  const tonesOf = (o) => (o.palette && typeof o.palette === 'object' ? o.palette : PolyMountains.tones[o.palette] || PolyMountains.tones['winter-day']);

  /** one ramp (shadow to light) of a palette by name; palettes without belts take their base ramps */
  function ramp(pal, id) {
    const b = pal.belts;
    switch (id) {
      case 'snow': return pal.snow;
      case 'meadow': return b?.meadow ?? pal.green;
      case 'field': return b?.field ?? pal.field;
      case 'conifer': return b?.conifer ?? pal.wood;
      case 'broadleaf': return b?.broadleaf ?? pal.green;
      case 'dwarf': return b?.dwarf ?? pal.wood;
      case 'scree': return b?.scree ?? pal.rock;
      case 'rock': return b?.rock ?? pal.rock;
      case 'rock2': return b?.rock2 ?? pal.rock;
      case 'dolomite': return b?.dolomite ?? pal.rock;
      case 'volcanic': return b?.volcanic ?? pal.rock;
      case 'firn': return b?.firn ?? pal.snow;
      case 'forest': return b?.forest ?? pal.wood;
      case 'forest2': return b?.forest2 ?? pal.wood;
      case 'water': return pal.water;
      default: return pal.rock;
    }
  }
  /** the ramp of a tree: with the snow of the season on it, or without */
  function treeRamp(pal, id, snowy) {
    const b = pal.belts;
    const own = snowy ? b?.[id] : b?.bare?.[id];
    return own ?? (snowy ? ramp(pal, id) : (b?.bare?.conifer ?? pal.core?.needle ?? pal.wood));
  }

  // ---- lines ----
  /** a natural cubic spline through points sorted by x; flat beyond the ends */
  function spline(pts) {
    const n = pts.length;
    if (n < 2) return () => pts[0]?.y ?? 0;
    const x = pts.map((p) => p.x), y = pts.map((p) => p.y), m = Array(n).fill(0);
    const c = Array(n).fill(0), d = Array(n).fill(0);
    for (let i = 1; i < n - 1; i++) {
      const h0 = x[i] - x[i - 1], h1 = x[i + 1] - x[i], den = 2 * (h0 + h1) - h0 * c[i - 1];
      c[i] = h1 / den;
      d[i] = (6 * ((y[i + 1] - y[i]) / h1 - (y[i] - y[i - 1]) / h0) - h0 * d[i - 1]) / den;
    }
    for (let i = n - 2; i > 0; i--) m[i] = d[i] - c[i] * m[i + 1];
    return (px) => {
      if (px <= x[0]) return y[0];
      if (px >= x[n - 1]) return y[n - 1];
      let lo = 0, hi = n - 1;
      while (hi - lo > 1) { const k = (lo + hi) >> 1; if (x[k] <= px) lo = k; else hi = k; }
      const h = x[hi] - x[lo], a = (x[hi] - px) / h, b = (px - x[lo]) / h;
      return a * y[lo] + b * y[hi] + ((a ** 3 - a) * m[lo] + (b ** 3 - b) * m[hi]) * h * h / 6;
    };
  }
  /** y of a polyline at x */
  function along(p, x) {
    if (x <= p[0].x) return p[0].y;
    if (x >= p[p.length - 1].x) return p[p.length - 1].y;
    let lo = 0, hi = p.length - 1;
    while (hi - lo > 1) { const k = (lo + hi) >> 1; if (p[k].x <= x) lo = k; else hi = k; }
    const t = (x - p[lo].x) / ((p[hi].x - p[lo].x) || 1);
    return mix(p[lo].y, p[hi].y, t);
  }

  /** the points of a hill in layer pixels, with the offset and the tilt of the layer put in */
  function anchors(o, w) {
    const src = o.points?.length ? o.points : [{ x: 0, y: 30 }, { x: 1, y: 30 }];
    // `scale` stretches the relief (the deviations from the mean height of the line), 1 = as drawn
    const mean = src.reduce((s, p) => s + p.y, 0) / src.length, k = o.scale ?? 1;
    const a = src
      .map((p) => ({ x: clamp(p.x, 0, 1) * w, y: o.horizon + mean + (p.y - mean) * k + (o.offset || 0) + (o.tilt || 0) * (clamp(p.x, 0, 1) - 0.5) }))
      .sort((p, q) => p.x - q.x);
    return a.length < 2 ? [{ x: 0, y: a[0].y }, { x: w, y: a[0].y }] : a;
  }

  /** the ridge of a hill: its line with irregular vertices, and shoulders down to the floor where the line stops short of the layer's edges */
  function ridgeOf(o, w, h) {
    const cell = cellOf(o), a = anchors(o, w), at = spline(a);
    // a hill without its own foot runs to both edges of the layer (the line stays level beyond its end points)
    const x0 = o.foot != null ? a[0].x : 0, x1 = o.foot != null ? a[a.length - 1].x : w, len = x1 - x0;
    const floor = floorOf(o, h), irr = (o.irregularity ?? 0.6) * (1 - 0.6 * (o.smooth || 0)), r = rng(hash(o.seed, 17));
    const n = Math.max(4, Math.round(len / (cell * 1.5))), pts = [];
    for (let i = 0; i <= n; i++) {
      const x = i === 0 ? x0 : i === n ? x1 : x0 + len / n * (i + (r() - 0.5) * 0.8 * irr);
      pts.push({ x, y: at(x) });
    }
    const shoulder = (p, dir) => {
      const d = floor - p.y;
      return d <= 4 ? [] : [{ x: p.x + dir * d * 0.3, y: p.y + d * 0.22 }, { x: p.x + dir * d * 0.55, y: p.y + d * 0.55 }, { x: p.x + dir * d * 0.7, y: floor }];
    };
    if (x0 > w * 0.005) pts.unshift(...shoulder(pts[0], -1).reverse());
    if (x1 < w * 0.995) pts.push(...shoulder(pts[pts.length - 1], 1));
    return { ridge: pts, floor, at };
  }
  const cellOf = (o) => Math.max(3, (o.plane ?? 12) * (1 - 0.35 * (o.smooth || 0)));
  const floorOf = (o, h) => (o.foot != null ? o.horizon + o.foot : h + 6);

  /** a row of vertices `depth` below a top line, spaced irregularly */
  function rowBelow(base, x0, x1, depth, step, wobble, r, irr, floor) {
    const pts = [];
    let x = x0;
    for (;;) {
      pts.push({ x, y: Math.min(floor, base(x) + depth * (1 + (r() - 0.5) * irr * wobble)) });
      if (x >= x1) return pts;
      x = Math.min(x1, x + step * (1 + irr * (r() * 1.4 - 0.6)));
      if (x1 - x < step * 0.4) x = x1;
    }
  }
  /** triangles between two rows; the uneven advance gives different sizes and angles */
  function zipper(A, B, r, reach) {
    const out = [];
    let i = 0, j = 0;
    while (i < A.length - 1 || j < B.length - 1) {
      const top = j >= B.length - 1 || (i < A.length - 1 && A[i + 1].x + (r() - 0.5) * reach < B[j + 1].x);
      out.push(top ? [A[i], A[i + 1], B[j]] : [A[i], B[j + 1], B[j]]);
      if (top) i++; else j++;
    }
    return out;
  }
  function inTriangle(p, [a, b, c]) {
    const side = (u, v) => (p.x - v.x) * (u.y - v.y) - (u.x - v.x) * (p.y - v.y);
    const x = side(a, b), y = side(b, c), z = side(c, a);
    return !((x < 0 || y < 0 || z < 0) && (x > 0 || y > 0 || z > 0));
  }

  // ---- sprites ----
  const spriteCache = new Map();
  function sprite(kind, opt) {
    const key = kind + JSON.stringify([opt.shape, opt.seed, opt.height, opt.aspect, opt.light, opt.tint, opt.tintAmount, opt.snow, opt.palette.needle, opt.palette.rock, opt.palette.haze]);
    let s = spriteCache.get(key);
    if (!s) {
      if (spriteCache.size > 3000) spriteCache.clear();
      s = makeSprite(kind, opt);
      spriteCache.set(key, s);
    }
    return s;
  }

  /**
   * The needle ramp of one tree. `look`: 'contrast' (the rows alternate light and dark), 'fade' (dark in front, washed out behind)
   * or 'mix' (every tree of its own tone); several ramps give several greens in one wood. A slice of the ramp, so that neighbours differ.
   */
  function needleOf(o, pal, row, rows, r) {
    const names = o.treeRamps?.length ? o.treeRamps : ['conifer'];
    const base = treeRamp(pal, names[Math.floor(r() * names.length)], o.treeSnow !== false);
    const n = base.length, k = Math.max(3, Math.round(n * 0.45));
    const front = rows > 1 ? row / (rows - 1) : 1;
    const jitter = (r() - 0.5) * 0.3;
    const look = o.rowStyle ?? 'contrast';
    const centre = look === 'mix' ? r() : look === 'fade' ? 0.22 + jitter * 0.6 : (row % 2 ? 0.8 : 0.2) + jitter;
    const start = Math.round(clamp(centre, 0, 1) * (n - k));
    return { needle: base.slice(start, start + k), wash: look === 'fade' ? (1 - front) * (o.fade ?? 0.5) : 0 };
  }

  /** x ranges as sorted, merged [a, z] fractions */
  function merged(zones) {
    const a = (zones ?? []).map(([l, r]) => [clamp(Math.min(l, r), 0, 1), clamp(Math.max(l, r), 0, 1)]).filter((z) => z[1] - z[0] > 0.001).sort((p, q) => p[0] - q[0]);
    const out = [];
    for (const z of a) { if (out.length && z[0] <= out[out.length - 1][1]) out[out.length - 1][1] = Math.max(out[out.length - 1][1], z[1]); else out.push([...z]); }
    return out;
  }

  /** the positions of the trees or the stones of a hill, back to front */
  function placed(o, kind, ridge, w, h, floor) {
    const tree = kind === 'tree', s = o[tree ? 'trees' : 'rocks'];
    if (!s?.density) return [];
    const lo = Math.min(s.min, s.max), hi = Math.max(s.min, s.max), out = [];
    const x0 = ridge[0].x, x1 = ridge[ridge.length - 1].x;
    for (const [a, z] of merged(s.zones)) {
      const r = rng(hash(o.seed, (tree ? 1001 : 3001) + Math.round(a * 10000)));
      const n = Math.max(1, Math.round((z - a) * s.density)), rows = tree ? Math.max(1, Math.round(s.rows || 1)) : 1, cluster = tree ? (s.cluster || 0) / 100 : 0;
      const count = Math.max(1, Math.round(n / 6)), groups = Array.from({ length: count }, (_, i) => (i + 0.2 + 0.6 * r()) / count);
      for (let j = 0; j < n; j++) {
        const even = (j + 0.5 + (r() - 0.5) * 0.6) / n, g = groups[Math.floor(r() * count)], near = clamp(g + (r() + r() - 1) * 0.35 / count, 0, 1);
        const x = w * mix(a, z, mix(even, near, cluster)), row = j % rows, front = rows > 1 ? row / (rows - 1) : 1;
        let size = mix(lo, hi, r() ** (tree ? 1.6 : 1)), aspect, shape = 0;
        if (tree) {
          size *= (1 + (r() - 0.5) * (s.spread ?? 25) / 100 * 2) * (0.78 + 0.22 * front);
          aspect = 1.05 + r() * 0.22;
          shape = [0, 2, 3, 0, 1, 4][Math.floor(r() * 6)];
        } else { aspect = 0.9 + r() * 0.25; shape = Math.floor(r() * 5); }
        const y = along(ridge, x) + size * (s.sink ?? 18) / 100 - (tree ? (s.rowGap ?? 2) * (1 - front) : 0);
        const seed = Math.floor(r() * 1e9), look = tree ? needleOf(o, tonesOf(o), row, rows, r) : null;
        if (x < x0 || x > x1 || y - size > floor) continue;
        out.push({ x, y, size, aspect, shape, seed, row, look });
      }
    }
    return out.sort((p, q) => p.row - q.row || p.y - q.y);
  }

  function natureMarkup(o, kind, ridge, w, h, floor, veil, id) {
    const tree = kind === 'tree', list = placed(o, kind, ridge, w, h, floor);
    if (!list.length) return '';
    const pal = tonesOf(o), core = pal.core ?? PolyCore.palettes[typeof o.palette === 'string' ? o.palette : 'winter-day'] ?? PolyCore.palettes['winter-day'];
    const stoneRamp = ramp(pal, o.rocks?.ramp || 'rock');
    return `<g id="${id}-${kind}s">` + list.map((q) => {
      const wash = tree ? Math.max(q.look.wash, o.haze || 0) : o.haze || 0;
      const palette = tree ? { ...core, needle: q.look.needle } : { ...core, rock: stoneRamp };
      const s = sprite(tree ? 'fir' : 'rock', { shape: PolyCore.shapeOf(tree ? 'fir' : 'rock', q.shape), seed: q.seed, palette, light: o.light, height: q.size, aspect: q.aspect, snow: tree || summerOf(o) ? 0 : (o.rocks?.snow || 0) / 100, bury: false, tint: pal.haze, tintAmount: wash });
      return `<g transform="translate(${f(q.x)} ${f(q.y)})">${s.body}</g>`;
    }).join('') + '</g>';
  }

  /** a wide faceted rock showing through the cover: a hump that follows the ridge */
  function outcrops(o, ridge, w, veil) {
    const s = o.outcrops;
    if (!s?.zones?.length) return '';
    const pal = tonesOf(o), stone = ramp(pal, o.rocks?.ramp || 'rock'), right = lit(o.light, 1, 0.6), left = lit(o.light, -1, 0.6);
    let out = '';
    s.zones.forEach(([p, q], k) => {
      const r = rng(hash(o.seed, 5003 + k * 131)), x0 = Math.min(p, q) * w, len = Math.abs(q - p) * w, tall = s.height || 8;
      const at = (u, d) => ({ x: x0 + len * u, y: along(ridge, x0 + len * u) + 1.5 + tall * d });
      const t = (v) => veil(tone(stone, clamp(v, 0, 1)));
      const l = at(0, 0.75), pk = at(0.3 + r() * 0.12, 0), qq = at(0.6 + r() * 0.1, 0.12 + r() * 0.1), e = at(1, 0.8), m = at(0.42 + r() * 0.1, 1.15), n = at(0.72, 1.2), sh = at(0.12, 1.05);
      out += face([l, pk, sh], t(left * 0.8)) + face([pk, m, sh], t(0.18)) + face([pk, qq, m], t(left * 0.55 + 0.1)) + face([qq, n, m], t(0.3)) + face([qq, e, n], t(right * 0.8 + 0.2));
    });
    return out;
  }

  // ---- a hill ----
  /**
   * One hill layer.
   * @param o seed, id, palette, light, contrast 0.2..1.6, irregularity 0..1, smooth 0..1 (rounder, calmer facets), plane (facet size px),
   *          horizon (row of the layer), points [{x 0..1 of the width, y px below the horizon}], offset, tilt (px), foot (px below the
   *          horizon where a hill with its own foot ends, or null = the layer's bottom), cover and under (names of COVERS), band (px of
   *          the cover above `under`), haze 0..1, trees {zones, density, min, max, rows, sink, rowGap, spread, cluster}, treeRamps, rowStyle, fade, treeSnow,
   *          rocks {zones, density, min, max, sink, snow, ramp}, outcrops {zones, height}, paint [{x 0..1, y px below horizon, r px, m cover or 'erase'}]
   */
  function hill(o, w, h) {
    const pal = tonesOf(o), veil = (c) => blend(c, pal.haze, o.haze || 0);
    const { ridge, floor } = ridgeOf(o, w, h), on = (x) => along(ridge, x), x0 = ridge[0].x, x1 = ridge[ridge.length - 1].x;
    const r = rng(hash(o.seed, 29)), cell = cellOf(o), smooth = o.smooth || 0, irr = (o.irregularity ?? 0.6) * (1 - 0.6 * smooth);
    const c = (o.contrast ?? 1) * (1 - 0.65 * smooth), reach = irr * cell * 1.5;
    const coverName = coverOf(o, 'cover') || melted(o, 'snow'), underName = coverOf(o, 'under');
    const cover = ramp(pal, coverName), under = underName && underName !== coverName ? ramp(pal, underName) : null;
    const paint = (o.paint ?? []).map((q) => ({ x: q.x * w, y: o.horizon + q.y, r: q.r, m: q.m }));
    const material = (t) => {
      const cx = (t[0].x + t[1].x + t[2].x) / 3, cy = (t[0].y + t[1].y + t[2].y) / 3;
      let m = null;
      for (const q of paint) if (Math.hypot(cx - q.x, cy - q.y) < q.r || inTriangle(q, t)) m = q.m === 'erase' ? null : q.m;
      return m;
    };
    // `pos` 0 (deep) .. 1 (crest): the facet's place in the ramp; a brushed facet keeps its shading and takes the brush's ramp
    const facet = (t, rp, pos) => {
      const m = material(t);
      return face(t, veil(m ? tone(ramp(pal, melted(o, m)), 0.1 + pos * 0.8) : tone(rp, pos)));
    };
    // extra vertices on the ridge give the bright band its own facets
    const top = [];
    for (let i = 0; i < ridge.length - 1; i++) {
      const a = ridge[i], z = ridge[i + 1], m = Math.max(1, Math.round((z.x - a.x) / (cell * 1.1)));
      for (let j = 0; j < m; j++) { const t = j ? (j + (r() - 0.5) * 0.7) / m : 0; top.push({ x: mix(a.x, z.x, t), y: mix(a.y, z.y, t) }); }
    }
    top.push(ridge[ridge.length - 1]);
    const crest = rowBelow(on, x0, x1, cell * 0.46, cell * 1.5, 1.7, r, irr, floor);
    const body = rowBelow(on, x0, x1, cell * 1.7, cell * 2.9, 0.9, r, irr, floor);
    const bottom = [];
    for (let k = 0, m = Math.max(1, Math.round((x1 - x0) / (cell * 2.9))); k <= m; k++) bottom.push({ x: mix(x0, x1, k / m) + (k && k < m ? (r() - 0.5) * cell * irr : 0), y: floor });
    const band = under ? rowBelow(on, x0, x1, Math.max(o.band || 0, cell * 2.4), cell * 2.9, 0.9, r, irr, floor) : null;
    let surface = `<path d="${path([...ridge, { x: x1, y: floor }, { x: x0, y: floor }])}" fill="${veil(cover[Math.min(1, cover.length - 1)])}"/>`;
    // the crest: lit and shaded planes in turn
    for (const t of zipper(top, crest, r, reach * 0.6)) {
      const shaded = r() < 0.42, pos = mix(shaded ? mix(0.9, 0.64, c * (0.5 + r() * 0.5)) : mix(0.93, 1, r()), 0.88, smooth * 0.7);
      surface += facet(t, cover, pos);
    }
    const rows = [[crest, body, cover, 1.35, 1.0], ...(band ? [[body, band, cover, 0.9, 1.0], [band, bottom, under, 1.3, 1.1]] : [[body, bottom, cover, 0.6, 1.1]])];
    for (const [A, B, rp, level, spread] of rows) {
      for (const t of zipper(A, B, r, reach)) {
        const l = lit(o.light, r() * 2 - 1, 0.75) - 0.5;
        surface += facet(t, rp, clamp((level + (l * 1.4 + (r() - 0.5)) * spread * c * 1.6) / 3, 0, 1));
      }
    }
    const id = o.id;
    const frame = `<clipPath id="${id}-shape"><path d="${path([...ridge, { x: x1, y: floor }, { x: x0, y: floor }])}"/></clipPath>`;
    return `<defs>${frame}</defs>` + natureMarkup(o, 'tree', ridge, w, h, floor, veil, id) + natureMarkup(o, 'rock', ridge, w, h, floor, veil, id) +
      `<g clip-path="url(#${id}-shape)">${surface}${outcrops(o, ridge, w, veil)}</g>`;
  }

  // ---- a forest tied to a hill ----
  /**
   * Rows of trees below the line of a hill, the lower rows in front. `o.host` = the options of that hill; `o`: drop (px of the
   * first row under the line), rows, rowStep (px), density (per row, over the whole width), min, max, spread, cluster (%),
   * zones (x), treeRamps, rowStyle, fade, treeSnow, haze.
   */
  function forest(o, w, h) {
    if (!o.host) return '';
    const pal = tonesOf(o), { ridge } = ridgeOf({ ...o.host, horizon: o.horizon }, w, h);
    const x0 = ridge[0].x, x1 = ridge[ridge.length - 1].x;
    const core = pal.core ?? PolyCore.palettes[typeof o.palette === 'string' ? o.palette : 'winter-day'] ?? PolyCore.palettes['winter-day'];
    const rows = Math.max(1, Math.round(o.rows ?? 5)), lo = Math.min(o.min, o.max), hi = Math.max(o.min, o.max), cluster = (o.cluster || 0) / 100;
    let out = '';
    for (let row = 0; row < rows; row++) {
      const list = [];
      for (const [a, z] of merged(o.zones)) {
        const r = rng(hash(o.seed, 7001 + row * 977 + Math.round(a * 10000)));
        const n = Math.max(1, Math.round((z - a) * o.density)), count = Math.max(1, Math.round(n / 6));
        const groups = Array.from({ length: count }, (_, i) => (i + 0.2 + 0.6 * r()) / count);
        for (let j = 0; j < n; j++) {
          const even = (j + 0.5 + (r() - 0.5) * 0.8) / n, g = groups[Math.floor(r() * count)], near = clamp(g + (r() + r() - 1) * 0.35 / count, 0, 1);
          const x = w * mix(a, z, mix(even, near, cluster));
          const size = mix(lo, hi, r() ** 1.6) * (1 + (r() - 0.5) * (o.spread ?? 30) / 100 * 2);
          const y = along(ridge, x) + (o.drop ?? 10) + row * (o.rowStep ?? 8) + (r() - 0.5) * (o.rowStep ?? 8) * 0.6;
          const seed = Math.floor(r() * 1e9), aspect = 1.05 + r() * 0.22, shape = [0, 2, 3, 0, 1, 4][Math.floor(r() * 6)];
          const look = needleOf(o, pal, row, rows, r);
          if (x >= x0 && x <= x1 && y - size < h) list.push({ x, y, size, seed, aspect, shape, look });
        }
      }
      out += list.sort((p, q) => p.y - q.y).map((q) => {
        const s = sprite('fir', { shape: PolyCore.shapeOf('fir', q.shape), seed: q.seed, palette: { ...core, needle: q.look.needle }, light: o.light, height: q.size, aspect: q.aspect, snow: 0, bury: false, tint: pal.haze, tintAmount: Math.max(q.look.wash, o.haze || 0) });
        return `<g transform="translate(${f(q.x)} ${f(q.y)})">${s.body}</g>`;
      }).join('');
    }
    return out;
  }

  // ---- a lake ----
  const LAKE_POINTS = [{ x: 0.15, y: 6 }, { x: 0.3, y: 30 }, { x: 0.5, y: 40 }, { x: 0.7, y: 30 }, { x: 0.85, y: 6 }];
  /**
   * The outline of a lake: a nearly level far shore at `level` and a near shore through `points` ({x 0..1 of the width, y px of depth below
   * the level}, edited like the line of a slope); a lake whose points reach an edge of the layer runs out of it.
   */
  function lakeShape(o, q, w) {
    const r = rng(hash(o.seed, 11 + q.seed));
    const pts = (q.points?.length >= 2 ? q.points : LAKE_POINTS).slice().sort((p, z) => p.x - z.x);
    const x0 = pts[0].x * w, x1 = pts[pts.length - 1].x * w, full0 = pts[0].x <= 0.002, full1 = pts[pts.length - 1].x >= 0.998;
    const a = full0 ? -20 : x0, b = full1 ? w + 20 : x1, at = spline(pts.map((p) => ({ x: p.x * w, y: p.y })));
    const y = o.horizon + q.level, k = q.stretch ?? 1, cell = q.plane ?? cellOf(o);
    const n = Math.max(5, Math.round((b - a) / (cell * 2.2))), jitter = (1 - clamp(q.flat ?? 0.9, 0, 1)) * 3;
    const top = [], low = [];
    for (let i = 0; i <= n; i++) {
      const u = i / n, x = mix(a, b, u) + (i && i < n ? (r() - 0.5) * (b - a) / n * 0.5 : 0);
      const depth = Math.max(1, at(clamp(x, x0, x1)) * k), end = (i === 0 && !full0) || (i === n && !full1);
      top.push({ x, y: end ? y + depth * 0.2 : y + (r() - 0.5) * jitter });
      low.push({ x, y: y + depth * (end ? 0.8 : 0.96 + r() * 0.08) });
    }
    return { top, low, a, b, y, cell, outline: [...top, ...low.slice().reverse()] };
  }

  /**
   * The place of a point (0..1 of the lake's box) in the gradient: linear (one direction), bi (mirrored from the middle), ellipse (from a centre
   * outwards, `gasp` widens it), conic (around a centre, from the angle). `ginv` flips light and dark.
   */
  function gradientAt(q, x, y, dx, dy, ang) {
    const kind = q.gradient || 'linear', gx = q.gx ?? 0.5, gy = q.gy ?? 0.5, asp = Math.max(0.2, q.gasp ?? 1);
    let s;
    if (kind === 'bi') s = Math.abs((x - 0.5) * dx + (y - 0.5) * dy) * 2;
    else if (kind === 'ellipse') s = Math.hypot((x - gx) / 0.5 / asp, (y - gy) / 0.5);
    else if (kind === 'conic') { const f = ((Math.atan2(y - gy, (x - gx) / asp) - ang) / (2 * Math.PI) % 1 + 1) % 1; s = Math.abs(f * 2 - 1); }
    else s = 0.5 + (x - 0.5) * dx + (y - 0.5) * dy;
    s = clamp(s, 0, 1);
    return q.ginv ? 1 - s : s;
  }

  /**
   * One lake layer: faceted water, no reflections; the facets go from light to dark in one direction. @param o seed, id, palette, light,
   *   contrast, smooth, plane, horizon, haze, lake {level (px below the horizon), points, stretch (depth ×), flat 0..1 (the far shore),
   *   plane (facet px, the scene's when missing), angle (deg, 90 = light far shore, dark near one), gradient linear|bi|ellipse|conic, gx, gy (centre 0..1), gasp (width ×), ginv, shine 0..1, ramp, tint, tintAmount, shore, seed}
   */
  function water(o, w, h) {
    const pal = tonesOf(o), q = o.lake, veil = (c) => blend(c, pal.haze, o.haze || 0);
    const shape = lakeShape(o, q, w), r = rng(hash(o.seed, 77 + q.seed)), smooth = o.smooth || 0, cell = shape.cell;
    const c = (o.contrast ?? 1) * (1 - 0.6 * smooth);
    let base = ramp(pal, q.ramp || 'water');
    if (q.tint && q.tint !== 'none' && q.tintAmount > 0) {
      const other = ramp(pal, q.tint);
      base = base.map((col, i) => blend(col, other[Math.round(i / (base.length - 1 || 1) * (other.length - 1))], q.tintAmount));
    }
    const shore = ramp(pal, melted(o, q.shore || 'snow'));
    const n = shape.top.length - 1, deepest = Math.max(...shape.low.map((p) => p.y)) - shape.y, m = clamp(Math.round(deepest / (cell * 1.1)), 2, 48);
    const ang = (q.angle ?? 90) * Math.PI / 180, dx = Math.cos(ang), dy = Math.sin(ang);
    // the bank under and around the water
    let out = face(shape.outline.map((p, i) => ({ x: p.x, y: i <= n ? p.y - 1.8 : p.y + 2.2 })), veil(tone(shore, 0.8)));
    const grid = [];
    for (let j = 0; j <= m; j++) {
      grid.push(shape.top.map((t, i) => {
        const l = shape.low[i], v = j / m, edge = i === 0 || i === n;
        const p = { x: mix(t.x, l.x, v), y: mix(t.y, l.y, v) };
        if (j && j < m && !edge) { p.x += (r() - 0.5) * cell * 0.6 * (1 - smooth * 0.6); p.y += (r() - 0.5) * (l.y - t.y) / m * 0.5 * (1 - smooth * 0.6); }
        return p;
      }));
    }
    for (let j = 0; j < m; j++) {
      for (let i = 0; i < n; i++) {
        const A = grid[j][i], B = grid[j][i + 1], C = grid[j + 1][i], D = grid[j + 1][i + 1];
        const tris = r() < 0.5 ? [[A, B, C], [B, D, C]] : [[A, B, D], [A, D, C]];
        for (const t of tris) {
          const cx = (t[0].x + t[1].x + t[2].x) / 3, cy = (t[0].y + t[1].y + t[2].y) / 3;
          const u = (cx - shape.a) / (shape.b - shape.a || 1) - 0.5, v = (cy - shape.y) / (deepest || 1) - 0.5;
          // the position along the chosen gradient, 0 (light) .. 1 (dark); the facets only wobble around it
          const t01 = gradientAt(q, u + 0.5, v + 0.5, dx, dy, ang);
          let pos = mix(0.8, 0.18, t01) + (r() - 0.5) * 0.3 * c;
          if (r() < (q.shine ?? 0.5) * 0.12) pos += 0.14;
          out += face(t, veil(tone(base, clamp(pos, 0, 1))));
        }
      }
    }
    return out;
  }

  /** one layer of any type */
  function layer(o, w, h) {
    if (o.type === 'lake') return water(o, w, h);
    if (o.type === 'town') return PolyMountains.valley(o, w, h);
    if (o.type === 'forest') return forest(o, w, h);
    return hill(o, w, h);
  }

  return { COVERS, TREE_RAMPS, ROCK_RAMPS, WATERS, SHORES, ramp, tonesOf, needleOf, spline, hill, forest, water, layer, anchors, ridgeOf, lakeShape };
})();
globalThis.PolyHills = PolyHills;

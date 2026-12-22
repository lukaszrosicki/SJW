// SPDX-License-Identifier: GPL-3.0-or-later
// Distant mountains in the low poly style: ranges, forest, lake or fjord, town. Needs poly-core.js loaded first.
// Classic script (works from file://). Deterministic: same options => same SVG. No Math.random, no Date.
// All sizes are in layer pixels, i.e. the game's view units (the view is 320 wide).
'use strict';
const PolyMountains = (() => {
  const { rng, blend, tone, lit, palettes, makeSprite } = PolyCore;
  const f = (n) => +n.toFixed(1);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const mix = (a, b, t) => a + (b - a) * t;
  const hash = (a, b) => Math.floor(rng((a ^ Math.imul(b + 1, 0x9e3779b9)) >>> 0)() * 4294967296);

  // Every ramp goes from shadow to light.
  const tones = {
    'winter-day': {
      haze: '#2f95e6',
      rock: ['#1763c0', '#2179d3', '#3a93e4', '#6ab4f2'],
      snow: ['#8cc0f4', '#b4d8fb', '#dceefe', '#ffffff'],
      wood: ['#0a3f6e', '#0e5080', '#146292', '#1f78a6'],
      green: ['#1c5c7c', '#28707e', '#3a8a80', '#56a68a'],
      water: ['#0f62b8', '#1a7ad0', '#3398e4', '#8fd0f8'],
      field: ['#6cadec', '#8ec4f4', '#bcdefb', '#eef8ff'],
    },
    fjord: {
      haze: '#2a8ee2',
      rock: ['#1c569f', '#2a6cb6', '#4286cc', '#74aee4'],
      snow: ['#93bdee', '#bcd8f8', '#e0eefd', '#ffffff'],
      wood: ['#104a5c', '#17605c', '#22785a', '#37925a'],
      green: ['#20644e', '#378048', '#5a9c38', '#8abc34'],
      water: ['#0c59ae', '#1470c8', '#2890e0', '#7ccaf6'],
      field: ['#4c7a50', '#699a40', '#8cb838', '#b4d440'],
    },
    dusk: {
      haze: '#6a5b9c',
      rock: ['#2c2f66', '#3f3f7c', '#5c5090', '#8a6a9c'],
      snow: ['#6e6aa8', '#9a88bc', '#d0a8c0', '#ffd8c8'],
      wood: ['#171d44', '#222a52', '#323a60', '#4a4870'],
      green: ['#283050', '#384058', '#4e5260', '#706668'],
      water: ['#2e3374', '#454488', '#6a5898', '#e0a0a8'],
      field: ['#5c5c96', '#7872a8', '#a290b8', '#e0c0cc'],
    },
    overcast: {
      haze: '#8da2b8',
      rock: ['#4c617c', '#5f748e', '#778ba2', '#98aabc'],
      snow: ['#a4b4c6', '#bcc9d6', '#d4dde6', '#ecf1f5'],
      wood: ['#2a4452', '#37535e', '#47646a', '#5c787a'],
      green: ['#3e5a58', '#516c5c', '#668060', '#809468'],
      water: ['#4e6a88', '#627e9a', '#7c96ae', '#b4c8d6'],
      field: ['#98aabe', '#aebdce', '#c8d4de', '#e6ecf1'],
    },
    summer: {
      haze: '#3a92da',
      rock: ['#275a94', '#376ca4', '#5084b6', '#7ea8cc'],
      snow: ['#93bdee', '#bcd8f8', '#e0eefd', '#ffffff'],
      wood: ['#12483c', '#1c5c3a', '#2a7238', '#42883a'],
      green: ['#2c5c34', '#44782e', '#649428', '#8cb232'],
      water: ['#0c59ae', '#1470c8', '#2890e0', '#7ccaf6'],
      field: ['#4E7630', '#5F8C38', '#76A546', '#9CC25E'],
    },
  };

  const cliffs = {
    'winter-day': ['#2f4a72', '#456090', '#627aa4', '#8ba0c0'], fjord: ['#36507e', '#4e689a', '#6d82aa', '#9aaac6'],
    dusk: ['#252950', '#3a3a66', '#5a4f7a', '#9a7686'], overcast: ['#414d60', '#55627a', '#6e7a8c', '#909aa8'], summer: ['#36507e', '#4e689a', '#6d82aa', '#9aaac6'],
  };
  for (const key of Object.keys(tones)) tones[key].cliff = cliffs[key];

  // ---- shapes ----
  const path = (pts) => 'M' + pts.map((p) => f(p[0]) + ' ' + f(p[1])).join('L') + 'Z';
  const face = (pts, fill) => `<path d="${path(pts)}" fill="${fill}" stroke="${fill}" stroke-width=".5" stroke-linejoin="round"/>`;

  /** the fragments of a plan as spans of its width; the outer ones run on beyond the layer */
  function spans(o, width) {
    const list = o.sections && o.sections.length ? o.sections : [{ end: 100 }];
    let from = 0;
    return list.map((q, i) => {
      const last = i === list.length - 1;
      const s = { ...o, ...q, i, from: i ? from / 100 * width : -1e5, to: last ? 1e5 : q.end / 100 * width, a: from / 100 * width, b: (last ? 100 : q.end) / 100 * width };
      from = q.end;
      return s;
    });
  }

  /**
   * Skylines of a range, one per unbroken run of fragments (a fragment marked as a gap has no mountains): summits, breaks on
   * the flanks and saddles, left to right. Every fragment has its own density, height, tilt and passes.
   */
  function skylines(o, width) {
    const parts = spans(o, width), v = o.variation, runs = [];
    let run = null;
    for (const q of parts) {
      if (q.gap) { run = null; continue; }
      if (!run) runs.push((run = { parts: [], open: q.from < -1e4 }));
      run.parts.push(q);
    }
    return runs.map((one, n) => {
      const first = one.parts[0], last = one.parts[one.parts.length - 1];
      const openLeft = first.from < -1e4, openRight = last.to > 1e4;
      const peaks = [];
      for (const q of one.parts) {
        const gap = 320 / q.count, r = rng(hash(o.seed, 1 + q.i * 977));
        const start = q.from < -1e4 ? -gap * 2 : q.a, end = q.to > 1e4 ? width + gap * 3 : q.b;
        let big = Math.floor(r() * 3);
        for (let i = 0, x = start + gap * (0.25 + r() * 0.5); x < end; i++) {
          const p = rng(hash(o.seed, 100 + i + q.i * 1000));
          const k = (i + big) % 3 === 0 ? mix(0.9, 1.08, p()) : mix(0.5, 0.86, p());
          const t = clamp((x - q.a) / (q.b - q.a || 1), 0, 1);
          const foot = o.base - q.tilt * (t - 0.5);
          peaks.push({ i: i + q.i * 1000, x, y: foot - q.height * mix(0.8, k, v), foot, q });
          x += gap * (1 + (p() - 0.5) * v);
        }
      }
      if (!peaks.length) return [];
      const saddle = (a, b) => {
        const p = rng(hash(o.seed, 5000 + a.i));
        const low = Math.max(a.y, b.y), foot = (a.foot + b.foot) / 2;
        // a leaning massif: the saddle moves towards one summit, so every summit has a long gentle flank and a short steep one
        const lean = clamp(b.q.lean || 0, -1, 1);
        return [mix(a.x, b.x, mix(0.38 + p() * 0.24, lean > 0 ? 0.2 : 0.8, Math.abs(lean))), low + Math.max(0, foot - low) * clamp(b.q.valley / 100 * (0.6 + p() * 0.8), 0, 0.95)];
      };
      // the ends of a run next to a gap come down to the foot
      const head = peaks[0], tail = peaks[peaks.length - 1];
      const leftEnd = openLeft ? [head.x - 320 / head.q.count, o.base] : [first.a, head.foot + 4];
      const rightEnd = openRight ? [tail.x + 320 / tail.q.count, o.base] : [last.b, tail.foot + 4];
      const cols = [];
      for (let i = 0; i < peaks.length; i++) {
        const m = peaks[i];
        const left = i ? saddle(peaks[i - 1], m) : [Math.min(leftEnd[0], m.x - 6), leftEnd[1]];
        const right = i < peaks.length - 1 ? saddle(m, peaks[i + 1]) : [Math.max(rightEnd[0], m.x + 6), rightEnd[1]];
        const p = rng(hash(o.seed, 9000 + m.i));
        // a blunt summit: two points close to each other instead of a needle
        const blunt = Math.min(o.blunt * 16, (m.x - left[0]) * 0.3, (right[0] - m.x) * 0.3) * (0.5 + p());
        const drop = blunt * 0.18;
        // flat: a plateau of its own width; concave and flat together: a crater, its middle lower than the rim
        const flat = clamp(m.q.flat || 0, 0, 1), concave = clamp(m.q.concave || 0, 0, 1), wall = clamp(m.q.wall || 0, 0, 1);
        const plate = flat * 0.75 * Math.min(m.x - left[0], right[0] - m.x);
        const dip = () => m.y + plate * 0.22 * concave + (p() - 0.5) * (2 + o.rough * 8);
        const tops = plate > 3 ? [[m.x - plate, m.y + (p() - 0.5) * 2], [m.x - plate * 0.35, dip()], [m.x + plate * 0.3, dip()], [m.x + plate, m.y + (p() - 0.5) * 3]]
          : blunt > 1 ? [[m.x - blunt / 2, m.y + drop * p()], [m.x + blunt / 2, m.y + drop * p()]] : [[m.x, m.y]];
        const flank = (from, to, dir) => { // points strictly between the summit and the saddle, from the summit outwards
          const count = Math.max(1, Math.round(Math.abs(to[0] - from[0]) / (o.facet * 2.6)));
          const out = [];
          let prev = from[1];
          // a wall: one more point right under the summit, most of the height lost there
          const steps = Array.from({ length: count }, (_, k) => (k + 1 + (p() - 0.5) * 0.4) / (count + 1));
          if (wall > 0.05) steps.unshift(Math.min(0.05, steps[0] * 0.5));
          for (let k = 1; k <= steps.length; k++) {
            const t = steps[k - 1];
            const u = Math.max(t ** (1 - 0.55 * concave), wall > 0.05 ? wall * 0.6 + (1 - wall * 0.6) * t : 0);
            const y = clamp(mix(from[1], to[1], u) + (p() - 0.5) * o.rough * (to[1] - from[1]) / (count + 1), prev, Math.max(prev, to[1]));
            prev = y;
            out.push({ x: mix(from[0], to[0], t), y, side: dir, k });
          }
          return out;
        };
        if (!cols.length) cols.push({ x: left[0], y: left[1], side: 0, peak: m, k: 0, edge: openLeft ? 0 : -1 });
        const summit = tops.map(([x, y], n) => ({ x, y, side: 0, k: 0, summit: true, ridge: n === tops.length - 1 }));
        for (const c of [...flank(tops[0], left, -1).reverse(), ...summit, ...flank(tops[tops.length - 1], right, 1)]) {
          cols.push({ ...c, peak: m, half: c.x < m.x ? m.x - left[0] : right[0] - m.x });
        }
        cols.push({ x: right[0], y: right[1], side: 0, peak: m, k: 0, edge: i === peaks.length - 1 && !openRight ? 1 : 0 });
      }
      return cols;
    }).filter((c) => c.length);
  }

  /** corners of a line eased down towards their neighbours; the two ends stay */
  const eased = (pts, s) => pts.map((p, i) => (i && i < pts.length - 1 ? [p[0], mix(p[1], (pts[i - 1][1] + 2 * p[1] + pts[i + 1][1]) / 4, s)] : p));

  /** a rounded skyline (`smooth` 0..1): eased corners, then one more column between every two, on a curve through them */
  function rounded(cols, s) {
    if (!s) return cols;
    const soft = eased(cols.map((c) => [c.x, c.y]), s);
    const y = (i) => soft[clamp(i, 0, soft.length - 1)][1];
    const out = [];
    cols.forEach((c, i) => {
      out.push({ ...c, y: soft[i][1] });
      const b = cols[i + 1];
      if (!b) return;
      const curve = (9 * (y(i) + y(i + 1)) - y(i - 1) - y(i + 2)) / 16;
      const x = (c.x + b.x) / 2;
      out.push({ x, y: mix((y(i) + y(i + 1)) / 2, curve, s), side: b.side || c.side, k: b.k, peak: b.peak, half: b.half ?? c.half });
    });
    return out;
  }

  // The mesh under a skyline: every column runs down as a rib, ribs fan out from their summit.
  function mesh(o, cols, bottom) {
    return cols.map((c, i) => {
      const r = rng(hash(o.seed, 20000 + Math.round(c.x * 3) + c.peak.i * 7919));
      const rows = Math.max(2, Math.round(o.height / (o.facet * 1.8)));
      const plain = c.side === 0 && !c.summit;
      const fan = c.edge ? c.edge * 0.9 : c.summit ? (c.ridge ? 0.15 + r() * 0.35 : -r() * 0.25) : plain ? 0 : c.side * 0.5 * Math.max(0, 1 - Math.abs(c.x - c.peak.x) / (c.half || 1));
      const slant = fan + (c.edge ? 0 : (c.peak.q.lean || 0) * 0.45);
      const depth = Math.max(8, c.peak.foot - c.y);
      const nodes = [[c.x, c.y]];
      for (let j = 1; j <= rows; j++) {
        const t = clamp((j + (r() - 0.5) * o.irregularity * 0.8) / rows, 0.08, 1);
        const jitter = (r() - 0.5) * o.facet * o.irregularity * 0.7 * (1 - (o.smooth ?? 0) * 0.8);
        nodes.push([c.x + slant * depth * t + (c.edge ? 0 : jitter), c.y + depth * (j === rows ? 1 : t)]);
      }
      // below the foot: two more rows, so that a higher camera does not see long flat slabs
      for (const t of [0.35, 0.7]) nodes.push([c.x + slant * depth * (1 + t * 0.6) + (r() - 0.5) * o.facet, mix(c.y + depth, bottom, t + (r() - 0.5) * 0.2)]);
      nodes.push([c.x + slant * depth * 1.8, bottom]);
      return { ...c, index: i, nodes };
    });
  }

  // Facets between neighbouring ribs; `shade` gets the facet and gives its brightness 0..1.
  function facets(o, ribs, shade) {
    const out = [];
    for (let i = 0; i < ribs.length - 1; i++) {
      const a = ribs[i], b = ribs[i + 1];
      const r = rng(hash(o.seed, 40000 + Math.round(a.x * 3) + a.peak.i * 31));
      // which face of the massif: the side of the summit ridge this strip lies on
      const side = (a.summit && a.ridge ? 1 : b.summit && b.ridge ? -1 : a.side || b.side) || (a.x < a.peak.x ? -1 : 1);
      const rib = (a.side !== 0 ? a.k : b.k) % 2 ? 1 : -1;
      for (let j = 0; j < a.nodes.length - 1; j++) {
        const q = [a.nodes[j], b.nodes[j], b.nodes[j + 1], a.nodes[j + 1]];
        const tris = r() < 0.5 ? [[q[0], q[1], q[2]], [q[0], q[2], q[3]]] : [[q[0], q[1], q[3]], [q[1], q[2], q[3]]];
        tris.forEach((t, n) => out.push({ t, side, level: Math.min(1, j / (a.nodes.length - 3)), v: shade({ side, rib, n, j, r, turn: clamp(((a.x + b.x) / 2 - a.peak.x) / (o.facet * 3), -1, 1) }), roll: r() }));
      }
    }
    return out;
  }

  function faceLight(o) {
    const l = Math.cos(o.light * Math.PI / 180);
    const s = o.smooth ?? 0, rough = 1 - s;
    return ({ side, rib, n, j, r, turn }) => {
      // smoothed: the light turns gradually over a summit, and the facets stop differing from each other
      const main = lit(o.light, mix(side, turn, s), 0.55) - 0.5;
      const spur = rib * (l <= 0 ? -1 : 1) * 0.11 * (j > 0 ? 1 : 0.4) * rough;
      return clamp(0.5 + main * 1.05 * o.contrast + spur * o.contrast + (r() - 0.5) * 0.12 * rough + (n ? -0.03 : 0.03) * rough - Math.min(j, 5) * 0.012, 0, 1);
    };
  }

  // Lower edge of the snow: a few broad, gentle slabs per massif (no needles). `gullies` makes them uneven.
  function snowEdge(o, cols, depthOf) {
    const pts = [[cols[0].x, cols[0].y - 1.5]];
    const massifs = new Map();
    for (const c of cols) { if (!massifs.has(c.peak)) massifs.set(c.peak, []); massifs.get(c.peak).push(c); }
    const yAt = (x) => heightAt(cols, x);
    for (const [m, own] of massifs) {
      const r = rng(hash(o.seed, 60000 + m.i * 101));
      const deep = depthOf ? depthOf(m) : m.foot - m.q.height * (1 - m.q.snowLine / 100) - m.y;
      const left = own[0].x, right = own[own.length - 1].x;
      const before = left < m.x ? left : m.x - 30;
      if (deep <= 2) { pts.push([left, yAt(left) - 1.5], [right, yAt(right) - 1.5]); continue; }
      const jag = o.gullies / 100;
      // [where between the saddle and the summit, which side, how deep]
      for (const [u, side, f, wave] of [[0.62, -1, 0.72, -1], [0.3, -1, 1.05, 1], [0.02, 1, 0.62, -1], [0.26, 1, 0.8, 1], [0.6, 1, 0.34, -1]]) {
        const x = m.x + side * u * (side < 0 ? m.x - before : right - m.x) + (r() - 0.5) * 6;
        const y = m.y + deep * clamp(f + wave * jag * (0.25 + r() * 0.35) + (r() - 0.5) * 0.2, 0.15, 1.5);
        pts.push([x, y > yAt(x) + 1.5 ? y : yAt(x) - 1.5]);
      }
      pts.push([right, m.y + deep * 0.3 > yAt(right) + 1.5 ? m.y + deep * 0.3 : yAt(right) - 1.5]);
    }
    return eased(pts.sort((a, b) => a[0] - b[0]), o.smooth ?? 0);
  }

  const gradient = (id, y0, y1, color, a) => `<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="0" y1="${f(y0)}" x2="0" y2="${f(y1)}"><stop offset="0" stop-color="${color}" stop-opacity="0"/><stop offset="1" stop-color="${color}" stop-opacity="${f(a * 100) / 100}"/></linearGradient>`;

  function heightAt(cols, x) {
    for (let i = 1; i < cols.length; i++) {
      if (x <= cols[i].x) return mix(cols[i - 1].y, cols[i].y, clamp((x - cols[i - 1].x) / (cols[i].x - cols[i - 1].x || 1), 0, 1));
    }
    return cols[cols.length - 1].y;
  }

  /** `palette` is the id of a palette of `tones`, or the tones of a style (PolyStyle.asMountains) */
  const tonesOf = (o) => (o.palette && typeof o.palette === 'object' ? o.palette : tones[o.palette] || tones['winter-day']);

  function firs(o, list, tint) {
    const style = o.palette && typeof o.palette === 'object' ? o.palette.core : null;
    return list.map((t) => {
      const s = makeSprite('fir', { shape: PolyCore.shapeOf('fir', t.shape), seed: t.seed, palette: style || (o.palette === 'summer' ? 'fjord' : o.palette), light: o.light, height: t.h, aspect: 1.1, tint, tintAmount: t.tint });
      return `<g transform="translate(${f(t.x)} ${f(t.y)})">${s.body}</g>`;
    }).join('');
  }

  /**
   * Forest of a range. `forest` 0..1 is its density: low = single trees, high = the crowns merge into one dark silhouette.
   * A wooded range carries it on its crest, a rock range along its foot.
   */
  function forest(o, cols, height, pal, hazed) {
    if (!o.forest) return '';
    const d = o.forest, h = o.treeHeight, x0 = cols[0].x, x1 = cols[cols.length - 1].x;
    const light = Math.cos(o.light * Math.PI / 180) <= 0 ? -1 : 1;
    let out = '';
    for (let row = 0; row < o.treeRows; row++) {
      const step = h * 0.5 * mix(3.2, 0.7, d);
      const trees = [];
      for (let i = 0, x = x0 + (row % 2) * step * 0.5; x < x1; i++) {
        const r = rng(hash(o.seed, 80000 + row * 10007 + i));
        x += step * (0.55 + r() * 0.9);
        const clump = Math.sin(x * 0.045 + row * 2.1) + Math.sin(x * 0.017 + o.seed % 7);
        const size = h * (0.6 + r() * 0.55) * (1 + clump * 0.12);
        const crest = heightAt(cols, x);
        const line = o.wooded ? crest : Math.max(crest, o.base - o.forestLine - Math.sin(x * 0.031 + o.seed % 11) * h * 0.5 - Math.sin(x * 0.083) * h * 0.25);
        const y = line + h * 0.5 + row * h * 0.8 + r() * 2;
        if (clump < -1.7 + d * 1.2 && d < 0.8) continue;
        trees.push({ x, y, h: size, seed: hash(o.seed, i + row * 131), shape: [0, 1, 5, 3][Math.floor(r() * 4)], tint: clamp(0.8 - row * 0.12, 0, 1) });
      }
      const fill = hazed(tone(pal.wood, clamp(0.55 - row * 0.2, 0.05, 1)));
      if (d < 0.4) { out += firs(o, trees, hazed(tone(pal.wood, 0.55))); continue; }
      if (!trees.length) continue;
      // merged crowns: the denser, the shallower the notches between the tips
      const notch = (d - 0.4) / 0.6;
      // the upper outline of all crowns together: neighbours hide each other's flanks, so no needle-thin slivers
      const crowns = trees.map((t) => ({ x: t.x, w: t.h * 0.32, top: t.y - t.h, low: t.y - t.h * mix(0.18, 0.55, notch) }));
      const reach = h * 0.6;
      const outline = (x) => {
        let y = Infinity, near = crowns[0];
        for (const c of crowns) {
          const dx = Math.abs(x - c.x);
          if (dx < Math.abs(x - near.x)) near = c;
          if (dx <= reach) y = Math.min(y, c.top + Math.min(1, dx / c.w) * (c.low - c.top));
        }
        return y === Infinity ? near.low : y;
      };
      const stops = crowns.flatMap((c) => [c.x - c.w, c.x, c.x + c.w]).sort((p, q) => p - q);
      const tips = [[x0, trees[0].y]];
      let last = x0;
      for (const x of stops) {
        if (x - last < h * 0.14 || x >= x1) continue;
        tips.push([x, outline(x)]);
        last = x;
      }
      out += face([...tips, [x1, trees[trees.length - 1].y], [x1, height + 2], [x0, height + 2]], fill);
      if (d < 0.95) out += `<g opacity="${f((1 - d) * 1.4 > 1 ? 1 : (1 - d) * 1.4)}">` + trees.map((t) => face([[t.x, t.y - t.h], [t.x + light * t.h * 0.3, t.y - t.h * 0.18], [t.x, t.y - t.h * 0.22]], hazed(tone(pal.wood, clamp(0.95 - row * 0.15, 0, 1))))).join('') + '</g>';
    }
    return out;
  }

  // ---- the belts of a mountain, from the foot up (docs/20 §12) ----
  const BELTS = [
    { id: 'foothills', label: 'pogórze', to: 10 },
    { id: 'broadleaf', label: 'regiel dolny', to: 24 },
    { id: 'conifer', label: 'regiel górny', to: 40 },
    { id: 'dwarf', label: 'kosodrzewina', to: 48 },
    { id: 'meadow', label: 'hale', to: 66 },
    { id: 'scree', label: 'piargi', to: 74 },
  ];

  /** the tones of the belts; a palette that has none (the built-in ones) takes its own ramps */
  const beltTones = (pal) => pal.belts ?? {
    rock: pal.rock, rock2: pal.rock, dolomite: pal.cliff, volcanic: pal.rock, firn: pal.snow, scree: pal.rock, meadow: pal.green, field: pal.field,
    conifer: pal.wood, broadleaf: pal.green, dwarf: pal.wood, bare: { conifer: pal.wood, broadleaf: pal.green, dwarf: pal.wood },
  };

  /** where a rib of the mesh is at the height y */
  function xOnRib(nodes, y) {
    for (let i = 1; i < nodes.length; i++) {
      if (y <= nodes[i][1]) return mix(nodes[i - 1][0], nodes[i][0], clamp((y - nodes[i - 1][1]) / (nodes[i][1] - nodes[i - 1][1] || 1), 0, 1));
    }
    return nodes[nodes.length - 1][0];
  }

  /**
   * The layers of a range with belts or eternal snow: the strip between two ribs is cut into one facet per layer, counted
   * from the summit down. Neighbouring layers share their border, so nothing lies over anything: a layer is only a colour.
   * `o.belts`: [{type, to}], `to` = % of the plan's height above the foot. The border hangs from the upper layer:
   * `o.beltEdge` 'sharp' in points, 'round' in convex lobes, like stones. Rock (between snow and the highest belt) keeps its facets.
   */
  function layerFacets(o, ribs, tallest, pal, hazed, bottom) {
    const all = beltTones(pal);
    const bare = o.treeSnow === false;
    const rampOf = (type) => (type === 'foothills' ? all.field : (bare && all.bare[type]) || all[type]);
    const belts = (o.belts ?? []).map((b) => ({ ...b, k: BELTS.findIndex((x) => x.id === b.type) })).filter((b) => b.k >= 0 && b.to > 0).sort((a, b) => b.to - a.to);
    const feet = ribs.map((c) => ({ x: c.x, y: c.peak.foot }));
    const wave = (x, k, size) => {
      const r = rng(hash(o.seed, 90000 + k)), a = r() * 6.28, b = r() * 6.28;
      return (Math.sin(x * 0.047 + a) * 0.6 + Math.sin(x * 0.121 + b) * 0.4) * size;
    };
    // the borders from the top: the foot of the snow, then the top of every belt
    const snowOf = (q) => Math.max(o.firn ?? 0, (q.snowLine ?? 0) * 0.9);
    const borders = [(c) => (snowOf(c.peak.q) ? c.peak.y + c.peak.q.height * snowOf(c.peak.q) / 100 + wave(c.x, 99, tallest * 0.04) : c.y),
      ...belts.map((b) => (c) => heightAt(feet, c.x) - tallest * b.to / 100 + wave(c.x, b.k, tallest * 0.045))];
    const cuts = ribs.map((c) => {
      let y = c.y;
      return [c.y, ...borders.map((at) => (y = clamp(at(c), y, bottom))), bottom];
    });
    // what is between two borders: snow, bare rock (drawn already), then the belts
    const layers = [
      { ramp: o.firn > 0 ? all.firn : pal.snow, tone: (v) => 0.3 + v * 0.7 },
      null,
      ...belts.map((b) => ({ ramp: rampOf(b.type), tone: (v) => 0.12 + v * 0.68 })),
    ];
    const s = o.smooth ?? 0;
    const lightSide = Math.cos(o.light * Math.PI / 180) <= 0 ? -1 : 1;
    const [lo, hi] = o.view ?? [-1e5, 1e5];
    let out = '';
    for (let i = 0; i < ribs.length - 1; i++) {
      const a = ribs[i], b = ribs[i + 1];
      if (b.x < lo - 60 || a.x > hi + 60) continue;
      const side = (a.summit && a.ridge ? 1 : b.summit && b.ridge ? -1 : a.side || b.side) || (a.x < a.peak.x ? -1 : 1);
      const turn = clamp(((a.x + b.x) / 2 - a.peak.x) / (o.facet * 3), -1, 1);
      const rib = (a.side !== 0 ? a.k : b.k) % 2 ? 1 : -1;
      // one light per strip: no noise, so a layer reads as one colour with its lit and shaded faces
      const v = clamp(0.5 + (lit(o.light, mix(side, turn, s), 0.55) - 0.5) * 1.05 * o.contrast + rib * lightSide * 0.07 * (1 - s) * o.contrast, 0, 1);
      // the borders in the middle of the strip, hanging down, never past the one below
      let floor = (a.y + b.y) / 2;
      const mids = cuts[i].map((ya, k) => {
        const yb = cuts[i + 1][k];
        if (!k || k === cuts[i].length - 1) return (ya + yb) / 2;
        const above = Math.max(ya - cuts[i][k - 1], yb - cuts[i + 1][k - 1]);
        const r = rng(hash(o.seed, 91000 + k * 977 + Math.round(a.x * 3)));
        const hang = above > 0.5 ? tallest * (0.025 + r() * 0.06) * (1 - s * 0.5) : 0;
        const under = (cuts[i][k + 1] + cuts[i + 1][k + 1]) / 2;
        return (floor = Math.max(floor, Math.min((ya + yb) / 2 + hang, under)));
      });
      const across = (k, from, to) => {
        const ya = cuts[from][k], yb = cuts[to][k], end = [xOnRib(ribs[to].nodes, yb), yb];
        if (!k || k === cuts[i].length - 1) return 'L' + f(end[0]) + ' ' + f(end[1]);
        const mx = (xOnRib(a.nodes, cuts[i][k]) + xOnRib(b.nodes, cuts[i + 1][k])) / 2;
        const my = o.beltEdge === 'round' ? 2 * mids[k] - (ya + yb) / 2 : mids[k];
        return (o.beltEdge === 'round' ? 'Q' : 'L') + f(mx) + ' ' + f(my) + (o.beltEdge === 'round' ? ' ' : 'L') + f(end[0]) + ' ' + f(end[1]);
      };
      const down = (n, y0, y1) => ribs[n].nodes.filter(([, y]) => y > y0 && y < y1);
      layers.forEach((layer, k) => {
        if (!layer) return;
        const [ta, tb, ba, bb] = [cuts[i][k], cuts[i + 1][k], cuts[i][k + 1], cuts[i + 1][k + 1]];
        if (ba - ta < 0.5 && bb - tb < 0.5) return;
        const lined = (pts) => pts.map(([x, y]) => 'L' + f(x) + ' ' + f(y)).join('');
        const d = 'M' + f(xOnRib(a.nodes, ta)) + ' ' + f(ta) + across(k, i, i + 1) + lined(down(i + 1, tb, bb))
          + 'L' + f(xOnRib(b.nodes, bb)) + ' ' + f(bb) + across(k + 1, i + 1, i) + lined(down(i, ta, ba).reverse()) + 'Z';
        const fill = hazed(tone(layer.ramp, layer.tone(v)));
        out += `<path d="${d}" fill="${fill}" stroke="${fill}" stroke-width=".5" stroke-linejoin="round"/>`;
      });
    }
    return out;
  }

  /** couloirs and lit ribs running down from the summits; the layered walls of dolomite rock */
  function rockDetail(o, ribs, ramp, hazed) {
    const amount = o.detail ?? 0;
    if (!amount) return '';
    let dark = '', light = '';
    const side = Math.cos(o.light * Math.PI / 180) <= 0 ? -1 : 1;
    ribs.forEach((c, i) => {
      const r = rng(hash(o.seed, 25000 + i * 13));
      if (r() > amount) return;
      const reach = Math.max(2, Math.min(c.nodes.length - 3, 2 + Math.floor(r() * 4)));
      const start = r() < 0.5 ? 0 : 1;
      const w = o.facet * (0.18 + r() * 0.3);
      const line = c.nodes.slice(start, reach + 1);
      if (line.length < 2) return;
      const wedge = path([...line, ...line.slice(1, -1).reverse().map(([x, y], k) => [x + w * (1 - k / line.length), y])]);
      if ((c.x - c.peak.x) * side > 0) light += wedge; else dark += wedge;
    });
    return (dark ? `<path d="${dark}" fill="${hazed(tone(ramp, 0))}"/>` : '') + (light ? `<path d="${light}" fill="${hazed(tone(ramp, 0.96))}"/>` : '');
  }

  function strata(o, cols, tallest, ramp, hazed) {
    let dark = '', light = '';
    const feet = cols.map((c) => ({ x: c.x, y: c.peak.foot }));
    for (let k = 1; k <= 6; k++) {
      const r = rng(hash(o.seed, 26000 + k));
      const at = (x) => heightAt(feet, x) - tallest * (k / 7) + Math.sin(x * 0.05 + k * 2.3) * 2;
      for (let x = cols[0].x + r() * 20, i = 0; x < cols[cols.length - 1].x; i++) {
        const w = 8 + r() * 34, y = at(x), y2 = at(x + w), t = 0.7 + r() * 1.4;
        if (y > heightAt(cols, x) + 2 && y2 > heightAt(cols, x + w) + 2) {
          const d = path([[x, y], [x + w, y2], [x + w * 0.9, y2 + t], [x + w * 0.08, y + t]]);
          if (i % 2) light += d; else dark += d;
        }
        x += w + r() * 12;
      }
    }
    return `<path d="${dark}" fill="${hazed(tone(ramp, 0.22))}"/><path d="${light}" fill="${hazed(tone(ramp, 0.88))}"/>`;
  }

  /**
   * Sprites painted by hand on a plan (`o.stamps`: {x px of the plan, y from the foot row, h, k kind, s shape, sn snow, sd seed}),
   * drawn back to front. Their tint follows their row, as the belts do.
   */
  function stamps(o, pal, hazed, width) {
    const list = [...(o.stamps ?? [])].sort((a, b) => a.y - b.y);
    if (!list.length) return '';
    const all = beltTones(pal);
    const [lo, hi] = o.view ?? [-1e5, 1e5];
    const first = list[0].y, deep = Math.max(1, list[list.length - 1].y - first);
    const named = typeof o.palette === 'string' ? o.palette : null;
    return list.filter((t) => width / 2 + t.x > lo - 40 && width / 2 + t.x < hi + 40).map((t) => {
      const band = Math.floor(t.y / Math.max(4, o.treeHeight * 0.8));
      const green = all.bare[t.k === 'broadleaf' ? 'broadleaf' : 'conifer'];
      const far = 1 - (t.y - first) / deep;
      const [tint, amount] = t.k === 'rock' ? [pal.haze, 0] : o.rowStyle === 'fade' ? [pal.haze, far * 0.55] : [tone(green, band % 2 ? 0.8 : 0.1), 0.3];
      const palette = pal.core ? (t.sn ? pal.core : pal.bare) : named === 'summer' ? 'fjord' : named || 'winter-day';
      const s = makeSprite(t.k, { shape: t.s, seed: t.sd, palette, light: o.light, height: t.h, snow: t.sn ? 0.6 : 0, bury: false, tint: o.haze > amount ? pal.haze : tint, tintAmount: Math.max(amount, o.haze) });
      return `<g transform="translate(${f(width / 2 + t.x)} ${f(o.base + t.y)})">${s.body}</g>`;
    }).join('');
  }

  /**
   * One mountain plan.
   * @param o seed, base (row of the foot), sections [{end %, count, height, tilt, valley, snowLine, gap}], variation 0..1,
   *          blunt 0..1, rough 0..1, facet px, irregularity 0..1, gullies %, haze 0..1, mist 0..1, green 0..1, wooded,
   *          forest 0..1 (density), treeHeight, treeRows, forestLine, meadowBand %, woodBand % (altitude belts, 0 = none),
   *          lean -1..1 (summits face one way), palette, light, contrast, id
   *          (count, height, tilt, valley and snowLine are the defaults of a fragment)
   * @param width, height of the layer
   */
  /**
   * `o.flip`: the plan mirrored left to right. It is drawn with the light mirrored too, so that after the turn the light still
   * comes from the scene's side; the fragments are mirrored first and so stay where they were put, as do the painted sprites.
   */
  function range(o, width, height) {
    if (o.flip) {
      const list = o.sections ?? [];
      const sections = list.map((q, i) => ({ ...q, end: 100 - (i ? list[i - 1].end : 0) })).reverse();
      const [lo, hi] = o.view ?? [0, width];
      const turned = range({ ...o, flip: false, light: 180 - o.light, sections, view: [width - hi, width - lo], stamps: [] }, width, height);
      const pal = tonesOf(o);
      return `<g transform="translate(${f(width)} 0) scale(-1 1)">${turned}</g>` + stamps(o, pal, (c) => blend(c, pal.haze, o.haze), width);
    }
    const pal = tonesOf(o);
    // a style keeps only the top of the snow in summer (snowKeep 0..1 of the snow line)
    const keep = o.snowKeep ?? pal.snowKeep;
    if (keep !== undefined && keep !== 1) {
      const k = clamp(keep, 0, 1);
      o = { ...o, snowLine: (o.snowLine ?? 0) * k, sections: (o.sections ?? []).map((q) => ({ ...q, snowLine: (q.snowLine ?? 0) * k })) };
    }
    const hazed = (c) => blend(c, pal.haze, o.haze);
    const all = beltTones(pal);
    const ground = o.wooded ? pal.wood : (o.rock && all[o.rock]) || pal.rock;
    // a project from before the list of belts: its meadow and forest bands
    if (!o.belts && (o.meadowBand > 0 || o.woodBand > 0)) o = { ...o, belts: [{ type: 'meadow', to: o.meadowBand ?? 0 }, { type: 'conifer', to: o.woodBand ?? 0 }] };
    const layered = !o.wooded && (!!o.belts?.length || o.firn > 0);
    const tallest = Math.max(...spans(o, width).map((q) => q.height));
    let defs = '', body = '';
        skylines(o, width).forEach((sharp, n) => {
      const cols = rounded(sharp, o.smooth ?? 0);
      const ribs = mesh(o, cols, height + 2);
      const [lo, hi] = o.view ?? [0, width];
      const list = facets(o, ribs, faceLight(o)).filter((q) => Math.max(...q.t.map((p) => p[0])) > lo && Math.min(...q.t.map((p) => p[0])) < hi);
      const outline = [...ribs.map((c) => c.nodes[0]), ...ribs[ribs.length - 1].nodes.slice(1), ...ribs[0].nodes.slice(1).reverse()];
      body += face(outline, hazed(ground[1]));
      for (const q of list) {
        const grass = !o.wooded && o.green > 0 && q.level > 1 - o.green * (0.7 + q.roll * 0.6);
        body += face(q.t, hazed(tone(grass ? pal.green : ground, o.wooded ? 0.15 + q.v * 0.7 : q.v)));
      }
      if (!o.wooded) {
        body += rockDetail(o, ribs, ground, hazed);
        if (o.rock === 'dolomite') body += strata(o, cols, tallest, ground, hazed);
      }
      if (!o.wooded && !layered && cols.some((c) => c.peak.q.snowLine > 0)) {
        const edge = snowEdge(o, cols), id = o.id + '-snow' + n;
        defs += `<clipPath id="${id}"><path d="${path([...cols.map((c) => [c.x, c.y - 1]), ...edge.reverse()])}"/></clipPath>`;
        // snow is calmer than rock: the side of the summit decides, the facets only vary it a little
        body += `<g clip-path="url(#${id})">` + list.filter((q) => q.level < 0.85).map((q) => face(q.t, hazed(tone(pal.snow, clamp(0.62 + (lit(o.light, q.side, 0.6) - 0.5) * 0.95 * o.contrast + (q.v - 0.5) * 0.25, 0, 1))))).join('') + '</g>';
      }
      if (layered) body += layerFacets(o, ribs, tallest, pal, hazed, height + 2);
      if (o.mist > 0) {
        const id = o.id + '-mist' + n;
        defs += gradient(id, o.base - tallest * 0.55, o.base + 6, pal.haze, o.mist);
        body += `<path d="${path(outline)}" fill="url(#${id})"/>`;
      }
      // the forest stays inside the range: its sides follow the slanting end ribs (a closed run steps down into the water
      // or the gap instead of ending in a vertical cut); above the crest the crowns may stand out
      const wood = forest(o, cols, height, pal, hazed);
      if (wood) {
        const first = ribs[0].nodes, last = ribs[ribs.length - 1].nodes, id = o.id + '-wood' + n;
        defs += `<clipPath id="${id}"><path d="${path([[first[0][0], -1e4], [last[0][0], -1e4], ...last, ...first.slice().reverse()])}"/></clipPath>`;
        body += `<g clip-path="url(#${id})">${wood}</g>`;
      }
    });
    body += stamps(o, pal, hazed, width);
    return (defs ? `<defs>${defs}</defs>` : '') + body;
  }

  // ---- valley: water, headlands, cliffs, town ----
  // A low faceted hill standing in the water: cliffs below, green or snow on top. `peak` (0..1) is where it is highest.
  function headland(o, pal, r, cx, shore, w, h, peak) {
    const n = Math.max(6, Math.round(w / (o.facet * 1.3)));
    const top = Array.from({ length: n + 1 }, (_, i) => {
      const u = i / n;
      const rise = u < peak ? (u / peak) ** 1.3 : ((1 - u) / (1 - peak)) ** 0.9;
      return [cx - w / 2 + w * u + (i === 0 || i === n ? 0 : (r() - 0.5) * w / n * 0.7), shore - (i === 0 || i === n ? 0 : h * rise * (0.72 + r() * 0.4))];
    });
    const mid = top.map(([x, y], i) => [x + (r() - 0.5) * w / n * 1.5, i === 0 || i === n ? shore : mix(shore, y, 0.2 + r() * 0.55)]);
    const foot = top.map(([x], i) => [x + (i === 0 || i === n ? 0 : (r() - 0.3) * w / n * 1.4), shore + (i === 0 || i === n ? 0 : (r() - 0.5) * 2)]);
    const veil = (c) => blend(c, pal.haze, o.haze);
    const cover = o.cover === 'snow' ? pal.snow : pal.green;
    let out = '';
    for (let i = 0; i < n; i++) {
      const side = (i + 0.5) / n < peak ? -1 : 1;
      const v = (k) => clamp(lit(o.light, side, 0.7) + (i % 2 ? k : -k) + (r() - 0.5) * 0.2, 0, 1);
      const bare = r() < 0.18;
      out += face([top[i], top[i + 1], mid[i]], veil(tone(cover, v(0.16)))) + face([top[i + 1], mid[i + 1], mid[i]], veil(tone(bare ? pal.cliff : cover, v(-0.1) * 0.85)));
      out += face([mid[i], mid[i + 1], foot[i]], veil(tone(pal.cliff, v(0.2)))) + face([mid[i + 1], foot[i + 1], foot[i]], veil(tone(pal.cliff, v(-0.2) * 0.8)));
    }
    out += strip(r, cx + w * 0.02, shore + 0.8, w * 1.08, 1.3, veil(pal.water[3]), 0.85);
    return out;
  }

  // Elongated flat patch: a meadow, an ice floe or a reflection.
  const strip = (r, cx, cy, w, h, fill, opacity = 1) => `<path d="${path([[cx - w / 2, cy], [cx - w * (0.18 + r() * 0.15), cy - h / 2], [cx + w * (0.2 + r() * 0.15), cy - h * 0.4], [cx + w / 2, cy], [cx + w * 0.12, cy + h / 2], [cx - w * 0.24, cy + h * 0.4]])}" fill="${fill}"${opacity < 1 ? ` opacity="${opacity}"` : ''}/>`;

  function house(o, pal, r, x, y, s) {
    const veil = (c) => blend(c, pal.haze, o.haze * 0.6);
    // a style gives the colours of the houses from its palette (PolyStyle.asMountains)
    const own = pal.house;
    const wall = own ? own.walls[Math.floor(r() * own.walls.length)] : ['#f2e6c8', '#e8a23c', '#d96a3a', '#eef3f8', '#c8503c', '#f0c868'][Math.floor(r() * 6)];
    const roof = own ? (o.cover === 'snow' ? own.roofs[own.roofs.length - 1] : own.roofs[Math.floor(r() * own.roofs.length)]) : o.cover === 'snow' ? '#f4faff' : ['#a8402c', '#8c3a30', '#5a4a58'][Math.floor(r() * 3)];
    const w = s * (1.3 + r() * 0.8), h = s * (0.65 + r() * 0.25), lit_ = lit(o.light, -1, 0) > 0.5;
    const dim = blend(wall, own ? own.shade : '#233a66', 0.35);
    let out = face([[x - w / 2, y], [x - w / 2, y - h], [x, y - h], [x, y]], veil(lit_ ? wall : dim));
    out += face([[x, y], [x, y - h], [x + w / 2, y - h], [x + w / 2, y]], veil(lit_ ? dim : wall));
    out += face([[x - w * 0.6, y - h], [x - w * 0.3, y - h - s * 0.55], [x + w * 0.35, y - h - s * 0.55], [x + w * 0.6, y - h]], veil(roof));
    for (let i = -1; i <= 1; i += 2) out += face([[x + i * w * 0.24 - s * 0.09, y - h * 0.62], [x + i * w * 0.24 + s * 0.09, y - h * 0.62], [x + i * w * 0.24 + s * 0.09, y - h * 0.25], [x + i * w * 0.24 - s * 0.09, y - h * 0.25]], veil(own ? own.window : o.palette === 'dusk' ? '#ffd870' : '#31507c'));
    return out;
  }

  function church(o, pal, x, y, s) {
    const veil = (c) => blend(c, pal.haze, o.haze * 0.6);
    const own = pal.house;
    const [bright, dim, spire, spireDim, win] = own ? [own.walls[1], own.walls[0], own.roofs[own.roofs.length - 1], own.roofs[0], own.window] : ['#f4f1e6', '#b9c4d8', '#f0b030', '#c4801c', '#31507c'];
    return face([[x - s * 0.4, y], [x - s * 0.4, y - s * 2.1], [x, y - s * 2.1], [x, y]], veil(bright)) +
      face([[x, y], [x, y - s * 2.1], [x + s * 0.4, y - s * 2.1], [x + s * 0.4, y]], veil(dim)) +
      face([[x - s * 0.52, y - s * 2.1], [x, y - s * 3.8], [x, y - s * 2.1]], veil(spire)) +
      face([[x, y - s * 3.8], [x + s * 0.52, y - s * 2.1], [x, y - s * 2.1]], veil(spireDim)) +
      face([[x - s * 0.12, y - s * 1.6], [x + s * 0.12, y - s * 1.6], [x + s * 0.12, y - s * 1.15], [x - s * 0.12, y - s * 1.15]], veil(win));
  }

  // Outline of a lake: a nearly level far shore, tapered ends (or running out of the layer) and an irregular near shore.
  function lakeShape(o, q, width) {
    const r = rng(hash(o.seed, 11 + q.seed));
    const w = q.width / 100 * width, cx = q.x / 100 * width, y = o.horizon + q.level;
    const full = q.width >= 100;
    const a = full ? -20 : cx - w / 2, b = full ? width + 20 : cx + w / 2;
    const n = Math.max(5, Math.round((b - a) / 34));
    const top = [], low = [];
    for (let i = 0; i <= n; i++) {
      const u = i / n, x = mix(a, b, u) + (i && i < n ? (r() - 0.5) * (b - a) / n * 0.5 : 0);
      const taper = full ? 1 : Math.sin(Math.PI * (0.06 + 0.88 * u)) ** 0.6;
      const end = !full && (i === 0 || i === n);
      top.push([x, end ? y + q.depth * 0.2 : y + (r() - 0.5) * 1.4]);
      low.push([x, end ? y + q.depth * 0.22 : y + q.depth * taper * (0.75 + r() * 0.35)]);
    }
    return { top, low, a, b, y, outline: [...top, ...low.slice().reverse()] };
  }

  /**
   * The lakes of one gap between two plans.
   * @param o lakes [{x %, level (below the horizon), width %, depth, islands, cliffs 0..2, shine 0..1, shore, seed}],
   *          horizon (row of the layer), islandHeight, haze, facet, palette, light, id, seed
   */
  function water(o, width, height) {
    const pal = tonesOf(o);
    const veil = (c) => blend(c, pal.haze, o.haze);
    let defs = '', body = '';
    o.lakes.forEach((q, n) => {
      const shape = lakeShape(o, q, width), id = o.id + '-' + n;
      const cover = o.palette === 'summer' || pal.cover === 'green' ? 'green' : q.shore;
      const at = { ...o, cover };
      const shore = cover === 'snow' ? pal.snow[2] : pal.green[2];
      defs += `<clipPath id="${id}-clip"><path d="${path(shape.outline)}"/></clipPath>` + gradient(id + '-deep', shape.y, shape.y + q.depth, veil(pal.water[0]), 0.8);
      // the bank under and around the water
      body += face(shape.outline.map(([x, y], i) => [x, i <= shape.top.length - 1 ? y - 1.8 : y + 2.2]), veil(shore));
      body += face(shape.outline, veil(tone(pal.water, 0.42)));
      body += `<path d="${path(shape.outline)}" fill="url(#${id}-deep)"/>`;
      let shine = '';
      const step = mix(40, 5, q.shine);
      for (let i = 0, x = shape.a; x < shape.b && q.shine > 0; i++) {
        const s = rng(hash(o.seed, 1000 + i + q.seed * 53));
        const y = shape.y + 2 + s() ** 1.3 * q.depth;
        shine += strip(s, x + (s() - 0.5) * 20, y, 12 + s() * 40, 0.8 + s() * 1.4, veil(pal.water[s() < 0.65 ? 3 : 0]), 0.7);
        x += step * (0.5 + s());
      }
      const things = [];
      for (let i = 0; i < q.islands; i++) {
        const s = rng(hash(o.seed, 3000 + i + q.seed * 71));
        const u = (i + 0.2 + s() * 0.6) / q.islands;
        const w = 28 + s() * 44;
        things.push({ s, x: mix(shape.a + w / 2, shape.b - w / 2, u), y: shape.y + Math.min(q.depth, 55) * (0.18 + s() * 0.6), w, h: o.islandHeight * (0.4 + s() * 0.7), peak: 0.3 + s() * 0.4 });
      }
      const body2 = things.sort((a, b) => a.y - b.y).map((t) => headland(at, pal, t.s, t.x, t.y, t.w, t.h, t.peak)).join('');
      body += `<g clip-path="url(#${id}-clip)">${shine}</g>` + body2;
      if (q.cliffs > 0) {
        for (const [x, peak, k] of [[shape.a, 0.2, 0.7], [shape.b, 0.82, 1]]) {
          const s = rng(hash(o.seed, 2000 + q.seed + Math.round(peak * 10)));
          const w = 90 + s() * 60, cx = x + (peak < 0.5 ? w * 0.28 : -w * 0.28);
          const edge = q.width >= 100 ? (peak < 0.5 ? w * 0.3 : width - w * 0.3) : cx;
          body += headland(at, pal, s, edge, shape.y + q.depth * (0.45 + 0.25 * k), w, o.islandHeight * 2.2 * q.cliffs * k, peak);
        }
      }
    });
    return `<defs>${defs}</defs>` + body;
  }

  /**
   * The meadow plan in front of the ranges: snow or grass fields, a far line of woods and a town.
   * @param o seed, base (row of the far edge), town, townX (0..1 of 320), townScale, houses, haze, palette, light, id
   */
  function valley(o, width, height) {
    const pal = tonesOf(o);
    const veil = (c) => blend(c, pal.haze, o.haze);
    const r = rng(hash(o.seed, 3));
    let body = '';
    const edge = [];
    for (let x = -6, i = 0; x <= width + 8; x += 5, i++) edge.push([x, o.base - 1.5 - (i % 2 ? 4 + (hash(o.seed, 700 + i) % 40) / 10 : 0)]);
    body += face([...edge, [width + 8, o.base + 2], [-6, o.base + 2]], veil(pal.wood[1]));
    body += face([[-6, o.base], [width + 6, o.base], [width + 6, height + 2], [-6, height + 2]], veil(tone(pal.field, 0.62)));
    const defs = gradient(o.id + '-deep', o.base, height, veil(pal.field[0]), 0.35);
    body += `<path d="${path([[-6, o.base], [width + 6, o.base], [width + 6, height + 2], [-6, height + 2]])}" fill="url(#${o.id}-deep)"/>`;
    for (let i = 0; -30 + i * 24 < width + 30; i++) {
      const s = rng(hash(o.seed, 1000 + i));
      const depth = s() ** 1.4;
      body += strip(s, -30 + i * 24 + (s() - 0.5) * 120, o.base + 2 + depth * 60, 40 + s() * 80, 4 + s() * 8 * (0.5 + depth), veil(tone(pal.field, 0.35 + s() * 0.65)));
    }
    if (o.town) {
      const s = rng(hash(o.seed, 4000));
      const cx = o.townX * 320, y = o.base + 14, w = (o.houses + 3) * o.townScale * 2;
      body += strip(s, cx, y + 3, w * 1.35, 11, veil(tone(pal.field, 0.5))) + strip(s, cx - w * 0.08, y + 1, w, 7, veil(tone(pal.field, 0.9)));
      const parts = [];
      for (let i = 0; i < o.houses; i++) {
        const h = rng(hash(o.seed, 4100 + i));
        const x = cx + (i - (o.houses - 1) / 2) * o.townScale * 2 + (h() - 0.5) * o.townScale;
        const hy = y + (h() - 0.5) * 4;
        parts.push({ y: hy, svg: house(o, pal, h, x, hy, o.townScale) });
      }
      parts.push({ y, svg: church(o, pal, cx + (s() - 0.3) * w * 0.3, y, o.townScale) });
      body += parts.sort((a, b) => a.y - b.y).map((p) => p.svg).join('');
      const trees = Array.from({ length: Math.round(o.houses * 1.6) }, (_, i) => {
        const t = rng(hash(o.seed, 4300 + i));
        return { x: cx + (t() - 0.5) * w * 1.2, y: y + 2 + t() * 5, h: o.townScale * (0.9 + t() * 0.9), shape: i % 2 ? 5 : 0, seed: i + 1, tint: 0.55 };
      });
      body += firs(o, trees.sort((a, b) => a.y - b.y), veil(pal.wood[2]));
    }
    return `<defs>${defs}</defs>` + body;
  }

  return { tones, BELTS, spans, lakeShape, range, water, valley };
})();
globalThis.PolyMountains = PolyMountains;

// SPDX-License-Identifier: GPL-3.0-or-later
// The sky behind the low poly scenery: a smooth gradient, a soft sun or moon, an aurora of soft ribbons and clouds (merged ellipses cut flat along the base)
// on a flat base (shaded from the light direction), with thin cirrus streaks. The sky is deliberately not faceted: next to the
// faceted mountains it reads as air. Classic script (needs poly-core.js): file:// pages block ES module imports.
// Deterministic: the same options give the same SVG; no Math.random, no Date. Sizes in pixels of the layer (a view is 320 wide).
'use strict';
const PolySky = (() => {
  const { rng, blend, helpers } = PolyCore;
  const { f, clamp, mix, lightVector } = helpers;

  // Colours of one look: the gradient from the zenith down to the horizon, the cloud tones (shadow, body, light) and base,
  // the sun or the moon and the aurora.
  const tones = {
    'winter-day': {
      label: 'Zimowy dzień', bands: ['#0b6fd4', '#147fe0', '#1f8fe8', '#33a0ee', '#4fb2f3', '#7cc8f7'],
      cloud: ['#b9d6f3', '#e2effc', '#ffffff'], base: '#a7c8ec',
      sun: { core: '#fffbe8', halo: '#ffeeb0' },
    },
    fjord: {
      label: 'Fiord', bands: ['#0966cf', '#117adc', '#1d8ce6', '#319ded', '#4daef2', '#78c3f6'],
      cloud: ['#b5d1f1', '#dfedfb', '#ffffff'], base: '#a2c3ea',
      sun: { core: '#fffbe8', halo: '#ffeeb0' },
    },
    summer: {
      label: 'Lato', bands: ['#1072d2', '#1b84dc', '#2b96e5', '#45a9ec', '#69bdf0', '#97d2f2'],
      cloud: ['#c3d9ee', '#e6f1fb', '#ffffff'], base: '#b2cbe5',
      sun: { core: '#fffdf0', halo: '#fff2c0' },
    },
    dusk: {
      label: 'Zmierzch', bands: ['#232a66', '#3a3b82', '#5d4c96', '#93609e', '#d57d8c', '#f6b48a'],
      cloud: ['#6e5f9c', '#b78bb4', '#ffcfa6'], base: '#5d5492',
      sun: { core: '#fff0c4', halo: '#ffa877' },
    },
    night: {
      label: 'Noc', bands: ['#040a1e', '#071129', '#0b1a36', '#112444', '#192f54', '#243d63'],
      cloud: ['#141f3c', '#1f2d4e', '#2f4266'], base: '#111a34',
      moon: { core: '#f1efd8', halo: '#c9d6f0' },
    },
    overcast: {
      label: 'Pochmurno', bands: ['#687b93', '#7689a0', '#8597ad', '#95a6ba', '#a7b6c7', '#bac7d4'],
      cloud: ['#95a4b6', '#b6c2d0', '#d5dde6'], base: '#8796a9',
    },
  };
  const AURORA = { green: ['#46f0aa', '#3fd6c0'], mixed: ['#46f0aa', '#9b6cf0'] };

  /** one colour of the gradient at row y (0 = top, hy = horizon) */
  function skyAt(t, y, hy) {
    const s = clamp(y / Math.max(1, hy), 0, 1) * (t.bands.length - 1), i = Math.min(t.bands.length - 2, Math.floor(s));
    return blend(t.bands[i], t.bands[i + 1], s - i);
  }

  /** a soft round glow: a radial gradient from `colour` at `a` to transparent */
  const glow = (id, cx, cy, r, colour, a) =>
    '<radialGradient id="' + id + '" cx="' + f(cx) + '" cy="' + f(cy) + '" r="' + f(r) + '" gradientUnits="userSpaceOnUse">' +
    '<stop offset="0" stop-color="' + colour + '" stop-opacity="' + a + '"/><stop offset=".45" stop-color="' + colour + '" stop-opacity="' + f(a * 0.35) + '"/>' +
    '<stop offset="1" stop-color="' + colour + '" stop-opacity="0"/></radialGradient><circle cx="' + f(cx) + '" cy="' + f(cy) + '" r="' + f(r) + '" fill="url(#' + id + ')"/>';

  /**
   * The sky of one layer. o: { look, seed, horizon (row), id (prefix of the ids in the file), sun {on,x,y,size},
   * moon {on,x,y,size,crescent}, aurora {on,count,height,hue,seed} }; x of a body in parts of the width, y in parts of the
   * horizon row. Below the horizon the last colour goes on (the mountains cover it).
   */
  /** `look` is the id of a look of `tones`, or the tones of a style (PolyStyle.asSky) */
  const toneOf = (o) => (o.look && typeof o.look === 'object' ? o.look : tones[o.look] || tones['winter-day']);

  function sky(o, w, h) {
    const t = toneOf(o);
    const id = (o.id || 'sky') + '-';
    const hy = Math.max(20, o.horizon);
    const n = t.bands.length;
    let out = '<linearGradient id="' + id + 'g" x1="0" y1="0" x2="0" y2="' + f(hy) + '" gradientUnits="userSpaceOnUse">' +
      t.bands.map((c, i) => '<stop offset="' + f(i / (n - 1)) + '" stop-color="' + c + '"/>').join('') + '</linearGradient>' +
      '<rect x="-2" y="-2" width="' + f(w + 4) + '" height="' + f(h + 4) + '" fill="url(#' + id + 'g)"/>';
    if (o.aurora?.on && (t.night || o.look === 'night')) out += aurora(o, w, hy, id);
    if (t.sun && o.sun?.on) out += sun(o, t, w, hy, id, t.low || o.look === 'dusk');
    if (t.moon && o.moon?.on) out += moon(o, t, w, hy, id);
    return out;
  }

  function sun(o, t, w, hy, id, low) {
    const s = o.sun, rad = Math.max(3, s.size ?? 12);
    const cx = clamp(s.x ?? 0.78, 0, 1) * w, cy = low ? hy * 0.86 : clamp(s.y ?? 0.35, 0, 1) * hy;
    return glow(id + 'sun', cx, cy, rad * 4, t.sun.halo, 0.55) + '<circle cx="' + f(cx) + '" cy="' + f(cy) + '" r="' + f(rad) + '" fill="' + t.sun.core + '"/>';
  }

  function moon(o, t, w, hy, id) {
    const m = o.moon, rad = Math.max(2.5, m.size ?? 8);
    const cx = clamp(m.x ?? 0.75, 0, 1) * w, cy = clamp(m.y ?? 0.3, 0, 1) * hy;
    let out = glow(id + 'moon', cx, cy, rad * 3.2, t.moon.halo, 0.28);
    if (!m.crescent) return out + '<circle cx="' + f(cx) + '" cy="' + f(cy) + '" r="' + f(rad) + '" fill="' + t.moon.core + '"/>';
    // a crescent: the disc with a shifted disc cut out (a mask, so the sky behind shows through)
    out += '<mask id="' + id + 'crescent"><circle cx="' + f(cx) + '" cy="' + f(cy) + '" r="' + f(rad) + '" fill="#fff"/>' +
      '<circle cx="' + f(cx + rad * 0.5) + '" cy="' + f(cy - rad * 0.3) + '" r="' + f(rad * 0.9) + '" fill="#000"/></mask>';
    return out + '<circle cx="' + f(cx) + '" cy="' + f(cy) + '" r="' + f(rad) + '" fill="' + t.moon.core + '" mask="url(#' + id + 'crescent)"/>';
  }

  /** a smooth path through points: quadratic curves between the midpoints */
  function smooth(points) {
    let d = 'M' + f(points[0][0]) + ' ' + f(points[0][1]);
    for (let i = 1; i < points.length - 1; i++) {
      const [x, y] = points[i], [nx, ny] = points[i + 1];
      d += 'Q' + f(x) + ' ' + f(y) + ' ' + f((x + nx) / 2) + ' ' + f((y + ny) / 2);
    }
    const last = points[points.length - 1];
    return d + 'L' + f(last[0]) + ' ' + f(last[1]);
  }

  /**
   * Ribbons of soft light: each one a wavy band, brightest at its lower edge and fading upwards to nothing, its height
   * rising and falling along it; a second, thinner copy on top gives the folds.
   */
  function aurora(o, w, hy, id) {
    const a = o.aurora, r = rng((a.seed ?? o.seed | 0) * 17 + 3);
    const [low, high] = AURORA[a.hue] || AURORA.mixed;
    let out = '<linearGradient id="' + id + 'aur" x1="0" y1="1" x2="0" y2="0">' +
      '<stop offset="0" stop-color="' + blend(low, '#ffffff', 0.25) + '" stop-opacity=".85"/><stop offset=".25" stop-color="' + low + '" stop-opacity=".55"/>' +
      '<stop offset=".7" stop-color="' + high + '" stop-opacity=".22"/><stop offset="1" stop-color="' + high + '" stop-opacity="0"/></linearGradient>' +
      // soft edges: a light blur, and each ribbon fades out sideways
      '<filter id="' + id + 'blur" x="-10%" y="-30%" width="120%" height="160%"><feGaussianBlur stdDeviation="' + f(Math.max(0.6, hy * 0.012)) + '"/></filter>' +
      '<linearGradient id="' + id + 'side"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset=".3" stop-color="#fff"/><stop offset=".7" stop-color="#fff"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>';
    let ribbons = '';
    const count = clamp(Math.round(a.count ?? 2), 1, 3);
    for (let k = 0; k < count; k++) {
      const base = hy * clamp((a.height ?? 0.55) + (k - (count - 1) / 2) * 0.16 + (r() - 0.5) * 0.06, 0.15, 0.95);
      const amp = hy * (0.04 + r() * 0.06), len = w * (0.8 + r() * 0.6), phase = r() * 6.28, tall = hy * (0.28 + r() * 0.16) * (1 - k * 0.18);
      const x0 = (r() - 0.3) * w * 0.3;
      const strength = 1 - k * 0.2;
      for (const layer of [0, 1]) {
        const steps = 24, foot = [], head = [];
        const ph = phase + layer * 1.7, scale = layer ? 0.55 : 1;
        for (let i = 0; i <= steps; i++) {
          const u = i / steps, x = x0 + u * len;
          const fade = 0.35 + 0.65 * Math.sin(u * Math.PI); // lower at both ends; the mask fades them out
          const y = base + Math.sin(ph + x / w * 5.2) * amp + layer * hy * 0.02;
          const height = tall * scale * fade * (0.6 + 0.4 * Math.sin(ph * 2 + u * 11));
          foot.push([x, y]);
          head.push([x, y - Math.max(0.5, height)]);
        }
        const d = smooth(foot) + smooth(head.reverse()).replace(/^M/, 'L') + 'Z';
        ribbons += '<mask id="' + id + 'm' + k + layer + '"><rect x="' + f(x0) + '" y="-5" width="' + f(len) + '" height="' + f(hy * 2) + '" fill="url(#' + id + 'side)"/></mask>' +
          '<path d="' + d + '" fill="url(#' + id + 'aur)" opacity="' + f(strength * (layer ? 0.7 : 0.9)) + '" mask="url(#' + id + 'm' + k + layer + ')"/>';
      }
    }
    return out + '<g filter="url(#' + id + 'blur)">' + ribbons + '</g>';
  }

  /**
   * One layer of clouds. o: { look, seed, horizon (row of the layer), light, id (prefix of the ids), count (clouds per 320 px),
   * size (width px), top, bottom (the band of the bases, parts of the horizon row), spread 0..1 (0 = even), flat (height /
   * width), streaks (cirrus, per 320 px) }. Every cloud stays whole inside the layer.
   */
  function clouds(o, w, h) {
    const t = toneOf(o);
    const r = rng((o.seed | 0) * 31 + 17);
    const id = (o.id || 'cl') + '-';
    const hy = Math.max(20, o.horizon);
    let out = '';
    const ns = Math.round((o.streaks ?? 0) * w / 320);
    for (let i = 0; i < ns; i++) out += streak(r, t, w, hy);
    const n = Math.max(0, Math.round((o.count ?? 1) * w / 320));
    const items = [];
    for (let i = 0; i < n; i++) {
      const width = (o.size ?? 70) * (0.7 + r() * 0.6);
      const x = ((i + 0.5 + (r() - 0.5) * 1.2 * (o.spread ?? 0.5)) / n) * w;
      const base = hy * mix(o.top ?? 0.2, o.bottom ?? 0.5, r());
      items.push({ x: clamp(x, width * 0.55, w - width * 0.55), base, width, seed: r() * 1e9 });
    }
    // the far (higher) ones first
    items.sort((a, b) => a.base - b.base);
    items.forEach((c, i) => { if (w >= c.width * 1.1) out += cloud(rng(c.seed | 0), t, c, o, id + i); });
    return out;
  }

  /**
   * A cloud: overlapping ellipses of one fill merge into one silhouette, which is cut flat along the base (a clip), so the side
   * lobes are domes standing on the base, never circles seen from the side. The fill is low poly: triangles in
   * tones that get lighter upwards and towards the light.
   */
  function cloud(r, t, c, o, id) {
    const { x: cx, base, width } = c;
    const flat = clamp((o.flat ?? 0.24) / 0.24, 0.5, 1.8);
    const l = lightVector(o.light ?? 135);
    const sx = -l.x, sy = l.y; // towards the light: screen x, up
    const e = []; // [cx, cy, rx, ry]
    // an elliptical outline: lobes follow an ellipse (the peak a little off centre), overlap heavily and differ only slightly
    const n = 7 + Math.floor(r() * 3), skew = 0.85 + r() * 0.35;
    for (let i = 0; i < n; i++) {
      const u = (i + 0.5) / n, v = Math.pow(u, skew) * 2 - 1, env = Math.sqrt(Math.max(0, 1 - v * v)); // 0 at the ends, 1 at the peak
      const rx = width * (0.1 + 0.06 * env) * (0.9 + r() * 0.3);
      const ry = rx * (0.8 + 0.3 * r()) * flat;
      const lift = width * 0.2 * env * flat * (0.75 + r() * 0.25);
      e.push([cx + (u - 0.5) * width * 0.86, base - ry * (0.02 + 0.3 * env) - lift, rx, ry]);
    }
    e.push([cx + (r() - 0.5) * width * 0.25, base - width * 0.2 * flat, width * (0.17 + r() * 0.05), width * 0.12 * flat]); // a broad crown
    e.push([cx, base, width * 0.46, width * 0.11 * flat]); // fills the gaps between the lobes along the base
    const top = Math.min(...e.map((q) => q[1] - q[3])), left = cx - width * 0.5, right = cx + width * 0.5;
    const ell = e.map(([x, y, rx, ry]) => '<ellipse cx="' + f(x) + '" cy="' + f(y) + '" rx="' + f(rx) + '" ry="' + f(ry) + '"/>').join('');
    // the silhouette (the union of the ellipses) is a clip; the base rect cuts it flat from below
    let out = '<clipPath id="' + id + 's">' + ell + '</clipPath><clipPath id="' + id + '"><rect x="' + f(cx - width) + '" y="' + f(base - width * 2) + '" width="' + f(width * 2) + '" height="' + f(width * 2) + '"/></clipPath>';
    out += '<g clip-path="url(#' + id + ')"><g clip-path="url(#' + id + 's)">';
    // low poly fill: a jittered grid cut into triangles; the tone of each follows the height and the light (light on top)
    const cols = 7, rows = 4, W = right - left, H = base - top, pts = [];
    for (let j = 0; j <= rows; j++) {
      pts.push([]);
      for (let i = 0; i <= cols; i++) {
        const edge = i === 0 || j === 0 || i === cols || j === rows;
        const jx = edge ? 0 : (r() - 0.5) * 0.7 * W / cols, jy = edge ? 0 : (r() - 0.5) * 0.7 * H / rows;
        pts[j].push([left + W * i / cols + (i === 0 ? -width * 0.05 : i === cols ? width * 0.05 : jx), top + H * j / rows + (j === 0 ? -1 : j === rows ? 1 : jy)]);
      }
    }
    const stops = [t.cloud[0], blend(t.cloud[0], t.cloud[1], 0.5), t.cloud[1], blend(t.cloud[1], t.cloud[2], 0.5), t.cloud[2]];
    const tri = (a, b2, c2) => {
      const mx = (a[0] + b2[0] + c2[0]) / 3, my = (a[1] + b2[1] + c2[1]) / 3;
      const lit = clamp(0.1 + 0.95 * (1 - (my - top) / H) ** 0.8 + sx * ((mx - cx) / W) * 0.25 + (r() - 0.5) * 0.28, 0, 0.999);
      return '<path d="M' + f(a[0]) + ' ' + f(a[1]) + 'L' + f(b2[0]) + ' ' + f(b2[1]) + 'L' + f(c2[0]) + ' ' + f(c2[1]) + 'Z" fill="' + stops[Math.floor(lit * stops.length)] + '" stroke="' + stops[Math.floor(lit * stops.length)] + '" stroke-width=".6" stroke-linejoin="round"/>';
    };
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
      const A = pts[j][i], B = pts[j][i + 1], C = pts[j + 1][i], D = pts[j + 1][i + 1];
      out += (i + j) % 2 ? tri(A, B, C) + tri(B, D, C) : tri(A, B, D) + tri(A, D, C);
    }
    return out + '</g></g>';
  }

  /** a thin cirrus streak: a long lens of a pale colour, thin at both ends */
  function streak(r, t, w, hy) {
    const len = 50 + r() * 110, x = r() * Math.max(1, w - len), y = hy * (0.08 + r() * 0.35), th = 0.8 + r() * 1.6, slant = (r() - 0.5) * 6;
    const col = blend(skyAt(t, y, hy), t.cloud[1], 0.35 + r() * 0.2);
    return '<path d="M' + f(x) + ' ' + f(y + slant / 2) + 'Q' + f(x + len / 2) + ' ' + f(y - th * 2) + ' ' + f(x + len) + ' ' + f(y - slant / 2) +
      'Q' + f(x + len / 2) + ' ' + f(y + th * 1.2) + ' ' + f(x) + ' ' + f(y + slant / 2) + 'Z" fill="' + col + '"/>';
  }

  return { tones, sky, clouds };
})();
globalThis.PolySky = PolySky;

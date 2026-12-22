// SPDX-License-Identifier: GPL-3.0-or-later
// One sprite of a kit, the same way in the sprite generator V2 and in the hill editor (tab "Za skocznią"): the seed of a
// variant, the id, the SVG file with the anchor group, the points the game needs (meta) and the user's own corrections of a
// sprite (localStorage `sj2027.sprites.<style>`, by sprite id). Drawing stays in poly-core.js and poly-structures.js.
// Loads after both. Classic script (no modules: file:// pages); also put on globalThis for the editor's imports.
// Deterministic: same options => same SVG. No Math.random, no Date.
'use strict';
const PolyKit = (() => {
  const P = globalThis.PolyCore;
  const f2 = n => +(+n).toFixed(2);

  /** the seed of one variant of one shape (the generator's sheet always used this formula) */
  const seedOf = (base, kind, shape, variant) => (base + Object.keys(P.kinds).indexOf(kind) * 10007 + shape * 1009 + variant * 101) >>> 0;
  const idOf = (kind, shape, variant, palette) => `${kind}-${shape + 1}-${variant + 1}-${palette}`;

  const svg = (w, h, content) => `<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">\n${content}\n</svg>`;
  // The anchor sits in the translate of the group named like the sprite: edit the drawing inside it and leave that group alone.
  const spriteSvg = s => svg(s.width, s.height, `<g id="${s.id}" transform="translate(${s.anchor.x} ${s.anchor.y})">${s.body}</g>`);

  /** meta of the drawing (origin = anchor) in the coordinates of the sprite file */
  function fileMeta(meta, a) {
    const m = {};
    if (meta.lights) m.lights = meta.lights.map(l => ({ x: f2(l.x + a.x), y: f2(l.y + a.y), r: l.r }));
    if (meta.stretch) m.stretch = { x0: f2(meta.stretch.x0 + a.x), x1: f2(meta.stretch.x1 + a.x) };
    if (meta.seats) m.seats = meta.seats.map(b => ({ points: b.points.map(([x, y]) => [f2(x + a.x), f2(y + a.y)]), rows: b.rows, size: f2(b.size), spacing: f2(b.spacing) }));
    return m;
  }

  // ---- the user's corrections ----
  const storeKey = style => 'sj2027.sprites.' + style;
  function loadEdits(style) {
    try { return JSON.parse(localStorage.getItem(storeKey(style)) ?? '{}') || {}; } catch { return {}; }
  }
  function saveEdits(style, edits) { localStorage.setItem(storeKey(style), JSON.stringify(edits)); }

  /** the body (origin = anchor), size and anchor of an SVG file you changed; null when it is not an SVG */
  function parseEdit(id, text, prev) {
    const doc = new DOMParser().parseFromString(text, 'image/svg+xml');
    const root = doc.documentElement;
    if (root.nodeName !== 'svg' || doc.querySelector('parsererror')) return null;
    const ser = new XMLSerializer();
    const vb = (root.getAttribute('viewBox') || '').split(/[\s,]+/).map(Number);
    const width = vb.length === 4 ? vb[2] : parseFloat(root.getAttribute('width')) || prev.width;
    const height = vb.length === 4 ? vb[3] : parseFloat(root.getAttribute('height')) || prev.height;
    const g = [...root.children].find(e => e.nodeName === 'g' && e.id === id);
    const m = g && /translate\(\s*([-\d.e]+)[\s,]+([-\d.e]+)\s*\)\s*$/.exec(g.getAttribute('transform') || '');
    const keep = n => n.nodeType === 1 && !/^(metadata|namedview|title|desc)$/i.test(n.localName);
    let anchor, body;
    if (m) {
      anchor = { x: +m[1], y: +m[2] };
      body = [...g.childNodes].filter(n => n.nodeType === 1).map(n => ser.serializeToString(n)).join('');
    } else {
      // no group with the sprite's transform: the drawing stays where it is, the old anchor is kept
      anchor = prev.anchor;
      body = `<g transform="translate(${-anchor.x} ${-anchor.y})">${[...root.childNodes].filter(keep).map(n => ser.serializeToString(n)).join('')}</g>`;
    }
    return { body, width, height, anchor };
  }

  /**
   * One sprite of the kit.
   * @param kind a kind of PolyCore.kinds
   * @param o shape, variant (0-based), seed (of the kit), palette, style, lights, snowRoof, bury, light, snow, scale
   * @param edits the user's corrections ({ id: { svg } }), or null for the drawing as generated
   * @returns { id, kind, shape, variant, edited, file, body, width, height, anchor, meta?, generated }
   */
  function make(kind, o, edits) {
    const def = P.kinds[kind];
    const shape = o.shape || 0, variant = o.variant || 0;
    const seed = seedOf(o.seed >>> 0, kind, shape, variant);
    const s = P.makeSprite(kind, { shape, seed, palette: o.palette, style: o.style, lights: !!o.lights, snowRoof: o.snowRoof !== false, bury: !!o.bury, light: o.light, snow: o.snow, height: def.height * (o.scale || 1) });
    const id = idOf(kind, shape, variant, o.palette);
    let sp = {
      id, kind, shape, variant, edited: false, file: id + '.svg', body: s.body,
      width: Math.ceil(s.width) + 2, height: Math.ceil(s.height) + 2,
      // anchor is relative to the top left corner of the sprite file
      anchor: { x: f2(s.anchor.x + 1), y: f2(s.anchor.y + 1) },
    };
    // points the game or the generators need (light points, the stretchable part, seats), in the coordinates of the sprite file
    if (s.meta) sp.meta = fileMeta(s.meta, sp.anchor);
    sp.generated = spriteSvg(sp);
    const edit = edits && edits[id] && parseEdit(id, edits[id].svg, sp);
    if (edit) sp = { ...sp, ...edit, edited: true };
    return sp;
  }

  /** the part of a sprite drawn in front of its spectators (shapes with class="front"), as a file of the same size; null if none */
  function frontSvg(sp) {
    const parts = sp.body.match(/<(rect|path|circle|ellipse|polygon)\b[^>]*\bclass="[^"]*\bfront\b[^"]*"[^>]*\/>/g);
    return parts ? spriteSvg({ ...sp, body: parts.join('') }) : null;
  }

  return { seedOf, idOf, svg, spriteSvg, fileMeta, loadEdits, saveEdits, parseEdit, make, frontSvg };
})();
globalThis.PolyKit = PolyKit;

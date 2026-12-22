// SPDX-License-Identifier: GPL-3.0-or-later
// Built things for the sprite generator: houses, grandstands, floodlights, the hut on top, the flame.
// Flat colours: a main colour per part and one darker or lighter shade where it helps. No gradients, no textures,
// no snow bases (the sprites are built into a layer behind a ridge). Some houses face the viewer, some stand at an angle.
// Loads after poly-core.js and adds its kinds to PolyCore. Classic script (no modules: file:// pages).
// Deterministic: same options => same SVG. No Math.random, no Date.
// Snow on roofs is always its own shape with class="snow", so a summer version only has to recolour or remove it.
'use strict';
(() => {
  const P = PolyCore;
  const { f, mix } = P.helpers;
  const { blend } = P;

  // ---- style: alpine ----
  // How each palette tints the colours (the palette's haze is mixed in by `cast`, shadows go towards `shade`).
  const TINT = {
    'winter-day': { shade: '#1b2a4a', cast: .08 },
    fjord: { shade: '#1b2a4a', cast: .08 },
    dusk: { shade: '#141a3c', cast: .48 },
    overcast: { shade: '#2a3340', cast: .28 },
    summer: { shade: '#1d2b3a', cast: .05 },
  };
  P.styles.alpine = {
    label: 'Alpejski',
    materials(pal, o, r, id) {
      const t = TINT[id] || { shade: '#1b2a4a', cast: .1 };
      /** a colour made lighter (k > 0) or darker (k < 0), tinted by the palette */
      const c = (hex, k = 0) => blend(k < 0 ? blend(hex, t.shade, -k) : blend(hex, '#ffffff', k), pal.haze, t.cast);
      /** the same, but hardly tinted: the houses keep their bright colours */
      const v = (hex, k = 0) => blend(k < 0 ? blend(hex, t.shade, -k * .6) : blend(hex, '#ffffff', k), pal.haze, t.cast * .3);
      const pick = a => a[Math.floor(r() * a.length)];
      return {
        c, pick, v,
        trim: c('#f4efe6', -.04), glass: c('#5f97d0'), glassDark: c('#3f74b2'), glow: '#ffd470',
        brick: c('#a8412f'), brickDark: c('#7e2f23'),
        snow: c('#ffffff'), snowShade: c('#cfe0f2', -.04),
        stone: c('#a9afb6'), stoneDark: c('#7c838c'),
        metal: c('#5d7098'), metalDark: c('#33486f'), metalLight: c('#9cb4d6'),
        bronze: c('#7d93b6'), bronzeDark: c('#52668c'), bronzeLight: c('#b4c6e2'),
        flame: ['#d93a14', '#f06a1a', '#ffb02e', '#ffe58a', '#fff6cf'],
        seat: c('#3f6fab'), seatDark: c('#2f5a90'), step: c('#9db6d6'), concrete: c('#b9cbe3'),
      };
    },
  };

  // ---- drawing kit ----
  function gfx(c) {
    const cl = cls => (cls ? ` class="${cls}"` : '');
    const rect = (x, y, w, h, fill, rx = 0, cls) => c.raw(`<rect x="${f(x)}" y="${f(y)}" width="${f(w)}" height="${f(h)}"${rx ? ` rx="${f(rx)}"` : ''} fill="${fill}"${cl(cls)}/>`, [[x, y], [x + w, y + h]]);
    const path = (d, fill, pts, cls) => c.raw(`<path d="${d}" fill="${fill}"${cl(cls)}/>`, pts);
    const circle = (x, y, r, fill) => c.raw(`<circle cx="${f(x)}" cy="${f(y)}" r="${f(r)}" fill="${fill}"/>`, [[x - r, y - r], [x + r, y + r]]);
    const ellipse = (x, y, rx, ry, fill) => c.raw(`<ellipse cx="${f(x)}" cy="${f(y)}" rx="${f(rx)}" ry="${f(ry)}" fill="${fill}"/>`, [[x - rx, y - ry], [x + rx, y + ry]]);
    const line = (x1, y1, x2, y2, w, col) => c.raw(`<path d="M${f(x1)} ${f(y1)}L${f(x2)} ${f(y2)}" stroke="${col}" stroke-width="${f(w)}" fill="none"/>`, [[x1, y1], [x2, y2]]);
    const poly = (pts, fill, cls) => c.add(pts, fill, cls);
    return { rect, path, circle, ellipse, line, poly };
  }

  // ---- houses: seen from the front, bright flat colours ----
  const NAVY = '#1d3f7c';
  const COL = { yellow: '#f7b52c', red: '#e5412d', cream: '#f2e7d0', blue: '#5aa8ea', brown: '#9a5524', orange: '#e8862a', timber: '#c98a4a', stone: '#8fa0b5', door: '#7a4326', glass: '#2f80e6' };

  const win = (g, mat, o, x, y, w, h) => g.rect(x - w / 2, y - h / 2, w, h, o.lights ? mat.glow : mat.v(COL.glass), .6);
  const doorAt = (g, mat, x, w, h, y0 = 0, col = COL.door) => g.rect(x - w / 2, y0 - h, w, h, mat.v(col), .5);
  const grid = (g, mat, o, x0, x1, y0, y1, cols, rows, w, h) => {
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) win(g, mat, o, mix(x0, x1, cols > 1 ? i / (cols - 1) : .5), mix(y0, y1, rows > 1 ? j / (rows - 1) : .5), w, h);
  };
  /** the flat roof of a block: a navy parapet with a slab of snow on it */
  function flatTop(g, o, mat, x0, x1, top, over = 2, snowH = 5) {
    g.rect(x0 - over, top - 2.6, x1 - x0 + 2 * over, 2.6, mat.v(NAVY));
    if (o.snowRoof) g.rect(x0 - over, top - 2.6 - snowH, x1 - x0 + 2 * over, snowH, mat.snow, 2, 'snow');
  }
  const chimneyAt = (g, o, mat, cx, ry, cw, ch) => {
    g.rect(cx - cw / 2, ry - ch, cw, ch + 4, mat.v('#8a4a2a'));
    if (o.snowRoof) g.rect(cx - cw / 2 - 1, ry - ch - 2.4, cw + 2, 2.8, mat.snow, 1, 'snow');
  };

  /**
   * The gable end of a house facing the viewer: wall and triangle in one colour, the roof edges as a navy line under a
   * band of snow. c: x, y0 (floor), w, h (wall), rise, over (eave overhang), wall (colour), plinth (height), plinthColor,
   * chimney (position on the right slope, -1..1). Returns the apex and the roof height function.
   */
  function gable(g, o, mat, c) {
    const x = c.x || 0, y0 = c.y0 || 0, hw = c.w / 2, top = y0 - c.h, A = [x, top - c.rise], slope = c.rise / hw;
    const nl = Math.hypot(slope, 1), out = sd => [sd * slope / nl, -1 / nl], E = sd => [x + sd * (hw + c.over), top + c.over * slope];
    g.rect(x - hw, top, c.w, c.h, mat.v(c.wall));
    g.poly([[x - hw, top], [x + hw, top], A], mat.v(c.wall));
    if (c.plinth) g.rect(x - hw, y0 - c.plinth, c.w, c.plinth, mat.v(c.plinthColor || c.wall, c.plinthColor ? 0 : -.2));
    const roofY = px => A[1] + Math.abs(px - x) * slope;
    const t = o.snowRoof ? c.w * .045 + 1.6 : 0, nv = 2.6, add = (p, n, k) => [p[0] + n[0] * k, p[1] + n[1] * k];
    const L = E(-1), R = E(1), nL = out(-1), nR = out(1);
    g.poly([L, A, R, add(R, nR, -nv), [x, A[1] + nv * nl], add(L, nL, -nv)], mat.v(NAVY));
    if (t) g.poly([L, add(L, nL, t), [x, A[1] - t * nl], add(R, nR, t), R, A], mat.snow, 'snow');
    if (c.chimney !== undefined) {
      const cx = x + c.chimney * hw, cw = c.w * .075, ch = c.w * .13, by = roofY(cx) - t * nl + 1;
      g.rect(cx - cw / 2, by - ch, cw, ch, mat.v('#8a4a2a'));
      if (o.snowRoof) g.rect(cx - cw / 2 - 1, by - ch - 2.4, cw + 2, 2.8, mat.snow, 1, 'snow');
    }
    return { A, top, roofY };
  }

  P.register('house', { label: 'Domek', shapes: ['domek', 'chałupa', 'chałupa duża', 'hotel', 'kościół', 'ratusz', 'kawiarnia', 'stodoła', 'szeregowiec'], height: 70 }, (c, o, r, pal, mat) => {
    const H = o.height, a = o.aspect, g = gfx(c), pick = mat.pick;
    if (o.shape === 0) {
      const w = H * .8 * a, h = H * .32, wall = pick([COL.yellow, COL.red, COL.cream, COL.blue]);
      gable(g, o, mat, { w, h, rise: H * .26, over: H * .04, wall, plinth: h * .22, chimney: .45 });
      grid(g, mat, o, -w * .22, w * .22, -h * .62, -h * .62, 2, 1, w * .14, w * .14);
      doorAt(g, mat, 0, w * .13, h * .42);
    } else if (o.shape === 1 || o.shape === 2) {
      // a log house: dark boards above, light logs below
      const big = o.shape === 2, w = H * (big ? 1.08 : .86) * a, h = H * (big ? .34 : .3), upper = pick(big ? ['#8a4a22', '#7a4326'] : [COL.brown, COL.orange]);
      gable(g, o, mat, { w, h, rise: H * .24, over: H * .05, wall: upper, plinth: h * .5, plinthColor: COL.timber, chimney: .5 });
      for (const k of [.18, .36]) g.rect(-w / 2, -h * k, w, 1, mat.v(COL.brown, -.25));
      if (big) {
        grid(g, mat, o, -w * .3, w * .3, -h * .78, -h * .78, 3, 1, w * .08, w * .08);
        doorAt(g, mat, -w * .26, w * .1, h * .4, 0, '#6a3a1e');
        doorAt(g, mat, w * .26, w * .1, h * .4, 0, '#6a3a1e');
      } else {
        grid(g, mat, o, -w * .2, w * .2, -h * .82, -h * .82, 2, 1, w * .1, w * .1);
        doorAt(g, mat, -w * .22, w * .13, h * .42, 0, '#6a3a1e');
        doorAt(g, mat, w * .22, w * .13, h * .42, 0, '#6a3a1e');
      }
    } else if (o.shape === 3) {
      // a hotel: a tall block, a sign, a canopy over the door
      const w = H * 1.2 * a, h = H * .66, x0 = -w / 2;
      g.rect(x0, -h, w, h, mat.v(COL.yellow));
      g.rect(x0, -h * .16, w, h * .16, mat.v(COL.stone));
      flatTop(g, o, mat, x0, w / 2, -h, 3, 6);
      chimneyAt(g, o, mat, w * .3, -h - 8, w * .05, w * .06);
      grid(g, mat, o, -w * .36, w * .36, -h * .86, -h * .5, 4, 2, w * .075, w * .075);
      win(g, mat, o, -w * .36, -h * .18, w * .075, w * .075);
      win(g, mat, o, w * .36, -h * .18, w * .075, w * .075);
      g.rect(-w * .17, -h * .4, w * .34, h * .1, mat.v(NAVY), 1);
      c.raw(`<text x="0" y="${f(-h * .4 + h * .075)}" font-family="Arial,Helvetica,sans-serif" font-weight="700" font-size="${f(h * .075)}" text-anchor="middle" fill="#fff">HOTEL</text>`, [[-w * .17, -h * .4], [w * .17, -h * .3]]);
      g.rect(-w * .08, -h * .3, w * .16, h * .3, mat.v(NAVY), 1);
      g.rect(-w * .1, -h * .3, w * .2, 2, mat.v('#c98a4a'));
    } else if (o.shape === 4) {
      // a church: a cream nave under a gable, the tower with a brown spire in the middle
      const w = H * .8 * a, h = H * .3, tw = H * .15, th = H * .62, sx = 0;
      gable(g, o, mat, { w, h, rise: H * .2, over: H * .04, wall: COL.cream, plinth: h * .16, plinthColor: '#e1d3b4' });
      g.rect(sx - tw / 2, -th, tw, th, mat.v(COL.cream));
      g.rect(sx - tw / 2, -th, tw, th * .1, mat.v('#ffffff'));
      g.rect(sx - tw / 2 - 1, -th - 2, tw + 2, 2.4, mat.v(NAVY));
      g.poly([[sx - tw / 2 - 1.5, -th - 2], [sx, -th - H * .3], [sx + tw / 2 + 1.5, -th - 2]], mat.v('#a8501f'));
      g.rect(sx - .6, -th - H * .3 - 6, 1.2, 7, mat.v('#6b4a2a'));
      g.rect(sx - 2.4, -th - H * .3 - 4, 4.8, 1.2, mat.v('#6b4a2a'));
      c.raw(`<path d="M${f(sx - tw * .18)} ${f(-th * .64)}v${f(-th * .14)}a${f(tw * .18)} ${f(tw * .18)} 0 0 1 ${f(tw * .36)} 0v${f(th * .14)}z" fill="${mat.v(NAVY)}"/>`, [[sx - tw * .2, -th * .9], [sx + tw * .2, -th * .6]]);
      c.raw(`<path d="M${f(sx - tw * .22)} 0v${f(-h * .4)}a${f(tw * .22)} ${f(tw * .22)} 0 0 1 ${f(tw * .44)} 0v${f(h * .4)}z" fill="${mat.v(COL.door)}"/>`, [[sx - tw * .22, -h * .6], [sx + tw * .22, 0]]);
      for (const sd of [-1, 1]) g.rect(sd * w * .3 - 1.8, -h * .75, 3.6, h * .4, mat.v(NAVY), 1.8);
    } else if (o.shape === 5) {
      // a town hall: a central block with a pediment and a clock, two flat wings
      const w = H * 1.3 * a, cw = w * .36, h = H * .42, wh = H * .3;
      for (const sd of [-1, 1]) {
        const x0 = sd < 0 ? -w / 2 : cw / 2, x1 = sd < 0 ? -cw / 2 : w / 2;
        g.rect(x0, -wh, x1 - x0, wh, mat.v(COL.cream));
        g.rect(x0, -wh * .2, x1 - x0, wh * .2, mat.v(COL.stone));
        flatTop(g, o, mat, x0, x1, -wh, 2, 5);
        grid(g, mat, o, x0 + (x1 - x0) * .3, x0 + (x1 - x0) * .7, -wh * .6, -wh * .6, 2, 1, H * .06, H * .06);
      }
      const G = gable(g, o, mat, { w: cw, h, rise: H * .15, over: H * .03, wall: COL.cream, plinth: h * .2, plinthColor: COL.stone });
      g.circle(0, -h - H * .02, H * .06, mat.v('#ffffff'));
      g.circle(0, -h - H * .02, H * .045, mat.v(COL.cream, -.05));
      g.line(0, -h - H * .02, 0, -h - H * .055, 1, mat.v(NAVY));
      g.line(0, -h - H * .02, H * .02, -h - H * .02, 1, mat.v(NAVY));
      grid(g, mat, o, -cw * .3, cw * .3, -h * .62, -h * .62, 2, 1, H * .06, H * .08);
      c.raw(`<path d="M${f(-cw * .14)} 0v${f(-h * .34)}a${f(cw * .14)} ${f(cw * .14)} 0 0 1 ${f(cw * .28)} 0v${f(h * .34)}z" fill="${mat.v(NAVY)}"/>`, [[-cw * .14, -h * .5], [cw * .14, 0]]);
      g.line(0, G.A[1] - 2, 0, G.A[1] - H * .22, 1.2, mat.v('#8a6a4a'));
      g.poly([[0, G.A[1] - H * .22], [H * .15, G.A[1] - H * .2], [H * .15, G.A[1] - H * .12], [0, G.A[1] - H * .14]], mat.v('#ffffff'));
      g.poly([[0, G.A[1] - H * .18], [H * .15, G.A[1] - H * .16], [H * .15, G.A[1] - H * .12], [0, G.A[1] - H * .14]], mat.v(COL.red));
    } else if (o.shape === 6) {
      // a cafe: an orange box, a sign with a cup, a striped awning
      const w = H * .96 * a, h = H * .42, x0 = -w / 2;
      g.rect(x0, -h, w, h, mat.v('#e0582a'));
      g.rect(x0, -h * .12, w, h * .12, mat.v('#b8431f'));
      flatTop(g, o, mat, x0, w / 2, -h, 3, 6);
      chimneyAt(g, o, mat, -w * .32, -h - 9, w * .06, w * .07);
      g.rect(-w * .22, -h * .93, w * .44, h * .24, mat.v('#7a4326'), 2);
      g.poly([[-w * .05, -h * .87], [w * .05, -h * .87], [w * .04, -h * .76], [-w * .04, -h * .76]], mat.v('#ffffff'));
      g.rect(-w * .06, -h * .88, w * .12, h * .025, mat.v('#ffffff'));
      const n = 8, aw = w * .62;
      for (let i = 0; i < n; i++) g.poly([[-aw / 2 + aw * i / n, -h * .62], [-aw / 2 + aw * (i + 1) / n, -h * .62], [-aw / 2 + aw * (i + 1) / n + 1, -h * .46], [-aw / 2 + aw * i / n - 1, -h * .46]], mat.v(i % 2 ? '#ffffff' : COL.red));
      for (const sd of [-1, 1]) grid(g, mat, o, sd * w * .36, sd * w * .36, -h * .3, -h * .3, 1, 1, w * .17, h * .3);
      doorAt(g, mat, 0, w * .12, h * .46);
    } else if (o.shape === 7) {
      // a barn: brown boards, a big door with a cross
      const w = H * .9 * a, h = H * .3;
      gable(g, o, mat, { w, h, rise: H * .22, over: H * .04, wall: '#8a4a22', plinth: h * .12, plinthColor: '#6f3a1a' });
      const dw = w * .5, dh = h * .85;
      g.rect(-dw / 2 - 1.5, -dh - 1.5, dw + 3, dh + 1.5, mat.v(COL.orange));
      g.rect(-dw / 2, -dh, dw, dh, mat.v('#5a2e14'));
      g.line(-dw / 2, -dh, dw / 2, 0, 1.8, mat.v(COL.orange));
      g.line(dw / 2, -dh, -dw / 2, 0, 1.8, mat.v(COL.orange));
    } else {
      // a row of three houses under neighbouring gables
      const w = H * .56 * a, h = H * .28;
      [[-w * .92, COL.yellow], [0, COL.red], [w * .92, COL.blue]].forEach(([x, wall], i) => {
        gable(g, o, mat, { x, w, h, rise: H * .2, over: H * .035, wall, plinth: h * .16, chimney: i === 1 ? -.45 : .45 });
        grid(g, mat, o, x - w * .2, x + w * .2, -h * .62, -h * .62, 2, 1, w * .13, w * .13);
        doorAt(g, mat, x, w * .12, h * .4);
      });
    }
  });

  // ---- grandstands ----
  P.register('grandstand', { label: 'Trybuna', shapes: ['trapez z barierką', 'z daszkiem', 'z daszkiem i oknami'], height: 60 }, (c, o, r, pal, mat) => {
    const H = o.height, g = gfx(c), W = H * 2.2 * o.aspect, hw = W / 2, snowy = o.snowRoof;
    const baseH = H * .07, seatTop = -H * .5, rows = 3, topHW = hw * .88, wallTop = -H * .92;
    if (o.shape >= 1) {
      g.poly([[-topHW - 2, seatTop], [topHW + 2, seatTop], [topHW + 2, wallTop], [-topHW - 2, wallTop]], mat.c('#3f6a9c'));
      if (o.shape === 2) {
        const ph = seatTop - wallTop - H * .12;
        g.rect(-W * .17, wallTop + H * .08, W * .34, ph, mat.glass, 1);
        g.rect(-W * .17, wallTop + H * .08 + ph * .55, W * .34, ph * .45, mat.glassDark, 1);
        for (const sd of [-1, 1]) for (const u of [.3, .42]) g.rect(sd * W * u - W * .04, wallTop + H * .1, W * .08, H * .12, mat.glass, 1);
      }
    }
    // the seating: a trapezoid of a few flat rows, for the crowd to be added later
    const seatY = i => mix(-baseH, seatTop, i / rows);
    const halfAt = y => mix(hw, topHW, (-baseH - y) / (-baseH - seatTop));
    for (let i = 0; i < rows; i++) {
      const y0 = seatY(i), y1 = seatY(i + 1), a0 = halfAt(y0), a1 = halfAt(y1);
      g.poly([[-a0, y0], [a0, y0], [a1, y1], [-a1, y1]], i % 2 ? mat.seat : mat.seatDark);
    }
    for (const sd of [-1, 1]) {
      const xa = sd * W * .2, xb = sd * W * .17;
      g.poly([[xa - 4.5, -baseH], [xa + 4.5, -baseH], [xb + 3.6, seatTop], [xb - 3.6, seatTop]], mat.step);
    }
    // the base and the barrier are class="front": the hill editor draws them again over the spectators (their feet hide)
    g.rect(-hw - 2, -baseH, W + 4, baseH, mat.concrete, 0, 'front');
    const railY = -baseH - H * .09;
    for (let x = -hw + 3; x <= hw - 2; x += 12) g.rect(x - .5, railY, 1, H * .09, mat.metalLight, 0, 'front');
    g.rect(-hw, railY - 1.2, W, 2, mat.metalLight, .8, 'front');
    // where the spectators stand: three blocks between the stairs, one row on each tier (feet at the front edge of the tier);
    // corners top left, top right, bottom right, bottom left; the top edge is the farthest row
    const tierH = (seatTop + baseH) / -rows, yTop = seatY(rows - 1), yBot = -baseH;
    const stairAt = y => { const t = (y - yBot) / (seatTop - yBot); return { c: mix(W * .2, W * .17, t), h: mix(4.5, 3.6, t) }; };
    const sT = stairAt(yTop), sB = stairAt(yBot);
    const block = (xt0, xt1, xb1, xb0) => ({ points: [[xt0, yTop], [xt1, yTop], [xb1, yBot], [xb0, yBot]], rows, size: tierH * 1.3, spacing: tierH * .55 });
    c.meta.seats = [
      block(-halfAt(yTop) + 1, -sT.c - sT.h, -sB.c - sB.h, -halfAt(yBot) + 1),
      block(-sT.c + sT.h, sT.c - sT.h, sB.c - sB.h, -sB.c + sB.h),
      block(sT.c + sT.h, halfAt(yTop) - 1, halfAt(yBot) - 1, sB.c + sB.h),
    ];
    if (o.shape >= 1) {
      const rh = H * .06, rw = hw * 1.06;
      for (const sd of [-1, 1]) g.rect(sd * topHW - 1, wallTop, 2, seatTop - wallTop, mat.metalDark);
      g.poly([[-rw, wallTop], [rw, wallTop], [rw - 3, wallTop - rh], [-rw + 3, wallTop - rh]], mat.c('#6f98cc'));
      g.rect(-rw, wallTop, rw * 2, H * .035, mat.c('#2b4f80'));
      if (snowy) g.rect(-rw + 1, wallTop - rh - 2.6, rw * 2 - 2, 2.8, mat.snow, 1, 'snow');
    }
    c.meta.stretch = { x0: f(-W * .12), x1: f(W * .12) };
  });

  // ---- floodlights ----
  P.register('lamp', { label: 'Reflektor', shapes: ['reflektor 4×3', 'reflektor 3×2', 'dwa reflektory', 'kratownica 4×3'], height: 90 }, (c, o, r, pal, mat) => {
    const H = o.height, g = gfx(c), lights = [];
    /** a panel: a rounded frame and a grid of round lamps with equal gaps; centre (x, y) */
    const panel = (x, y, w, h, cols, rows) => {
      g.rect(x - w / 2, y - h / 2, w, h, mat.metalDark, h * .1);
      g.rect(x - w / 2 + 1.2, y - h / 2 + 1.2, w - 2.4, h - 2.4, mat.metal, h * .08);
      const cw = (w - 4) / cols, ch = (h - 4) / rows, rad = Math.min(cw, ch) * .4;
      for (let j = 0; j < rows; j++) {
        for (let i = 0; i < cols; i++) {
          const cx = x - w / 2 + 2 + cw * (i + .5), cy = y - h / 2 + 2 + ch * (j + .5);
          g.circle(cx, cy, rad, '#ffe9a0');
          g.circle(cx, cy, rad * .55, '#ffffff');
          lights.push({ x: f(cx), y: f(cy), r: f(rad) });
        }
      }
    };
    // a wide foot, a sturdy pole
    const pole = (yTop, w0, w1) => {
      g.poly([[-w0, -H * .06], [w0, -H * .06], [w1, yTop], [-w1, yTop]], mat.metal);
      g.poly([[0, -H * .06], [w0, -H * .06], [w1, yTop], [0, yTop]], mat.metalDark);
      g.poly([[-H * .15, 0], [H * .15, 0], [H * .08, -H * .07], [-H * .08, -H * .07]], mat.metalDark);
      g.rect(-H * .15, -H * .015, H * .3, H * .015, mat.c('#1f3254'));
    };
    if (o.shape === 3) {
      // a lattice mast on a wide foot
      const w0 = H * .11, w1 = H * .055, top = -H * .9, n = 7;
      for (const sd of [-1, 1]) g.line(sd * w0, -H * .05, sd * w1, top, H * .02, mat.metal);
      for (let i = 0; i < n; i++) {
        const t0 = i / n, t1 = (i + 1) / n, a0 = mix(w0, w1, t0), a1 = mix(w0, w1, t1);
        const y0 = mix(-H * .05, top, t0), y1 = mix(-H * .05, top, t1);
        g.line(-a0, y0, a1, y1, H * .011, mat.metalDark);
        g.line(a0, y0, -a1, y1, H * .011, mat.metalDark);
        g.line(-a1, y1, a1, y1, H * .011, mat.metalDark);
      }
      g.poly([[-H * .17, 0], [H * .17, 0], [H * .1, -H * .07], [-H * .1, -H * .07]], mat.metalDark);
      panel(0, top - H * .22, H * .66 * o.aspect, H * .42, 4, 3);
    } else if (o.shape === 2) {
      pole(-H * .52, H * .05, H * .04);
      g.rect(-H * .46, -H * .56, H * .92, H * .035, mat.metalDark, 1);
      panel(-H * .24, -H * .56 - H * .17, H * .42, H * .3, 3, 2);
      panel(H * .24, -H * .56 - H * .17, H * .42, H * .3, 3, 2);
    } else {
      const cols = o.shape === 0 ? 4 : 3, rows = o.shape === 0 ? 3 : 2, pw = H * (o.shape === 0 ? .68 : .5) * o.aspect, ph = H * (o.shape === 0 ? .5 : .34);
      const poleTop = -H * .5;
      pole(poleTop, H * .06, H * .045);
      g.rect(-H * .07, poleTop - H * .02, H * .14, H * .05, mat.metalDark, 1);
      panel(0, poleTop - H * .02 - ph / 2, pw, ph, cols, rows);
    }
    c.meta.lights = lights;
  });

  // ---- the hut on top ----
  P.register('hut', { label: 'Domek na górze', shapes: ['kabina startowa', 'schronisko', 'wieża startowa'], height: 56 }, (c, o, r, pal, mat) => {
    const H = o.height, g = gfx(c), a = o.aspect;
    const flag = (x, y, col) => { g.line(x, y, x, y - H * .3, 1.1, mat.metalDark); g.poly([[x, y - H * .3], [x + H * .15, y - H * .26], [x, y - H * .22]], mat.v(col)); };
    const box = (y0, w, h, wall) => {
      g.rect(-w / 2, y0 - h, w, h, mat.v(wall));
      g.rect(-w / 2, y0 - h * .14, w, h * .14, mat.v(wall, -.2));
      flatTop(g, o, mat, -w / 2, w / 2, y0 - h, 2, 4.5);
    };
    if (o.shape === 0) {
      const w = H * 1.0 * a, h = H * .44;
      box(0, w, h, '#b5642a');
      win(g, mat, o, -w * .18, -h * .55, w * .46, h * .4);
      doorAt(g, mat, w * .3, w * .14, h * .66);
      flag(w * .4, -h - 7, COL.red);
    } else if (o.shape === 1) {
      const w = H * 1.0 * a, h = H * .3;
      gable(g, o, mat, { w, h, rise: H * .26, over: H * .05, wall: COL.brown, plinth: h * .5, plinthColor: COL.timber, chimney: .5 });
      grid(g, mat, o, -w * .2, w * .2, -h * .82, -h * .82, 2, 1, w * .1, w * .1);
      doorAt(g, mat, 0, w * .13, h * .42, 0, '#6a3a1e');
      flag(-w * .3, -h - H * .1, '#ffffff');
    } else {
      // the start booth on four legs
      const leg = H * .4, w = H * .6 * a, h = H * .32;
      for (const sd of [-1, 1]) g.rect(sd * w * .4 - H * .018, -leg, H * .036, leg, mat.metal);
      g.line(-w * .4, -leg * .25, w * .4, -leg * .85, H * .014, mat.metalDark);
      g.line(w * .4, -leg * .25, -w * .4, -leg * .85, H * .014, mat.metalDark);
      box(-leg, w, h, '#b5642a');
      win(g, mat, o, -w * .16, -leg - h * .52, w * .46, h * .4);
      doorAt(g, mat, w * .32, w * .13, h * .66, -leg);
      g.rect(-w / 2 - 2, -leg - 1, w + 4, 2, mat.v('#7a4a2a'));
    }
  });

  // ---- the flame ----
  /** a flame in flat layers: red outside, orange, yellow, a pale core; base centre (x, y), height h, width w */
  function flame(g, mat, x, y, h, w) {
    const side = (dir, a, b) => g.path(`M${f(x + dir * w * .42)} ${f(y)}C${f(x + dir * w * .6)} ${f(y - h * a)} ${f(x + dir * w * .5)} ${f(y - h * b)} ${f(x + dir * w * .58)} ${f(y - h * (b + .2))}`
      + `C${f(x + dir * w * .3)} ${f(y - h * (b + .06))} ${f(x + dir * w * .1)} ${f(y - h * a * .6)} ${f(x + dir * w * .06)} ${f(y)}Z`, mat.flame[0], [[x - w * .6, y - h * .7], [x + w * .6, y]]);
    side(-1, .25, .45);
    side(1, .22, .4);
    const tongue = (k, fill, tip, lean) => {
      const hw = w * k / 2, hh = h * k;
      const d = `M${f(x - hw)} ${f(y)}C${f(x - hw * 1.25)} ${f(y - hh * .38)} ${f(x - hw * .35)} ${f(y - hh * .52)} ${f(x - hw * .22 + lean)} ${f(y - hh * .76)}`
        + `C${f(x - hw * .1 + lean)} ${f(y - hh * .9)} ${f(x + lean)} ${f(y - hh * .96)} ${f(x + tip)} ${f(y - hh)}`
        + `C${f(x + hw * .2 + lean)} ${f(y - hh * .66)} ${f(x + hw * 1.1)} ${f(y - hh * .55)} ${f(x + hw * 1.02)} ${f(y - hh * .2)}`
        + `C${f(x + hw)} ${f(y - hh * .06)} ${f(x + hw * .5)} ${f(y)} ${f(x)} ${f(y)}Z`;
      g.path(d, fill, [[x - hw * 1.3, y - hh], [x + hw * 1.1, y]]);
    };
    tongue(1, mat.flame[1], w * .04, -w * .03);
    tongue(.74, mat.flame[2], w * .02, w * .02);
    tongue(.46, mat.flame[4], 0, 0);
  }
  /** a bowl on top of a pedestal: flat body, a lighter rim ellipse, a dark inside; centre x, rim at y */
  function bowl(g, mat, x, y, w, h) {
    g.path(`M${f(x - w / 2)} ${f(y)}C${f(x - w * .46)} ${f(y + h * .8)} ${f(x - w * .2)} ${f(y + h)} ${f(x)} ${f(y + h)}C${f(x + w * .2)} ${f(y + h)} ${f(x + w * .46)} ${f(y + h * .8)} ${f(x + w / 2)} ${f(y)}Z`, mat.bronze, [[x - w / 2, y], [x + w / 2, y + h]]);
    g.ellipse(x, y, w / 2, h * .22, mat.bronzeLight);
    g.ellipse(x, y + h * .02, w * .42, h * .14, mat.c('#2a2f44'));
  }
  P.register('flame', { label: 'Znicz', shapes: ['misa na cokole', 'wysoki pylon', 'kocioł na schodach', 'pochodnia'], height: 80 }, (c, o, r, pal, mat) => {
    const H = o.height, g = gfx(c), a = o.aspect;
    const pedestal = (yTop, w0, w1) => {
      g.poly([[-w0 / 2, 0], [w0 / 2, 0], [w1 / 2, yTop], [-w1 / 2, yTop]], mat.bronze);
      g.poly([[w0 * .12, 0], [w0 / 2, 0], [w1 / 2, yTop], [w1 * .12, yTop]], mat.bronzeDark);
      g.rect(-w0 * .62, -H * .05, w0 * 1.24, H * .05, mat.bronzeLight, 1);
    };
    if (o.shape === 0) {
      pedestal(-H * .36, H * .34 * a, H * .22 * a);
      bowl(g, mat, 0, -H * .36, H * .5 * a, H * .12);
      flame(g, mat, 0, -H * .37, H * .5, H * .3 * a);
    } else if (o.shape === 1) {
      pedestal(-H * .6, H * .2 * a, H * .12 * a);
      bowl(g, mat, 0, -H * .6, H * .36 * a, H * .09);
      flame(g, mat, 0, -H * .61, H * .34, H * .2 * a);
    } else if (o.shape === 2) {
      for (let i = 0; i < 5; i++) {
        const w = H * (.9 - i * .13) * a, y1 = -(i + 1) * H * .055;
        g.rect(-w / 2, y1, w, H * .055, i % 2 ? mat.step : mat.concrete);
      }
      const y = -H * .275;
      g.poly([[-H * .06 * a, y], [H * .06 * a, y], [H * .04 * a, y - H * .08], [-H * .04 * a, y - H * .08]], mat.bronze);
      bowl(g, mat, 0, y - H * .08, H * .4 * a, H * .1);
      flame(g, mat, 0, y - H * .09, H * .4, H * .26 * a);
    } else {
      g.rect(-H * .02, -H * .5, H * .04, H * .5, mat.c('#6a4630'), 1);
      bowl(g, mat, 0, -H * .5, H * .16 * a, H * .06);
      flame(g, mat, 0, -H * .51, H * .32, H * .13 * a);
    }
  });

  // ---- the video screen (first sketch, to be redrawn) ----
  /** a jumper in flight as a white pictogram, centre (x, y), size s (the length of the skis) */
  function jumperIcon(g, x, y, s, fill) {
    const p = (u, v) => [x + u * s, y + v * s];
    /** a straight bar of thickness t (of s) from a to b */
    const bar = (a, b, t) => {
      const [ax, ay] = p(...a), [bx, by] = p(...b), l = Math.hypot(bx - ax, by - ay) || 1, nx = -(by - ay) / l * t * s / 2, ny = (bx - ax) / l * t * s / 2;
      g.poly([[ax + nx, ay + ny], [bx + nx, by + ny], [bx - nx, by - ny], [ax - nx, ay - ny]], fill);
    };
    bar([-.42, .3], [.5, -.02], .06); // the skis in a V
    bar([-.42, .34], [.48, .16], .06);
    bar([-.18, .22], [.26, -.2], .15); // the body leaning over them
    bar([.2, -.14], [-.22, .06], .06); // an arm along the body
    g.circle(...p(.38, -.28), s * .1, fill);
  }
  P.register('screen', { label: 'Telebim', shapes: ['na dwóch nogach', 'na pylonie', 'szeroki'], height: 70 }, (c, o, r, pal, mat) => {
    const H = o.height, g = gfx(c), a = o.aspect;
    const wide = o.shape === 2, W = H * (wide ? 1.7 : 1.15) * a, h = H * (wide ? .5 : .58), top = -H, frame = H * .045;
    if (o.shape === 1) {
      g.rect(-H * .07, top + h, H * .14, H - h, mat.concrete);
      g.rect(H * .02, top + h, H * .05, H - h, mat.step);
    } else {
      for (const sd of [-.32, .32]) g.rect(sd * W - H * .025, top + h, H * .05, H - h, mat.metalDark);
      g.line(-W * .32, -H * .05, W * .32, top + h + H * .08, H * .015, mat.metal);
    }
    g.rect(-W / 2, top, W, h, mat.v(NAVY), 1.5);
    g.rect(-W / 2 + frame, top + frame, W - 2 * frame, h - 2 * frame, mat.v('#2d7fe0'), 1);
    // a lighter diagonal band over the picture
    g.poly([[-W / 2 + frame + W * .45, top + frame], [-W / 2 + frame + W * .7, top + frame], [-W / 2 + frame + W * .35, top + h - frame], [-W / 2 + frame + W * .1, top + h - frame]], mat.v('#4b9cf0'));
    jumperIcon(g, 0, top + h * .5, Math.min(W, h * 1.6) * .5, mat.v('#ffffff'));
    if (o.snowRoof) g.rect(-W / 2 - 1, top - 2.4, W + 2, 2.8, mat.snow, 1, 'snow');
  });

  // ---- a mast with a flag (first sketch, to be redrawn) ----
  // flags of ski jumping nations: plain stripes and crosses only
  const FLAGS = [
    ['Polska', 'h', ['#ffffff', '#dc143c']],
    ['Norwegia', 'x', ['#ba0c2f', '#ffffff', '#00205b']],
    ['Niemcy', 'h', ['#000000', '#dd0000', '#ffce00']],
    ['Austria', 'h', ['#ed2939', '#ffffff', '#ed2939']],
    ['Finlandia', 'x', ['#ffffff', null, '#002f6c']],
    ['Szwecja', 'x', ['#006aa7', null, '#fecc00']],
    ['Czechy', 't', ['#ffffff', '#d7141a', '#11457e']],
    ['Szwajcaria', 'c', ['#da291c', '#ffffff']],
    ['Japonia', 'd', ['#ffffff', '#bc002d']],
  ];
  P.register('flag', { label: 'Maszt z flagą', shapes: FLAGS.map(q => q[0]), height: 80 }, (c, o, r, pal, mat) => {
    const H = o.height, g = gfx(c), [, kind, cols] = FLAGS[o.shape], fw = H * .36 * o.aspect, fh = fw * .62, x0 = H * .012, y0 = -H + H * .03;
    g.rect(-H * .012, -H, H * .024, H, mat.metalLight);
    g.rect(-H * .045, -H * .02, H * .09, H * .02, mat.metalDark);
    g.circle(0, -H, H * .018, mat.metalDark);
    // the cloth waves a little: every stripe is a band bent by the same wave
    const wave = u => Math.sin(u * Math.PI * 1.6) * fh * .07;
    const band = (u0, u1, v0, v1, col) => {
      const n = 6, pts = [];
      for (let i = 0; i <= n; i++) { const u = mix(u0, u1, i / n); pts.push([x0 + u * fw, y0 + v0 * fh + wave(u)]); }
      for (let i = n; i >= 0; i--) { const u = mix(u0, u1, i / n); pts.push([x0 + u * fw, y0 + v1 * fh + wave(u)]); }
      g.poly(pts, mat.v(col));
    };
    if (kind === 'h') cols.forEach((col, i) => band(0, 1, i / cols.length, (i + 1) / cols.length, col));
    else if (kind === 'x') {
      // a Nordic cross: field, an outlined cross (Norway) or a plain one
      const [field, rim, cross] = cols, cx0 = .3, cx1 = .44, cy0 = .38, cy1 = .62;
      band(0, 1, 0, 1, field);
      if (rim) { band(cx0 - .06, cx1 + .06, 0, 1, rim); band(0, 1, cy0 - .1, cy1 + .1, rim); }
      band(cx0, cx1, 0, 1, cross);
      band(0, 1, cy0, cy1, cross);
    } else if (kind === 't') {
      // two stripes and a wedge at the mast
      band(0, 1, 0, .5, cols[0]);
      band(0, 1, .5, 1, cols[1]);
      g.poly([[x0, y0 + wave(0)], [x0 + fw * .5, y0 + fh * .5 + wave(.5)], [x0, y0 + fh + wave(0)]], mat.v(cols[2]));
    } else if (kind === 'c') {
      band(0, 1, 0, 1, cols[0]);
      band(.4, .6, .2, .8, cols[1]);
      band(.25, .75, .4, .6, cols[1]);
    } else {
      band(0, 1, 0, 1, cols[0]);
      g.circle(x0 + fw * .5, y0 + fh * .5 + wave(.5), fh * .3, mat.v(cols[1]));
    }
  });

  P.register('broadleaf', { label: 'Drzewo liściaste', shapes: ['kula', 'owalne', 'rozłożyste'], height: 80 }, (c, o, r, pal) => {
    const H = o.height, side = Math.cos(o.light * Math.PI / 180) <= 0 ? -1 : 1;
    const [wide, tall] = [[.34, .36], [.26, .42], [.46, .3]][o.shape];
    c.add([[-H * .035, 0], [H * .035, 0], [H * .025, -H * .4], [-H * .025, -H * .4]], P.tone(pal.needle, .05));
    // a crown of a few faceted clumps, the lit ones towards the light
    const clump = (cx, cy, rx, ry, t) => {
      const n = 8, turn = r() * 6.28;
      c.add(Array.from({ length: n }, (_, i) => {
        const a = turn + i / n * 6.283, k = .82 + r() * .3;
        return [cx + Math.cos(a) * rx * k, cy + Math.sin(a) * ry * k];
      }), P.tone(pal.needle, t));
    };
    const mid = -H * (.98 - tall), w = H * wide * o.aspect, h = H * tall;
    clump(0, mid, w, h, .3);
    clump(-side * w * .35, mid + h * .25, w * .65, h * .6, .18);
    clump(side * w * .25, mid - h * .2, w * .68, h * .66, .55);
    clump(side * w * .42, mid - h * .38, w * .36, h * .34, .8);
  });
  P.kinds.broadleaf.group = 'nature';
})();

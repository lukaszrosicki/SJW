// Pure maths of the snow line (no I/O). The line lies below the landing slope: `start` px under the profile at the take-off
// edge, `max` px under it from endK·K on, smooth (smoothstep) in between. This is the "strip that widens" of the O1.1 generator
// (stripThicknessArt in the old kit: start 12, max 48, endK 0.65), here measured in canvas px of the profile SVG.

export const DEFAULTS = { start: 12, max: 48, endK: 0.65 };

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

/** thickness (px) of the snow under the profile at xm metres from the edge */
export function thickness(xm, kr, { start, max, endK }) {
  const t = clamp(xm / Math.max(1e-6, endK * kr), 0, 1);
  return start + (max - start) * t * t * (3 - 2 * t);
}

/** y of a polyline (sorted by x) at x; flat outside; at a vertical step the lower (later) point wins */
export function polyY(poly, x) {
  if (x <= poly[0][0]) return poly[0][1];
  const last = poly[poly.length - 1];
  if (x >= last[0]) return last[1];
  let i = 0;
  while (i < poly.length - 2 && poly[i + 1][0] <= x) i++;
  const [x0, y0] = poly[i];
  const [x1, y1] = poly[i + 1];
  return x1 === x0 ? y1 : y0 + ((y1 - y0) * (x - x0)) / (x1 - x0);
}

/** Douglas-Peucker, first and last point kept */
export function simplify(pts, tol) {
  if (pts.length < 3) return pts.slice();
  const keep = new Uint8Array(pts.length);
  keep[0] = keep[pts.length - 1] = 1;
  const stack = [[0, pts.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop();
    const [ax, ay] = pts[a];
    const [bx, by] = pts[b];
    const len = Math.hypot(bx - ax, by - ay) || 1;
    let worst = -1;
    let at = -1;
    for (let i = a + 1; i < b; i++) {
      const d = Math.abs((by - ay) * (pts[i][0] - ax) - (bx - ax) * (pts[i][1] - ay)) / len;
      if (d > worst) {
        worst = d;
        at = i;
      }
    }
    if (worst > tol) {
      keep[at] = 1;
      stack.push([a, at], [at, b]);
    }
  }
  return pts.filter((_, i) => keep[i]);
}

/**
 * The snow line as canvas-px points. `ground` = the profile polyline in canvas px (X ascending), `edgeX` = the take-off column,
 * `endX` = where to stop, `pk` = metres per 4 px (xm = (x − edgeX)·pk/4), `kr` = K in metres.
 */
export function snowLine(ground, edgeX, endX, kr, pk, params = DEFAULTS, tol = 0.3) {
  const s = pk / 4;
  const pts = [];
  for (let x = Math.floor(edgeX) + 1; x <= endX; x++) pts.push([x, polyY(ground, x) + thickness((x - edgeX) * s, kr, params)]);
  return simplify(pts, tol);
}

// ---- the green line as an SVG element (used by the hill editor) ----
/** matches the old green line (id="snow") so it can be replaced or removed */
export const SNOW_ELEMENT_RE = /\s*<path\b[^>]*\bid="snow"[^>]*\/>\n?/g;

export function snowPathD(pts) {
  return pts.map(([x, y], i) => `${i ? 'L' : 'M'}${Math.round(x * 100) / 100} ${Math.round(y * 100) / 100}`).join(' ');
}

export function snowElement(pts) {
  return `    <path id="snow" inkscape:label="snow (linia dolna sniegu, pomocnicza)" d="${snowPathD(pts)}" stroke="#00FF00" fill="none"/>\n`;
}

/** the SVG text without the green line */
export function removeSnow(svg) {
  return svg.replace(/\r\n/g, '\n').replace(SNOW_ELEMENT_RE, '\n');
}

/** the SVG text with the green line replaced by `pts` (old one removed first). The numbers are canvas px, so the path goes to the
 *  top level just before </svg> (never into a <g> that may carry a transform), and xmlns:inkscape is declared for inkscape:label. */
export function insertSnow(svg, pts) {
  const el = snowElement(pts).replace(/^ {4}/, '  ');
  const s = removeSnow(svg);
  const i = s.lastIndexOf('</svg>');
  const out = i < 0 ? s + el : `${s.slice(0, i).replace(/\s*$/, '\n')}${el}${s.slice(i)}`;
  return /\bxmlns:inkscape\s*=/.test(out) ? out : out.replace(/<svg\b/, '<svg xmlns:inkscape="http://www.inkscape.org/namespaces/inkscape"');
}

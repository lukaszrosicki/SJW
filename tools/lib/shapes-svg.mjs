// Shapes of the vector engine (src/vector/types.ts) → SVG markup, for pictures made outside the browser.
let uid = 0;

function pathData(d) {
  let s = '';
  for (let i = 0; i < d.length; ) {
    const op = d[i++];
    if (op === 0) s += `M${d[i++]} ${d[i++]}`;
    else if (op === 1) s += `L${d[i++]} ${d[i++]}`;
    else if (op === 2) s += `C${d[i++]} ${d[i++]} ${d[i++]} ${d[i++]} ${d[i++]} ${d[i++]}`;
    else s += 'Z';
  }
  return s;
}

/** #rrggbbaa → the colour and its opacity */
const split = (c) => (c.length === 9 ? [c.slice(0, 7), (parseInt(c.slice(7), 16) / 255).toFixed(3)] : [c, '1']);

/** `picture` = the data URL of an image shape (the fans) */
export function shapesSvg(shapes, picture) {
  let defs = '';
  let out = '';
  const paint = (p, attr) => {
    if (typeof p === 'string') {
      const [c, a] = split(p);
      return `${attr}="${c}" ${attr}-opacity="${a}"`;
    }
    const id = `p${uid++}`;
    const stops = p.stops.map(([at, c]) => `<stop offset="${at}" stop-color="${split(c)[0]}" stop-opacity="${split(c)[1]}"/>`).join('');
    defs += p.kind === 'linear'
      ? `<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="${p.x0}" y1="${p.y0}" x2="${p.x1}" y2="${p.y1}">${stops}</linearGradient>`
      : `<radialGradient id="${id}" gradientUnits="userSpaceOnUse" cx="${p.x}" cy="${p.y}" r="${p.r}">${stops}</radialGradient>`;
    return `${attr}="url(#${id})"`;
  };
  for (const s of shapes) {
    if (s.image !== undefined) {
      const [x0, y0, x1, y1] = s.box;
      const href = picture?.(s.image);
      if (href) out += `<image x="${x0}" y="${y0}" width="${x1 - x0}" height="${y1 - y0}" preserveAspectRatio="none" href="${href}"/>`;
      continue;
    }
    if (s.text) {
      const t = s.text;
      const turn = t.angle ? ` transform="rotate(${(t.angle * 180) / Math.PI} ${t.x} ${t.y})"` : '';
      out += `<text x="${t.x}" y="${t.y + t.size * 0.36}" font-size="${t.size}" font-weight="bold" font-family="Arial" text-anchor="middle" fill="${t.color}"${turn}>${t.value}</text>`;
      continue;
    }
    let clip = '';
    if (s.clip) {
      const id = `c${uid++}`;
      defs += `<clipPath id="${id}"><path d="${pathData(s.clip)}"/></clipPath>`;
      clip = ` clip-path="url(#${id})"`;
    }
    const stroke = s.stroke ? ` ${paint(s.stroke.paint, 'stroke')} stroke-width="${s.stroke.width}" stroke-linecap="${s.stroke.cap ?? 'butt'}" stroke-linejoin="${s.stroke.join ?? 'miter'}"` : '';
    out += `<path d="${pathData(s.d)}" ${s.fill !== undefined ? paint(s.fill, 'fill') : 'fill="none"'}${stroke}${clip}${s.blend ? ' style="mix-blend-mode:screen"' : ''}/>`;
  }
  return `<defs>${defs}</defs>${out}`;
}

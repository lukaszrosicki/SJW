// Animated SVG as frames. The canvas draws an SVG picture only at its time 0, so a moment t of the animation is a copy of the
// file whose every animation starts t seconds earlier: SMIL `begin` and CSS `animation-delay` (also inside the shorthand) are
// moved by -t, so each animation keeps its own delay, and the CSS ones are paused. Pure text work, no DOM.
// Not covered (reported): JavaScript (refused elsewhere), SMIL starts on events or on other animations, CSS times in var().

export interface SvgAnimation {
  kind: 'none' | 'smil' | 'css' | 'both';
  /** length of one loop, seconds; 0 when there is no animation */
  duration: number;
  /** what will not play as in a browser */
  problems: string[];
}

/** the longest loop that is sampled by itself; longer ones are cut and reported */
export const MAX_LOOP_S = 12;

const SMIL_TAG = /<(animate|animateTransform|animateMotion|animateColor|set)\b((?:[^>"']|"[^"]*"|'[^']*')*?)(\/?)>/g;
const CSS_DECLARATION = /(?<![\w-])((?:-webkit-)?animation(?:-delay|-duration|-direction)?)(\s*:\s*)([^;{}"']+)/g;
const STYLE_BLOCK = /(<style\b[^>]*>)([\s\S]*?)(<\/style>)/g;
const STYLE_ATTR = /(\sstyle\s*=\s*)(["'])([\s\S]*?)\2/g;

const attr = (attrs: string, name: string): string | undefined => {
  const m = new RegExp(`(?:^|\\s)${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`).exec(attrs);
  return m ? (m[1] ?? m[2]) : undefined;
};

/** a SMIL clock value in seconds ("2s", "500ms", "1.5", "0:02", "-3s", "1min"); null for anything else */
export function clockValue(text: string): number | null {
  const t = text.trim();
  const unit = /^([+-]?(?:\d+\.?\d*|\.\d+))(h|min|s|ms)?$/.exec(t);
  if (unit) return Number(unit[1]) * (unit[2] === 'h' ? 3600 : unit[2] === 'min' ? 60 : unit[2] === 'ms' ? 0.001 : 1);
  const parts = /^([+-]?)(?:(\d+):)?(\d{1,2}):(\d{1,2}(?:\.\d+)?)$/.exec(t);
  return parts ? (parts[1] === '-' ? -1 : 1) * (Number(parts[2] ?? 0) * 3600 + Number(parts[3]) * 60 + Number(parts[4])) : null;
}

const cssTime = (token: string): number | null => {
  const m = /^([+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?)(ms|s)$/i.exec(token);
  return m ? Number(m[1]) * (m[2]!.toLowerCase() === 'ms' ? 0.001 : 1) : null;
};

const seconds = (v: number): string => `${Math.round(v * 10000) / 10000}s`;

/** splits at `separator` outside of parentheses (cubic-bezier(), steps()) */
function splitOutside(text: string, separator: RegExp): string[] {
  const out: string[] = [];
  let depth = 0;
  let part = '';
  for (const ch of text) {
    if (ch === '(') depth++;
    if (ch === ')') depth--;
    if (depth === 0 && separator.test(ch)) {
      out.push(part);
      part = '';
    } else part += ch;
  }
  out.push(part);
  return out.map((p) => p.trim()).filter((p) => p !== '');
}

/** the CSS text of a file: style blocks and style attributes */
function cssParts(text: string): string[] {
  return [...[...text.matchAll(STYLE_BLOCK)].map((m) => m[2]!), ...[...text.matchAll(STYLE_ATTR)].map((m) => m[3]!)];
}

const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);

/** the common loop of the periods (seconds), to the millisecond; too long: the longest single one, `cut` says so */
export function commonLoop(periods: readonly number[], max = MAX_LOOP_S): { duration: number; cut: boolean } {
  const ms = periods.map((p) => Math.round(p * 1000)).filter((p) => p > 0);
  if (!ms.length) return { duration: 0, cut: false };
  let all = 1;
  for (const p of ms) {
    all = (all / gcd(all, p)) * p;
    if (all > max * 1000) return { duration: Math.min(max, Math.max(...ms) / 1000), cut: true };
  }
  return { duration: all / 1000, cut: false };
}

export function analyzeSvgAnimation(text: string): SvgAnimation {
  const periods: number[] = [];
  const problems = new Set<string>();
  let smil = false;
  let css = false;
  const clean = text.replace(/<!--[\s\S]*?-->/g, '');
  for (const m of clean.matchAll(SMIL_TAG)) {
    smil = true;
    const dur = clockValue(attr(m[2]!, 'dur') ?? '');
    if (dur !== null && dur > 0) periods.push(dur);
    for (const b of (attr(m[2]!, 'begin') ?? '').split(';')) if (b.trim() && clockValue(b) === null) problems.add('start animacji od zdarzenia lub od innej animacji (begin="…")');
  }
  for (const part of cssParts(clean)) {
    if (/@keyframes/.test(part)) css = true;
    // longhands: the direction doubles the period of the durations declared next to it
    const rules = part.includes('{') ? part.split('}') : [part];
    for (const rule of rules) {
      const alternate = /animation[\w-]*\s*:[^;{}]*\balternate\b/.test(rule);
      for (const d of rule.matchAll(CSS_DECLARATION)) {
        const name = d[1]!.replace('-webkit-', '');
        const value = d[3]!.replace(/!important/g, '');
        if (/var\(/.test(value)) problems.add('czas animacji w zmiennej CSS (var())');
        if (name === 'animation-direction' || name === 'animation-delay') continue;
        css = true;
        for (const item of splitOutside(value, /,/)) {
          const first = splitOutside(item, /\s/).map(cssTime).find((v) => v !== null);
          if (first) periods.push(alternate ? first * 2 : first);
        }
      }
    }
  }
  const kind = smil && css ? 'both' : smil ? 'smil' : css ? 'css' : 'none';
  const loop = commonLoop(periods);
  if (loop.cut) problems.add(`pętla dłuższa niż ${MAX_LOOP_S} s: powtarzam ${loop.duration} s (możesz wpisać własną długość)`);
  if (kind !== 'none' && !loop.duration) problems.add('nie znam długości pętli: wpisz ją ręcznie');
  return { kind, duration: loop.duration, problems: [...problems] };
}

function shiftDeclarations(css: string, t: number): string {
  return css.replace(CSS_DECLARATION, (all, name: string, colon: string, value: string) => {
    const plain = name.replace('-webkit-', '');
    if (plain === 'animation-duration' || plain === 'animation-direction' || /var\(/.test(value)) return all;
    const important = /!important/.test(value) ? ' !important' : '';
    const items = splitOutside(value.replace(/!important/g, ''), /,/);
    const shifted = items.map((item) => {
      if (plain === 'animation-delay') {
        const d = cssTime(item);
        return d === null ? item : seconds(d - t);
      }
      if (item === 'none') return item;
      // the shorthand: the first time is the duration, the second the delay
      const tokens = splitOutside(item, /\s/);
      const times = tokens.map((token, i) => [i, cssTime(token)] as const).filter(([, v]) => v !== null);
      if (!times.length) return item;
      if (times.length === 1) tokens.splice(times[0]![0] + 1, 0, seconds(-t));
      else tokens[times[1]![0]] = seconds(times[1]![1]! - t);
      return tokens.join(' ');
    });
    return `${name}${colon}${shifted.join(', ')}${important}`;
  });
}

/** the file as it looks `t` seconds into its animation, when drawn as a still picture */
export function shiftSvg(text: string, t: number): string {
  let out = text.replace(SMIL_TAG, (_all, tag: string, attrs: string, close: string) => {
    const begin = attr(attrs, 'begin');
    const list = (begin ?? '0s').split(';').filter((b) => b.trim() !== '');
    const moved = list.map((b) => {
      const v = clockValue(b);
      return v === null ? b : seconds(v - t);
    });
    const rest = attrs.replace(/(^|\s)begin\s*=\s*(?:"[^"]*"|'[^']*')/, '$1');
    return `<${tag}${rest.replace(/\s+$/, '')} begin="${moved.join(';')}"${close}>`;
  });
  if (!/@keyframes/.test(out)) return out;
  out = out.replace(STYLE_BLOCK, (_all, open: string, css: string, end: string) => `${open}${shiftDeclarations(css, t)}${end}`);
  out = out.replace(STYLE_ATTR, (_all, head: string, quote: string, css: string) => `${head}${quote}${shiftDeclarations(css, t)}${quote}`);
  // first rule of the document: the delay of the elements that set none (any other rule wins over it); and everything stands still
  return out.replace(/<svg\b[^>]*>/, (root) => `${root}<style>*{animation-delay:${seconds(-t)}}*,*::before,*::after{animation-play-state:paused !important}</style>`);
}

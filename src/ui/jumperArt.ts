// The jumper of the game as a picture for the menus: the sprites of a pose with their skis, dressed in an outfit. The sprites come
// from the renderer once (setJumperFrames); each part is its own <img>, so the styles of two outfits never mix.
import { extraSpecOf } from '../game/render/jumper/extra';
import { expectedSkiAngle } from '../game/render/jumper/figures';
import { serializeLook, withLook } from '../game/render/jumper/look';
import { skiFrameAngles } from '../game/render/jumper/skis';
import { VARIANT_BASE, skiBackFor, skiVariantFor } from '../game/render/jumper/skiArt';
import { skiVariantForId } from '../game/render/jumper/tween';
import type { JumperLook } from '../game/render/jumper/wardrobe';

export interface FigureFrame { n: number; w: number; h: number; pivotX: number; pivotY: number; svg: string }

let frames: ReadonlyMap<number, FigureFrame> = new Map();
let angles: ReadonlyMap<number, number> | null = null;
export function setJumperFrames(files: readonly FigureFrame[]): void {
  frames = new Map(files.map((f) => [f.n, f]));
  cache.clear();
}

/** the frames of the poses the menus show */
export const POSE = { flight: 111, inrun: 101, telemark: 114, cheer: 12050 } as const;

const cache = new Map<string, string>();

export function jumperFigure(look: JumperLook, pose: number = POSE.flight): string {
  const key = `${pose}@${serializeLook(look)}`;
  const known = cache.get(key);
  if (known) return known;
  if (!frames.has(pose)) return '';
  angles ??= skiFrameAngles();
  const extra = extraSpecOf.get(pose);
  const variant = !extra && pose >= 10000 ? skiVariantForId(pose) : skiVariantFor(pose);
  const angle = extra?.angle ?? expectedSkiAngle(pose);
  let ski = 71;
  let best = Infinity;
  for (const [f, a] of angles) if (f < 91 && Math.abs(a - angle) < best) [best, ski] = [Math.abs(a - angle), f];
  const back = skiBackFor(variant);
  const parts: { f: FigureFrame; x: number; y: number }[] = [];
  const put = (n: number, dy: number): void => {
    const f = frames.get(n);
    if (f) parts.push({ f, x: -f.pivotX, y: dy - f.pivotY });
  };
  if (back) put(VARIANT_BASE[back] + ski, -1);
  put(pose, -2);
  put(VARIANT_BASE[variant] + ski, -1);
  const x0 = Math.min(...parts.map((p) => p.x));
  const y0 = Math.min(...parts.map((p) => p.y));
  const w = Math.max(...parts.map((p) => p.x + p.f.w)) - x0;
  const h = Math.max(...parts.map((p) => p.y + p.f.h)) - y0;
  const pc = (v: number, of: number): string => `${((v / of) * 100).toFixed(2)}%`;
  const html = `<div class="jumper-fig" style="aspect-ratio:${w}/${h}">${parts.map(({ f, x, y }) =>
    `<img alt="" src="data:image/svg+xml,${encodeURIComponent(withLook(f.svg, look))}" style="left:${pc(x - x0, w)};top:${pc(y - y0, h)};width:${pc(f.w, w)};height:${pc(f.h, h)}">`).join('')}</div>`;
  if (cache.size > 60) cache.clear();
  cache.set(key, html);
  return html;
}

/** the figure on a piece of winter sky */
export const jumperTile = (look: JumperLook, pose?: number): string => `<div class="jumper-tile">${jumperFigure(look, pose)}</div>`;

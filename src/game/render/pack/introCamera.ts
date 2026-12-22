// The drive of the camera when a hill opens: from the whole hill to the jumper on the bar. Pure, no DOM.
// The camera of a frame is a place on the canvas (its share of the way, tx / ty) and a scale of the hill. A plane of depth p
// (its parallax) is scaled by 1 + (scale − 1)·p about the point (tx, ty) of the screen: the hill shrinks fully, the sky not at
// all, and a layer that covers the usual view covers this one too.
export interface IntroCamera {
  /** top left corner of the usual view at this place, grid px */
  gx: number;
  gy: number;
  /** share of the camera's way across the canvas, 0…1 */
  tx: number;
  ty: number;
  /** scale of the hill, 1 = usual */
  scale: number;
}
interface Size { w: number; h: number }

/** where the camera looks from afar (share of its way): the tower stays in the picture when the canvas is wider than the view */
const FROM = { x: 0.06, y: 0.5 };
const smooth = (u: number): number => u * u * u * (u * (6 * u - 15) + 10);

/** `to` = the usual camera at the jumper, `u` = 0 the whole hill … 1 the jumper */
export function introCamera(canvas: Size, fov: Size, to: { x: number; y: number }, u: number): IntroCamera {
  const e = smooth(Math.max(0, Math.min(1, u)));
  const far = Math.min(1, Math.max(fov.w / canvas.w, fov.h / canvas.h));
  const way = { x: Math.max(0, canvas.w - fov.w), y: Math.max(0, canvas.h - fov.h) };
  const tx = FROM.x + ((way.x ? to.x / way.x : 0) - FROM.x) * e;
  const ty = FROM.y + ((way.y ? to.y / way.y : 0) - FROM.y) * e;
  return { gx: tx * way.x, gy: ty * way.y, tx, ty, scale: far ** (1 - e) };
}

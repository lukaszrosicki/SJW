// Pure helper for SVG text (no DOM): rewriting the root element so one SVG can be rasterised at any size.

export interface RootAttrs {
  width?: number;
  height?: number;
  /** "x y w h" */
  viewBox?: string;
}

const num = (n: number): string => (Math.round(n * 1000) / 1000).toString();

/** Replaces width/height/viewBox on the first <svg> element (other attributes are kept). Works on hand-edited files too. */
export function setRootAttrs(svg: string, a: RootAttrs): string {
  return svg.replace(/<svg\b([^>]*)>/, (_m, attrs: string) => {
    let rest = attrs.replace(/\s+\/$/, '');
    if (a.width !== undefined) rest = rest.replace(/\swidth="[^"]*"/, '');
    if (a.height !== undefined) rest = rest.replace(/\sheight="[^"]*"/, '');
    if (a.viewBox !== undefined) rest = rest.replace(/\sviewBox="[^"]*"/, '');
    const add =
      (a.width !== undefined ? ` width="${num(a.width)}"` : '') +
      (a.height !== undefined ? ` height="${num(a.height)}"` : '') +
      (a.viewBox !== undefined ? ` viewBox="${a.viewBox}"` : '');
    return `<svg${rest}${add}>`;
  });
}

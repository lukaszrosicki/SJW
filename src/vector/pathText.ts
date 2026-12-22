/** the numbers of a path (Path.d: 0 move, 1 line, 2 cubic, 3 close) as the text of an SVG `d` */
export function pathText(d: ArrayLike<number>): string {
  const f = (v: number): string => String(Math.round(v * 100) / 100);
  let s = '';
  for (let i = 0; i < d.length; ) {
    const op = d[i++];
    const n = op === 0 || op === 1 ? 2 : op === 2 ? 6 : 0;
    s += 'MLCZ'[op as number];
    for (let k = 0; k < n; k++) s += `${k ? ' ' : ''}${f(d[i++] as number)}`;
  }
  return s;
}

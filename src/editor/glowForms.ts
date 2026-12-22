// The settings of one light (tab "Światła"): a beam, a row of lamps or a floodlight.
import { coneWidth, newMatrixBeam, MAX_MATRIX, type BeamForm, type BeamGlow, type Glow, type LampsGlow, type LongLamp, type MatrixGlow } from '../vector/glow';
import { addPoint, removePoint, withLength, withLine } from '../vector/glowEdit';
import { lampPlaces, rowLength } from '../vector/glowShapes';
import { field, h, numInput, selectOf, type Kid } from './dom';

export interface FormCtx {
  /** the light as it is now (a slider keeps changing it while the panel stays) */
  now: () => Glow;
  /** `done` = the gesture ended: the panel is drawn again */
  put: (g: Glow, done?: boolean) => void;
  /** the chosen point of a row */
  point: number;
  setPoint: (i: number) => void;
  /** the controls of the housing picture (upload, size) */
  housing: (m: MatrixGlow) => Kid[];
}

const slider = (label: string, value: number, min: number, max: number, unit: string, put: (v: number, done: boolean) => void, step = 1): HTMLElement => {
  const shown = Math.round(value / step) * step;
  const text = (v: number | string): string => `${Math.round(Number(v) * 10) / 10}${unit}`;
  const out = h('span', { class: 'note', textContent: text(shown), style: { width: '56px' } });
  // the stored value may lie outside the usual range (typed into the file): the slider then reaches it
  const i = h('input', { type: 'range', min: String(Math.min(min, shown)), max: String(Math.max(max, shown)), step: String(step), value: String(shown), style: { flex: '1' } });
  i.addEventListener('input', () => {
    out.textContent = text(i.value);
    put(Number(i.value), false);
  });
  i.addEventListener('change', () => put(Number(i.value), true));
  return field(label, i, out);
};

const check = (label: string, on: boolean, set: (v: boolean) => void): HTMLElement =>
  h('label', { style: { width: 'auto' } }, [h('input', { type: 'checkbox', checked: on, onchange: (e: Event) => set((e.target as HTMLInputElement).checked) }), ` ${label}`]);

export { check as checkBox, slider as rangeField };

const xy = (label: string, x: number, y: number, put: (x: number, y: number) => void): HTMLElement =>
  field(label, numInput(x, (v) => put(v, y), { step: 1, width: 80 }), numInput(y, (v) => put(x, v), { step: 1, width: 80 }));

/** the trapezoid of a beam: length, widths, softness, falloff; the beam is a light or part of a floodlight */
function beamRows(form: () => BeamForm & { tx: number; ty: number }, from: () => { x: number; y: number }, set: (patch: Partial<BeamForm> | { tx: number; ty: number }, done: boolean) => void): HTMLElement[] {
  const b = form();
  const src = from();
  const length = Math.hypot(b.tx - src.x, b.ty - src.y);
  return [
    slider('długość', length, 10, 900, ' px', (v, done) => {
      const s = from();
      const moved = withLength(form(), s.x, s.y, v);
      set({ tx: moved.tx, ty: moved.ty }, done);
    }),
    slider('szer. u źródła', b.w0, 0, 120, ' px', (v, done) => set({ w0: v }, done), 0.2),
    slider('szer. na końcu', b.w1, 0, 600, ' px', (v, done) => set({ w1: v }, done)),
    slider('miękkość', b.softness * 100, 0, 100, '%', (v, done) => set({ softness: v / 100 }, done)),
    slider('zanik', b.falloff * 100, 0, 100, '%', (v, done) => set({ falloff: v / 100 }, done)),
    h('div', { class: 'row' }, [h('span', { class: 'note', textContent: 'szerokość na końcu jak stożek:' }), ...[12, 28, 45].map((deg) => h('button', { textContent: `${deg}°`, onclick: () => set({ w1: coneWidth(Math.hypot(form().tx - from().x, form().ty - from().y), deg) }, true) }))]),
    h('div', { class: 'note', textContent: 'zanik: 0% = równo do końca, 50% = gaśnie na końcu, 100% = gaśnie w połowie' }),
  ];
}

function beamForm(c: FormCtx, g: BeamGlow): HTMLElement[] {
  const now = (): BeamGlow => c.now() as BeamGlow;
  return [
    ...beamRows(now, now, (patch, done) => c.put({ ...now(), ...patch }, done)),
    xy('źródło x, y', g.x, g.y, (x, y) => c.put({ ...now(), x, y })),
    xy('cel x, y', g.tx, g.ty, (tx, ty) => c.put({ ...now(), tx, ty })),
  ];
}

/** round or elongated lamps; `fixed`: the angle is always fixed (in a floodlight it is measured from its rows) */
function shapeRows(long: () => LongLamp | undefined, set: (v: LongLamp | undefined, done: boolean) => void, inRow: boolean): HTMLElement[] {
  const l = long();
  const rows: HTMLElement[] = [
    field('kształt lampki', selectOf([['round', 'okrągła'], ['long', 'podłużna']], l ? 'long' : 'round', (v) => set(v === 'long' ? { length: 8, thickness: 1.6 } : undefined, true))),
  ];
  if (!l) return rows;
  const patch = (p: Partial<LongLamp>, done: boolean): void => set({ ...long()!, ...p }, done);
  rows.push(
    slider('długość lampki', l.length, 1, 60, ' px', (v, done) => patch({ length: v }, done), 0.5),
    slider('grubość', l.thickness, 0.4, 12, ' px', (v, done) => patch({ thickness: v }, done), 0.2),
  );
  if (inRow) {
    rows.push(field('obrót', selectOf([['along', 'zgodny z linią'], ['fixed', 'stały']], l.angle === undefined ? 'along' : 'fixed', (v) => {
      const next = { ...long()! };
      if (v === 'along') delete next.angle;
      else next.angle = 0;
      set(next, true);
    })));
  }
  if (!inRow || l.angle !== undefined) rows.push(slider(inRow ? 'kąt (stały)' : 'kąt w matrycy', l.angle ?? 0, -90, 90, '°', (v, done) => patch({ angle: v }, done)));
  return rows;
}

/** the optional field set or taken out */
function withOptional<T extends object, K extends keyof T>(g: T, key: K, value: T[K] | undefined): T {
  const next = { ...g };
  if (value === undefined) delete next[key];
  else next[key] = value;
  return next;
}

function lampsForm(c: FormCtx, g: LampsGlow): HTMLElement[] {
  const now = (): LampsGlow => c.now() as LampsGlow;
  const set = (patch: Partial<LampsGlow>, done = true): void => c.put(withLine({ ...now(), ...patch }), done);
  const point = Math.min(c.point, g.points.length - 1);
  const p = g.points[point];
  return [
    field('linia', selectOf([['line', 'łamana'], ['smooth', 'gładka krzywa']], g.curve, (v) => set({ curve: v as LampsGlow['curve'] }))),
    field('odstępy', selectOf([['count', 'liczba lamp od końca do końca'], ['gap', 'co tyle pikseli']], g.gap ? 'gap' : 'count', (v) => {
      const places = lampPlaces(now());
      if (v === 'gap') {
        const gap = places.length > 1 ? Math.max(2, Math.round((rowLength(now()) / (places.length - 1)) * 10) / 10) : 12;
        c.put(withLine({ ...now(), gap }));
      } else c.put(withLine(withOptional({ ...now(), count: places.length }, 'gap', undefined)));
    })),
    g.gap
      ? slider('co ile', g.gap, 2, 120, ' px', (v, done) => set({ gap: v }, done), 0.5)
      : slider('liczba', g.count, 1, 80, '', (v, done) => set({ count: v }, done)),
    h('div', { class: 'note', textContent: `lamp: ${lampPlaces(g).length} · długość linii ${Math.round(rowLength(g))} px` }),
    ...shapeRows(() => now().long, (v, done) => c.put(withOptional(now(), 'long', v), done), true),
    ...(g.long ? [] : [
      slider('rozmiar lampki', g.size ?? Math.max(0.6, g.radius * 0.17), 0.4, 10, ' px', (v, done) => set({ size: v }, done), 0.1),
    ]),
    slider('poświata', g.radius, 1, 40, ' px', (v, done) => set({ radius: v }, done)),
    h('div', { class: 'row' }, [
      h('b', { textContent: `Punkty linii (${g.points.length})` }),
      h('button', { textContent: '+ punkt', title: 'w połowie odcinka za zaznaczonym punktem; za ostatnim: przedłużenie', onclick: () => {
        const next = addPoint(now(), point);
        c.setPoint(next.index);
        c.put(next.glow);
      } }),
      h('button', { textContent: '− punkt', title: 'usuwa zaznaczony punkt', disabled: g.points.length <= (g.gap || g.count > 1 ? 2 : 1), onclick: () => {
        c.setPoint(Math.max(0, point - 1));
        c.put(removePoint(now(), point));
      } }),
    ]),
    ...(p ? [xy(`punkt ${point + 1} x, y`, p[0], p[1], (x, y) => c.put({ ...now(), points: now().points.map((q, i) => (i === point ? [x, y] : q)) }))] : []),
    h('div', { class: 'note', textContent: 'W podglądzie: przeciągaj punkty; dwuklik na linii dodaje punkt, dwuklik na punkcie go usuwa. Kropka pod linią przesuwa całość.' }),
  ];
}

function matrixForm(c: FormCtx, g: MatrixGlow): HTMLElement[] {
  const now = (): MatrixGlow => c.now() as MatrixGlow;
  const set = (patch: Partial<MatrixGlow>, done = true): void => c.put({ ...now(), ...patch }, done);
  const whole = (v: number): number => Math.max(1, Math.min(MAX_MATRIX, Math.round(v)));
  const b = g.beam;
  return [
    field('rzędy × kolumny', numInput(g.rows, (v) => set({ rows: whole(v) }), { step: 1, min: 1, max: MAX_MATRIX, width: 56 }), '×',
      numInput(g.cols, (v) => set({ cols: whole(v) }), { step: 1, min: 1, max: MAX_MATRIX, width: 56 }), h('span', { class: 'note', textContent: `${g.rows * g.cols} lamp, jedno źródło` })),
    slider('rozstaw w poziomie', g.gapX, 1, 40, ' px', (v, done) => set({ gapX: v }, done), 0.5),
    slider('rozstaw w pionie', g.gapY, 1, 40, ' px', (v, done) => set({ gapY: v }, done), 0.5),
    ...shapeRows(() => now().long, (v, done) => c.put(withOptional(now(), 'long', v), done), false),
    ...(g.long ? [] : [slider('rozmiar lampki', g.size, 0.4, 10, ' px', (v, done) => set({ size: v }, done), 0.1)]),
    slider('obrót', g.angle, -180, 180, '°', (v, done) => set({ angle: v }, done)),
    slider('poświata', g.radius, 0, 80, ' px', (v, done) => set({ radius: v }, done)),
    xy('środek x, y', g.x, g.y, (x, y) => {
      const m = now();
      c.put({ ...m, x, y, ...(m.beam ? { beam: { ...m.beam, tx: m.beam.tx + x - m.x, ty: m.beam.ty + y - m.y } } : {}) });
    }),
    h('div', { class: 'row' }, [check('własny snop', !!b, (v) => c.put(withOptional(now(), 'beam', v ? newMatrixBeam(now()) : undefined)))]),
    ...(b ? [
      slider('siła snopa', b.strength * 100, 0, 100, '%', (v, done) => set({ beam: { ...now().beam!, strength: v / 100 } }, done)),
      ...beamRows(() => now().beam!, now, (patch, done) => set({ beam: { ...now().beam!, ...patch } }, done)),
      xy('cel snopa x, y', b.tx, b.ty, (tx, ty) => set({ beam: { ...now().beam!, tx, ty } })),
    ] : []),
    h('b', { textContent: 'Obudowa (własny SVG)' }),
    h('div', { class: 'col' }, c.housing(g)),
  ];
}

export const lightForm = (c: FormCtx, g: Glow): HTMLElement[] => (g.kind === 'beam' ? beamForm(c, g) : g.kind === 'lamps' ? lampsForm(c, g) : matrixForm(c, g));

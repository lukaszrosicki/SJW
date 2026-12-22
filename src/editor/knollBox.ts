// The editor box "Wzór na buli" (tab "Wektor"): the patterns of dots on the white side of the landing hill, where they lie,
// a small grid editor (click or drag to paint and to erase) and the import of an SVG drawing, which becomes dots (DOM).
import { field, h, numInput, selectOf } from './dom';
import { KNOLL_LIMITS, KNOLL_PRESETS, TEXT_MAX, fitGrid, newKnoll, planKnoll, textDots, type KnollPattern } from '../vector/hill2/knoll';
import { readHill } from '../vector/hill2/adapter';
import { checkSvgLayer, loadSvgPicture } from '../vector/svgLayers';
import type { BoxCtx } from './structureBox';

/** a cell of an imported drawing gets a dot when this part of it is painted */
const COVER = 0.35;
const SAMPLES = 4;

/** an SVG drawing as a grid `cols` wide with the drawing's own proportions: dark or coloured paint = dot, white and empty = none */
export async function dotsFromSvg(text: string, cols: number): Promise<string[]> {
  const { img, size } = await loadSvgPicture(text);
  const ratio = size ? size.h / size.w : 0.5;
  const rows = Math.max(KNOLL_LIMITS.rows[0], Math.min(KNOLL_LIMITS.rows[1], Math.round(cols * ratio)));
  const canvas = document.createElement('canvas');
  canvas.width = cols * SAMPLES;
  canvas.height = rows * SAMPLES;
  const g = canvas.getContext('2d', { willReadFrequently: true })!;
  // the drawing keeps its proportions also when the number of rows was clamped
  const scale = Math.min(canvas.width, canvas.height / ratio);
  g.drawImage(img, (canvas.width - scale) / 2, (canvas.height - scale * ratio) / 2, scale, scale * ratio);
  URL.revokeObjectURL(img.src);
  const px = g.getImageData(0, 0, canvas.width, canvas.height).data;
  return Array.from({ length: rows }, (_, y) =>
    Array.from({ length: cols }, (_c, x) => {
      let on = 0;
      for (let j = 0; j < SAMPLES; j++) {
        for (let i = 0; i < SAMPLES; i++) {
          const k = ((y * SAMPLES + j) * canvas.width + x * SAMPLES + i) * 4;
          const light = 0.2126 * px[k]! + 0.7152 * px[k + 1]! + 0.0722 * px[k + 2]!;
          if (px[k + 3]! > 110 && light < 235) on++;
        }
      }
      return on >= SAMPLES * SAMPLES * COVER ? '#' : '.';
    }).join(''),
  );
}

function gridEditor(c: BoxCtx, p: KnollPattern, put: (dots: string[]) => void): HTMLElement {
  const cols = p.dots[0]!.length;
  const rows = p.dots.length;
  const cell = Math.max(3, Math.min(12, Math.floor(300 / cols)));
  const grid = p.dots.map((r) => [...r]);
  const canvas = h('canvas', { width: cols * cell, height: rows * cell, style: { display: 'block', maxWidth: '100%', background: '#fff', cursor: 'crosshair', touchAction: 'none' } });
  const g = canvas.getContext('2d')!;
  const paintCell = (x: number, y: number): void => {
    g.fillStyle = '#ffffff';
    g.fillRect(x * cell, y * cell, cell, cell);
    g.fillStyle = '#e4e9f2';
    g.fillRect(x * cell + cell - 1, y * cell, 1, cell);
    g.fillRect(x * cell, y * cell + cell - 1, cell, 1);
    if (grid[y]![x] !== '#') return;
    g.fillStyle = p.color;
    g.beginPath();
    g.arc((x + 0.5) * cell, (y + 0.5) * cell, cell * 0.44, 0, Math.PI * 2);
    g.fill();
  };
  grid.forEach((r, y) => r.forEach((_v, x) => paintCell(x, y)));
  /** what the running stroke paints (set by its first cell) and the cell it was at last */
  let brush: '#' | '.' | null = null;
  let last: [number, number] | null = null;
  const apply = (e: PointerEvent): void => {
    const box = canvas.getBoundingClientRect();
    const x = Math.floor(((e.clientX - box.left) / box.width) * cols);
    const y = Math.floor(((e.clientY - box.top) / box.height) * rows);
    if (x < 0 || y < 0 || x >= cols || y >= rows) return;
    brush ??= grid[y]![x] === '#' ? '.' : '#';
    // a quick pointer jumps over cells: all of them between the last one and this one belong to the stroke
    const [fx, fy] = last ?? [x, y];
    last = [x, y];
    const steps = Math.max(1, Math.abs(x - fx), Math.abs(y - fy));
    let changed = false;
    for (let i = 0; i <= steps; i++) {
      const cx = Math.round(fx + ((x - fx) * i) / steps);
      const cy = Math.round(fy + ((y - fy) * i) / steps);
      if (grid[cy]![cx] === brush) continue;
      grid[cy]![cx] = brush;
      paintCell(cx, cy);
      changed = true;
    }
    if (!changed) return;
    put(grid.map((r) => r.join('')));
    c.peek();
  };
  canvas.addEventListener('pointerdown', (e) => {
    canvas.setPointerCapture(e.pointerId);
    brush = null;
    last = null;
    apply(e);
  });
  canvas.addEventListener('pointermove', (e) => { if (canvas.hasPointerCapture(e.pointerId)) apply(e); });
  canvas.addEventListener('pointerup', () => { brush = null; c.commit(); });
  return canvas;
}

function patternRows(c: BoxCtx, index: number): HTMLElement {
  const r = c.recipe;
  const p = r.knoll![index]!;
  const set = (patch: Partial<KnollPattern>, done = true): void => {
    r.knoll = r.knoll!.map((x, i) => (i === index ? { ...x, ...patch } : x));
    if (done) c.commit();
    else c.peek();
  };
  const slider = (label: string, value: number, min: number, max: number, unit: string, patch: (v: number) => Partial<KnollPattern>): HTMLElement => {
    const out = h('span', { class: 'note', textContent: `${Math.round(value)}${unit}`, style: { width: '52px' } });
    const i = h('input', { type: 'range', min: String(min), max: String(max), step: '1', value: String(Math.round(value)), style: { flex: '1' } });
    i.addEventListener('input', () => {
      out.textContent = `${i.value}${unit}`;
      set(patch(Number(i.value)), false);
    });
    i.addEventListener('change', () => c.commit());
    return field(label, i, out);
  };
  const colour = h('input', { type: 'color', value: p.color.toLowerCase(), style: { width: '44px', padding: '0' } });
  colour.addEventListener('input', () => set({ color: colour.value.toUpperCase() }, false));
  colour.addEventListener('change', () => set({ color: colour.value.toUpperCase() }));
  const cols = p.dots[0]!.length;
  const words = h('input', { type: 'text', value: p.text ?? '', maxLength: TEXT_MAX, placeholder: 'np. SJW' });
  words.addEventListener('change', () => {
    const text = words.value.trim();
    if (!text) return set({ text: undefined });
    const dots = textDots(text);
    // wide enough for the letters to read: about half a metre per dot
    set({ text, dots, width: Math.max(p.width, Math.round(dots[0]!.length * 0.5)) });
  });
  const geo = c.frame ? readHill(c.frame) : null;
  const plan = geo ? planKnoll(p, geo) : null;
  const file = h('input', { type: 'file', accept: '.svg,image/svg+xml', style: { display: 'none' } });
  file.addEventListener('change', () => {
    const f = file.files?.[0];
    file.value = '';
    if (!f) return;
    void f.text().then(async (text) => {
      const check = checkSvgLayer(text);
      if (!check.ok) {
        c.status(`plik odrzucony: ${check.errors.join(', ')}`, 'bad');
        return;
      }
      const dots = await dotsFromSvg(text, cols);
      if (!dots.some((row) => row.includes('#'))) {
        c.status('w rysunku nie ma nic ciemnego ani kolorowego: z białych i pustych miejsc nie powstają kropki', 'warn');
        return;
      }
      set({ dots, text: undefined });
      c.status(`rysunek zamieniony na kropki ${dots[0]!.length}×${dots.length}`, 'ok');
    });
  });
  return h('div', { class: 'col', style: { display: 'flex', flexDirection: 'column', gap: '4px', borderTop: '1px solid #ffffff22', paddingTop: '6px' } }, [
    h('b', { textContent: `Wzór ${index + 1}` }),
    slider('od progu', p.at, 0, Math.round((geo?.hs ?? 150) * 1.2), ' m', (v) => ({ at: v })),
    slider('długość', p.width, 2, Math.max(20, Math.round((geo?.kr ?? 120) * 0.5)), ' m', (v) => ({ width: v })),
    slider('w pasie', p.depth * 100, 0, 100, '%', (v) => ({ depth: v / 100 })),
    slider('kropka', p.dot * 100, 40, 160, '%', (v) => ({ dot: v / 100 })),
    slider('obrót', p.angle ?? 0, -90, 90, '°', (v) => ({ angle: v || undefined })),
    field('napis', words, h('span', { class: 'note', textContent: 'zamiast rysunku' })),
    field('kolor', colour),
    field(
      'siatka',
      numInput(cols, (v) => set({ dots: fitGrid(p.dots, Math.round(Math.max(KNOLL_LIMITS.cols[0], Math.min(KNOLL_LIMITS.cols[1], v))), p.dots.length) }), { step: 2, min: KNOLL_LIMITS.cols[0], max: KNOLL_LIMITS.cols[1], width: 56 }),
      numInput(p.dots.length, (v) => set({ dots: fitGrid(p.dots, cols, Math.round(Math.max(KNOLL_LIMITS.rows[0], Math.min(KNOLL_LIMITS.rows[1], v)))) }), { step: 1, min: KNOLL_LIMITS.rows[0], max: KNOLL_LIMITS.rows[1], width: 56 }),
      h('span', { class: 'note', textContent: 'kolumny × wiersze' }),
    ),
    gridEditor(c, p, (dots) => set({ dots }, false)),
    ...(plan?.shrunk ? [h('div', { class: 'note', textContent: 'Biały pas jest tu za płytki na taką długość: wzór jest rysowany mniejszy. Pomoże mniej wierszy albo szerszy pas (karta „Linie”, linia śniegu).' })] : []),
    ...(geo && !plan ? [h('div', { class: 'warn', textContent: 'Tak daleko zeskok nie sięga: wzoru nie widać.' })] : []),
    h('div', { class: 'row' }, [
      selectOf([['', 'wstaw gotowy…'], ...KNOLL_PRESETS.map((x) => [x.id, x.label] as [string, string])], '', (v) => {
        const preset = KNOLL_PRESETS.find((x) => x.id === v);
        if (preset) set({ dots: preset.dots(), text: undefined });
      }),
      h('button', { textContent: 'z pliku SVG', title: 'rysunek zamieniany na kropki; liczba kolumn jak w polu „siatka”', onclick: () => file.click() }),
      file,
      h('button', { textContent: 'usuń wzór', onclick: () => {
        r.knoll = r.knoll!.filter((_x, i) => i !== index);
        if (!r.knoll.length) delete r.knoll;
        c.commit();
      } }),
    ]),
  ]);
}

export function knollBox(c: BoxCtx): HTMLElement {
  const list = c.recipe.knoll ?? [];
  const kr = c.frame?.input.kr ?? 120;
  return h('details', { class: 'box' }, [
    h('summary', { textContent: `Wzór na buli (kropki)${list.length ? ` · ${list.length}` : ''}` }),
    ...list.map((_p, i) => patternRows(c, i)),
    h('div', { class: 'row' }, [h('button', { textContent: '+ wzór', disabled: list.length >= KNOLL_LIMITS.patterns, onclick: () => {
      c.recipe.knoll = [...list, newKnoll(Math.round(kr * (0.35 + 0.18 * list.length)))];
      c.commit();
    } })]),
    h('div', { class: 'note', textContent: 'Wzór z małych punktów na białym boku zeskoku, układany wzdłuż stoku. W siatce kliknięcie lub przeciągnięcie maluje, a zaczęte na kropce zmazuje. Skoczek leci w prawo. Latem domyślna zieleń zmienia się w biel.' }),
  ]);
}

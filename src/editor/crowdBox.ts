// The panel of a "kibice" layer in the tab "Warstwy": how full the stands are, where the spectators stand (areas with rows and
// single lines, dragged in the preview) and which figures they are (the built-in ones or the user's own sets).
import type { Attendance } from '../audio/catalogue';
import { ATTENDANCES } from '../audio/settings';
import {
  MAX_BLOCKS, MAX_FIGURES, MAX_ROWS, newBlockId, pickCrowdSet, takenSeats, fillOf, type CrowdBlock, type CrowdCfg, type CrowdFigure, type CrowdSet, type FigurePicture, type XY,
} from '../vector/crowd/model';
import { DEFAULT_CROWD_ANIM, DURING_KINDS, REACTIONS, crowdGroups, type CrowdAnim, type CrowdDuring, type CrowdReaction } from '../vector/crowd/anim';
import { crowdShapes, figuresFor } from '../vector/crowd/model';
import type { Reaction } from '../audio/catalogue';
import { SPRITE_BLOCKS, allSeats, seatSprites, standsRect, standsShown } from '../vector/crowd/scene';
import { crowdHost, layerList, mayHostCrowd } from '../vector/layerModel';
import { SEASONS, WEATHERS, type LightStyleId, type SeasonId, type WeatherId } from '../vector/light/styles';
import type { VectorRecipe } from '../vector/recipe';
import { checkSvgLayer } from '../vector/svgLayers';
import { analyzeSvgAnimation } from '../vector/anim/svgTime';
import type { VecLayerId } from '../vector/types';
import { field, h, numInput, selectOf } from './dom';

/** what the tab keeps between redraws of the panel */
export interface CrowdUi {
  /** how full the stands are in the previews of this tab; null = as the hill says */
  stands: Attendance | null;
  /** the block whose handles are marked */
  block: number | null;
  handles: boolean;
  add: { season: SeasonId | ''; weather: WeatherId | '' };
  /** a reaction being tried out in the preview */
  reaction: CrowdReaction | null;
}

export const newCrowdUi = (): CrowdUi => ({ stands: null, block: null, handles: true, add: { season: '', weather: '' }, reaction: null });

const REACTION_BUTTONS: readonly [Reaction, string][] = [['weak', 'słaby skok'], ['good', 'dobry'], ['great', 'bardzo dobry'], ['record', 'rekord'], ['fall', 'upadek']];

/** is a tried-out reaction still on (the preview has to keep moving)? */
export const reactionRuns = (r: CrowdReaction | null): boolean => !!r && performance.now() / 1000 - r.at < REACTIONS[r.kind].seconds + 1;

export interface CrowdBoxOpts {
  r: VectorRecipe;
  id: VecLayerId;
  /** size of the layer (the same as that of the stands), layer px */
  size: { w: number; h: number };
  hill: string;
  /** the hill's own field, shared with the sound */
  attendance: Attendance;
  setAttendance: (v: Attendance) => void;
  style: LightStyleId;
  ui: CrowdUi;
  /** changes the crowd of the layer */
  edit: (change: (c: CrowdCfg) => void) => void;
  /** redraw the panel and the picture without changing the hill */
  redraw: () => void;
  /** saves an uploaded file; false when it was refused */
  upload: (name: string, text: string) => Promise<boolean>;
  url: (file: string) => string;
  /** the middle of what the preview shows, layer px */
  centre: () => { x: number; y: number };
  status: (text: string, level?: 'ok' | 'warn' | 'bad') => void;
}

const round = (v: number, d = 2): number => Math.round(v * 10 ** d) / 10 ** d;
const setLabel = (s: Pick<CrowdSet, 'season' | 'weather'>): string =>
  [s.season ? SEASONS.find((x) => x.id === s.season)!.label : null, s.weather ? WEATHERS.find((x) => x.id === s.weather)!.label : null].filter(Boolean).join(' · ') || 'zestaw na pozostałe warunki';

/** a new block in the middle of the preview, sized in layer px (the jumper is about 8 px tall) */
export function newBlock(kind: CrowdBlock['kind'], c: CrowdCfg, rect: { x: number; y: number; w: number; h: number }, at: { x: number; y: number }): CrowdBlock {
  const uv = (x: number, y: number): XY => [(x - rect.x) / rect.w, (y - rect.y) / rect.h];
  const points = kind === 'line'
    ? [uv(at.x - 50, at.y), uv(at.x + 50, at.y)]
    : [uv(at.x - 45, at.y - 12), uv(at.x + 45, at.y - 12), uv(at.x + 55, at.y + 12), uv(at.x - 55, at.y + 12)];
  return { id: newBlockId(c), kind, points, rows: kind === 'line' ? 1 : 4, size: 9 / rect.h, spacing: 4 / rect.w, jitter: 0.4, far: kind === 'line' ? 1 : 0.85 };
}

export function crowdBox(o: CrowdBoxOpts): HTMLElement {
  const crowd = o.r.extra!.find((l) => l.id === o.id)!.crowd!;
  const host = crowdHost(o.r, crowd);
  const rect = standsRect(o.r, crowd, o.size);
  const seats = allSeats(o.r, o.id, o.size);
  const stands = seatSprites(o.r, crowd);
  const shown = o.ui.stands ?? o.attendance;
  const count = takenSeats(seats, fillOf(crowd, shown)).length;
  const attendanceOpts = ATTENDANCES.map(([v, l]) => [v, l] as [string, string]);
  const box = h('div', { class: 'col', style: { display: 'flex', flexDirection: 'column', gap: '4px' } }, [h('b', { textContent: 'Kibice' })]);

  box.append(
    field('trybuny w skoczni', selectOf(attendanceOpts, o.attendance, (v) => o.setAttendance(v as Attendance)), h('span', { class: 'note', textContent: 'to samo pole co dla dźwięku (karta „12 · Dźwięk”)' })),
    ...(o.attendance === 'empty' ? [h('div', { class: 'warn', textContent: 'W skoczni trybuny są puste: w grze nie będzie ani kibiców, ani ich dźwięku.' })] : []),
    field('w podglądzie tej karty', selectOf([['', `jak w skoczni (${ATTENDANCES.find(([v]) => v === o.attendance)![1]})`], ...attendanceOpts], o.ui.stands ?? '', (v) => {
      o.ui.stands = (v || null) as Attendance | null;
      o.redraw();
    })),
    field('zajęte miejsca, %', h('span', { class: 'note', textContent: 'mało ludzi' }), numInput(round(crowd.few * 100, 0), (v) => o.edit((c) => { c.few = v / 100; }), { step: 5, min: 0, max: 100 }),
      h('span', { class: 'note', textContent: 'pełne' }), numInput(round(crowd.full * 100, 0), (v) => o.edit((c) => { c.full = v / 100; }), { step: 5, min: 0, max: 100 })),
    h('div', { class: 'note', textContent: `miejsc: ${seats.length} · w podglądzie kibiców: ${count}. Pełniejsza trybuna tylko dosadza nowych, nikt się nie przesiada.` }),
    field('warstwa trybun', selectOf(layerList(o.r).filter((l) => mayHostCrowd(o.r, l.id) && l.id !== 'hill' && l.id !== 'sky').map((l) => [l.id, l.label] as [string, string]), host, (v) => o.edit((c) => { c.host = v as VecLayerId; }))),
    h('div', { class: 'note', textContent: 'Kibice mają tę samą paralaksę i ruch co trybuny. Ich miejsca i wielkość są liczone od obrazu trybun: przesunięcie i skala obrazu zabierają ich ze sobą. Barierkę, która ma zasłaniać nogi, daj na osobną warstwę nad tą.' }),
    h('label', { style: { width: 'auto' } }, [h('input', { type: 'checkbox', checked: !!crowd.fromSprites, onchange: (e: Event) => o.edit((c) => { if ((e.target as HTMLInputElement).checked) c.fromSprites = true; else delete c.fromSprites; }) }), ' także na trybunach z generatora sprite\'ów (miejsca podaje sama trybuna, barierka zasłania nogi)']),
    ...(crowd.fromSprites ? [h('div', { class: 'note', textContent: `trybun z generatora na warstwie: ${stands.length}, miejsc na nich: ${seats.filter((s) => s.block >= SPRITE_BLOCKS).length}` })] : []),
    ...(!o.r.files?.[host] && !crowd.fromSprites ? [h('div', { class: 'warn', textContent: 'Warstwa trybun nie ma obrazu z pliku: miejsca liczą się od całej warstwy.' })] : []),
    ...(!standsShown(o.r, crowd, o.style) ? [h('div', { class: 'warn', textContent: 'W tych warunkach trybuny są ukryte, więc kibiców też nie widać.' })] : []),
  );

  // ---- where they stand
  const add = (kind: CrowdBlock['kind']): void => o.edit((c) => {
    const b = newBlock(kind, c, rect, o.centre());
    c.blocks.push(b);
    o.ui.block = b.id;
    o.ui.handles = true;
  });
  box.append(
    h('b', { textContent: `Miejsca (${crowd.blocks.length})` }),
    h('div', { class: 'row' }, [
      h('button', { textContent: '+ pole (rzędy)', title: 'czworokąt: dobre na trapezowe trybuny', disabled: crowd.blocks.length >= MAX_BLOCKS, onclick: () => add('area') }),
      h('button', { textContent: '+ linia (jeden rząd)', disabled: crowd.blocks.length >= MAX_BLOCKS, onclick: () => add('line') }),
      h('label', { style: { width: 'auto' } }, [h('input', { type: 'checkbox', checked: o.ui.handles, onchange: (e: Event) => { o.ui.handles = (e.target as HTMLInputElement).checked; o.redraw(); } }), ' uchwyty w podglądzie']),
    ]),
    h('div', { class: 'note', textContent: 'Nowe miejsce staje na środku kadru. W podglądzie przeciągasz rogi (punkty, w których stoją stopy: górna krawędź to najdalszy rząd) albo całe pole.' }),
  );
  crowd.blocks.forEach((b, i) => {
    const put = (patch: Partial<CrowdBlock>): void => o.edit((c) => { c.blocks = c.blocks.map((x) => (x.id === b.id ? { ...x, ...patch } : x)); });
    const px = (u: number, from: number, span: number): number => round(from + u * span, 1);
    const names = b.kind === 'line' ? ['początek', 'koniec'] : ['lewy górny', 'prawy górny', 'prawy dolny', 'lewy dolny'];
    const point = (k: number, axis: 0 | 1, v: number): void => {
      const points = b.points.map((p) => [...p] as XY);
      points[k]![axis] = (v - (axis ? rect.y : rect.x)) / (axis ? rect.h : rect.w);
      put({ points });
    };
    box.append(h('div', { class: 'box', style: o.ui.block === b.id ? { borderColor: '#ffd23f' } : {} }, [
      h('div', { class: 'row' }, [
        h('button', { class: o.ui.block === b.id ? 'primary' : '', textContent: `${b.kind === 'line' ? 'linia' : 'pole'} ${i + 1}`, onclick: () => { o.ui.block = b.id; o.redraw(); } }),
        h('span', { class: 'note', textContent: `miejsc ${seats.filter((s) => s.block === b.id).length}` }),
        h('button', { textContent: 'powiel', disabled: crowd.blocks.length >= MAX_BLOCKS, onclick: () => o.edit((c) => {
          const copy = { ...b, id: newBlockId(c), points: b.points.map(([u, v]) => [u, v + (b.size * 1.5)] as XY) };
          c.blocks.push(copy);
          o.ui.block = copy.id;
        }) }),
        h('button', { textContent: 'usuń', onclick: () => o.edit((c) => { c.blocks = c.blocks.filter((x) => x.id !== b.id); }) }),
      ]),
      ...(b.kind === 'area' ? [field('liczba rzędów', numInput(b.rows, (v) => put({ rows: v }), { step: 1, min: 1, max: MAX_ROWS }))] : []),
      field('wysokość figury, px', numInput(round(b.size * rect.h), (v) => put({ size: v / rect.h }), { step: 0.5, min: 2, max: 400 })),
      field('odstęp w rzędzie, px', numInput(round(b.spacing * rect.w), (v) => put({ spacing: v / rect.w }), { step: 0.5, min: 1, max: 400 })),
      field('nierówność, %', numInput(round(b.jitter * 100, 0), (v) => put({ jitter: v / 100 }), { step: 10, min: 0, max: 100 })),
      ...(b.kind === 'area' ? [field('najdalszy rząd, %', numInput(round(b.far * 100, 0), (v) => put({ far: v / 100 }), { step: 5, min: 20, max: 100 }), h('span', { class: 'note', textContent: 'wielkość i odstęp wobec najbliższego' }))] : []),
      h('details', {}, [
        h('summary', { textContent: 'punkty (px warstwy)', style: { background: 'none', padding: '4px 0' } }),
        ...b.points.map(([u, v], k) => field(names[k]!, numInput(px(u, rect.x, rect.w), (x) => point(k, 0, x), { step: 1 }), numInput(px(v, rect.y, rect.h), (y) => point(k, 1, y), { step: 1 }))),
      ]),
    ]));
  });

  box.append(motionBox(o, crowd, crowdGroups(crowdShapes(takenSeats(seats, crowd.full), figuresFor(crowd, o.style))).length));
  box.append(figuresBox(o, crowd));
  return box;
}

/** the movement during the jump and the reaction after the landing */
function motionBox(o: CrowdBoxOpts, crowd: CrowdCfg, groups: number): HTMLElement {
  const anim = crowd.anim ?? DEFAULT_CROWD_ANIM;
  const put = (patch: Partial<CrowdAnim>): void => o.edit((c) => { c.anim = { ...anim, ...patch }; });
  const moving = anim.during !== 'none' || anim.react;
  return h('div', { class: 'col', style: { display: 'flex', flexDirection: 'column', gap: '4px' } }, [
    h('b', { textContent: 'Ruch kibiców' }),
    field('w czasie skoku', selectOf(DURING_KINDS.map((k) => [k.id, k.label] as [string, string]), anim.during, (v) => put({ during: v as CrowdDuring }))),
    ...(moving ? [field('wysokość podskoku, % figury', numInput(round(anim.amp * 100, 0), (v) => put({ amp: v / 100 }), { step: 2, min: 0, max: 100 }))] : []),
    ...(anim.during !== 'none' ? [field('jedna runda, s', numInput(anim.period, (v) => put({ period: v }), { step: 0.1, min: 0.5, max: 20 }))] : []),
    h('label', { style: { width: 'auto' } }, [h('input', { type: 'checkbox', checked: anim.react, onchange: (e: Event) => put({ react: (e.target as HTMLInputElement).checked }) }), ' reakcja po lądowaniu (radość albo cisza po upadku), w tej samej chwili co dźwięk trybun']),
    ...(anim.react ? [h('div', { class: 'row' }, [h('span', { class: 'note', textContent: 'pokaż w podglądzie:' }), ...REACTION_BUTTONS.map(([kind, label]) => h('button', { textContent: label, onclick: () => { o.ui.reaction = { kind, at: performance.now() / 1000 }; } }))])] : []),
    h('div', { class: 'note', textContent: moving ? `Gra nie wypieka trybuny klatka po klatce: każdy rząd to kilka grup (do ${groups} przy pełnych trybunach), każda raz z rękami w dole i raz w górze; gra je tylko podnosi i podmienia. Ruszająca się warstwa jest osobną bitmapą: w środku warstw świata (np. pod skocznią) rozcina je i kosztuje dużo więcej pamięci niż sami kibice; na samym wierzchu za skoczkiem nie. Koszt pokazuje „zmierz wypiek” u góry.` : 'Kibice stoją nieruchomo: wypiekają się jak zwykła warstwa i prawie nic nie kosztują.' }),
  ]);
}

/** the sets of the user's own figures */
function figuresBox(o: CrowdBoxOpts, crowd: CrowdCfg): HTMLElement {
  const sets = crowd.sets ?? [];
  const now = pickCrowdSet(sets, o.style);
  const same = (a: Pick<CrowdSet, 'season' | 'weather'>, b: Pick<CrowdSet, 'season' | 'weather'>): boolean => a.season === b.season && a.weather === b.weather;
  const putSets = (next: CrowdSet[]): void => o.edit((c) => {
    if (next.length) c.sets = next;
    else delete c.sets;
  });
  const putFigures = (set: CrowdSet, figures: CrowdFigure[]): void => putSets(sets.map((s) => (same(s, set) ? { ...s, figures } : s)));
  const key = (s: Pick<CrowdSet, 'season' | 'weather'>): string => [s.season, s.weather].filter(Boolean).join('-') || 'base';
  const used = new Set(sets.flatMap((s) => s.figures.flatMap((f) => [f.file, f.up?.file ?? ''])));
  const freeName = (set: CrowdSet, from: number): [string, number] => {
    let i = from;
    while (used.has(`${o.hill}-${o.id}-${key(set)}-${i}.svg`)) i++;
    return [`${o.hill}-${o.id}-${key(set)}-${i}.svg`, i + 1];
  };

  /** checks and saves one figure file */
  const take = async (name: string, f: File): Promise<FigurePicture | null> => {
    const text = await f.text();
    const size = checkSvgLayer(text).size;
    if (!(await o.upload(name, text)) || !size) return null;
    if (analyzeSvgAnimation(text).kind !== 'none') o.status(`${f.name}: animacja w pliku figury nie gra (bierze się pierwsza chwila); rusza się cały kibic`, 'warn');
    return { file: name, w: size.w, h: size.h };
  };
  const picker = (label: string, multiple: boolean, use: (files: File[]) => Promise<void>, disabled = false): HTMLElement => {
    const input = h('input', { type: 'file', accept: '.svg,image/svg+xml', multiple, style: { display: 'none' } });
    input.addEventListener('change', () => {
      const list = [...(input.files ?? [])].sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
      input.value = '';
      if (list.length) void use(list);
    });
    return h('span', {}, [h('button', { textContent: label, disabled, onclick: () => input.click() }), input]);
  };
  const addFigures = (set: CrowdSet) => async (files: File[]): Promise<void> => {
    const added: CrowdFigure[] = [];
    let n = 1;
    for (const f of files.slice(0, MAX_FIGURES - set.figures.length)) {
      const [name, next] = freeName(set, n);
      n = next;
      const picture = await take(name, f);
      if (picture) added.push(picture);
    }
    if (!added.length) return;
    putSets(sets.some((s) => same(s, set)) ? sets.map((s) => (same(s, set) ? { ...s, figures: [...s.figures, ...added] } : s)) : [...sets, { ...set, figures: added }]);
  };
  const thumb = (file: string): HTMLElement => h('img', { src: o.url(file), alt: file, title: file, style: { height: '36px', background: '#8fa3c0', borderRadius: '3px', padding: '2px' } });

  const season = selectOf([['', 'każda pora roku'], ...SEASONS.map((s) => [s.id, s.label] as [string, string])], o.ui.add.season, (v) => { o.ui.add.season = v as SeasonId | ''; o.redraw(); });
  const weather = selectOf([['', 'każde warunki'], ...WEATHERS.map((w) => [w.id, w.label] as [string, string])], o.ui.add.weather, (v) => { o.ui.add.weather = v as WeatherId | ''; o.redraw(); });
  const when: CrowdSet = { ...(o.ui.add.season ? { season: o.ui.add.season } : {}), ...(o.ui.add.weather ? { weather: o.ui.add.weather } : {}), figures: [] };
  const existing = sets.find((s) => same(s, when));

  return h('div', { class: 'col', style: { display: 'flex', flexDirection: 'column', gap: '4px' } }, [
    h('b', { textContent: 'Figury' }),
    h('div', { class: 'note', textContent: now ? `W podglądzie: twój „${setLabel(now)}”.` : 'W podglądzie: figury wbudowane (zimowe lub letnie, zależnie od pory roku).' }),
    h('div', { class: 'note', textContent: 'Własne: jeden plik SVG = jedna osoba, stopy na dolnej krawędzi viewBox, pośrodku. Wysokość viewBox to „wysokość figury” (dziecko: zostaw pusto nad głową). Drugi plik, z rękami w górze, rysuj w tych samych jednostkach co pierwszy (może być wyższy i szerszy). Figury z zestawu mieszają się same, zawsze tak samo. Tylko rysunki własne, CC0 lub CC-BY.' }),
    ...sets.map((s) => h('div', { class: 'box' }, [
      h('div', { class: 'row' }, [
        h('b', { textContent: setLabel(s) }),
        ...(now && same(now, s) ? [h('span', { class: 'ok', textContent: '← w podglądzie' })] : []),
        picker('+ figury', true, addFigures(s), s.figures.length >= MAX_FIGURES),
        h('button', { textContent: 'usuń zestaw', title: 'pliki SVG zostają na dysku', onclick: () => putSets(sets.filter((x) => !same(x, s))) }),
      ]),
      ...s.figures.map((f, i) => h('div', { class: 'row' }, [
        thumb(f.file),
        f.up ? thumb(f.up.file) : h('span', { class: 'note', textContent: 'bez rąk w górze: podskakuje w tej samej pozie' }),
        picker(f.up ? 'podmień ręce w górze' : '+ ręce w górze', false, async ([file]) => {
          const up = await take(f.up?.file ?? f.file.replace(/\.svg$/i, '-up.svg'), file!);
          if (up) putFigures(s, s.figures.map((x, k) => (k === i ? { ...x, up } : x)));
        }),
        h('button', { textContent: '✕', title: 'usuń figurę', onclick: () => putFigures(s, s.figures.filter((_, k) => k !== i)) }),
      ])),
    ])),
    h('div', { class: 'row' }, [season, weather, picker(existing ? '+ figury do tego zestawu' : '+ zestaw z plików', true, addFigures(existing ?? when))]),
  ]);
}

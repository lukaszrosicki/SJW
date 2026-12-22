// Modern plan, step A: the editor tab "Generator" — a hill profile from parameters in metres, live preview, presets, and "use" =
// the generated SVG + recipe become the hill being edited (Classic plsave / vxfinal tuned right away; saved by "zapisz skocznię").
// Two generators behind one panel: CLASSIC (default, SJ3 shape from a few numbers, classicProfile.ts) and FIS (advanced, the
// FIS Construction Norm 2018, fisProfile.ts). The grid scale comes from K (src/sim/hill/scale.ts).
import type { PackConfig } from '../vector/packLayers';
import { buildClassic, classicGeom, CLASSIC_DEFAULTS, type ClassicParams, type ClassicResult, type ClassicTop } from '../sim/hillgen/classicProfile';
import { CLASSIC_PRESETS } from '../sim/hillgen/classicPresets';
import { clear, field, fmt, h, LEVEL_COLOR, numInput, selectOf } from './dom';
import { buildFis, FIS_DEFAULTS, fisGeom, type FisParams, type FisResult, type TopKind } from './fisProfile';
import { FIS_PRESETS } from './fisPresets';
import { GUIDES } from '../vector/guides';
import { geomSvg, MARK_COLOR, type ProfileGeom } from '../sim/hillgen/profileGeom';
import { ProfileView } from './profileView';
import { tune } from './sim';
import { acceptGuides, emptyConfig, guideLines, modelFrom, rebuild as modelRebuild, slug, type Model } from './state';
import { metersPerUnitForK } from '../sim/hill/scale';

export interface FisTabDeps {
  /** the hill open in the editor now */
  current: () => Model;
  /** make a model the hill being edited */
  adopt: (m: Model) => void;
  status: (text: string, level?: 'ok' | 'warn' | 'bad' | '') => void;
  /** ids of the hills saved in public/hills/pack */
  savedIds: () => string[];
}

interface FieldDef {
  key: string;
  label: string;
  step: number;
  unit: string;
  /** null allowed = auto */
  auto: boolean;
  info?: string;
}

interface Note {
  level: 'info' | 'warn' | 'bad';
  text: string;
}

type AnyParams = { name: string } & Record<string, unknown>;

/** what the panel needs from one generator */
interface Gen<P extends AnyParams, R> {
  kind: 'classic-profile' | 'fis-profile';
  title: string;
  intro: string;
  defaults: P;
  presets: readonly { id: string; label: string; source: string; params: P }[];
  groups: { title: string; fields: FieldDef[] }[];
  build(p: P): R;
  geom(r: R): ProfileGeom;
  mPerUnit(r: R): number;
  /** K, HS, P (m) and the number of gates for the pack data */
  data(r: R): { k: number; hs: number; p: number; gates: number };
  resolved(r: R): Record<string, unknown>;
  src(r: R): Record<string, string | undefined>;
  srcLabel: Record<string, string>;
  notes(r: R): Note[];
  summary(r: R): [string, string][];
  /** selects shown at the top of a group (stół, nad belką) */
  extra(group: string, p: P, set: (patch: Partial<P>) => void): HTMLElement[];
  marks(r: R): { pt: [number, number]; label: string }[];
}

const TOP_OPTS: [string, string][] = [['platform', 'platforma (wypłaszczenie)'], ['extend', 'przedłużenie (wieża / schody)'], ['cut', 'ucięcie']];

const CLASSIC: Gen<ClassicParams & AnyParams, ClassicResult> = {
  kind: 'classic-profile',
  title: 'Klasyczny (SJ3)',
  intro: 'Kształt jak w oryginalnych skoczniach SJ3: wystarczy K, resztę biorą mediany 20 oryginałów przeliczone na K (docs/09 §6). Skala siatki rośnie z K (0,25 m na jednostkę od K 120, niżej 0,25·(K/120)^0,4), więc małe skocznie nie wyglądają jak maleństwa. Wyraźny uskok za progiem, stroma bula, poziomy stół.',
  defaults: CLASSIC_DEFAULTS as ClassicParams & AnyParams,
  presets: CLASSIC_PRESETS as unknown as Gen<ClassicParams & AnyParams, ClassicResult>['presets'],
  groups: [
    {
      title: 'Zeskok',
      fields: [
        { key: 'k', label: 'K', step: 0.5, unit: 'm', auto: false, info: 'jedyne wymagane' },
        { key: 'hs', label: 'HS', step: 0.5, unit: 'm', auto: true, info: 'auto 1,2·K (jak strefa SJ3)' },
        { key: 'p', label: 'P', step: 0.5, unit: 'm', auto: true, info: 'auto 2/3·K (jak SJ3)' },
        { key: 'knollLen', label: 'długość buli', step: 0.5, unit: 'm', auto: true, info: 'w poziomie od progu' },
        { key: 'slopeDeg', label: 'kąt stoku', step: 0.1, unit: '°', auto: true, info: 'SJ3: 33–38°' },
        { key: 'flattenAt', label: 'wypłaszcza od', step: 0.5, unit: 'm', auto: true, info: 'odległość (cięciwa), gdzie stok mocno łagodnieje' },
        { key: 'tailLen', label: 'wypłaszczenie', step: 0.5, unit: 'm', auto: true, info: 'w poziomie, do kąta wybiegu' },
      ],
    },
    {
      title: 'Wybieg (hamownia)',
      fields: [
        { key: 'outrunLen', label: 'długość', step: 1, unit: 'm', auto: true },
        { key: 'outrunDeg', label: 'kąt', step: 0.5, unit: '°', auto: false, info: '0 płaski, < 0 pod górę, > 0 w dół' },
      ],
    },
    {
      title: 'Próg',
      fields: [
        { key: 'step', label: 'uskok', step: 0.05, unit: 'm', auto: true, info: 'auto 10 jednostek siatki' },
        { key: 'flatLen', label: 'stół (płasko)', step: 0.1, unit: 'm', auto: true, info: 'SJ3: 6,7 Otepää · 7,2 Chamonix · 11,9 Lillehammer' },
      ],
    },
    {
      title: 'Rozbieg',
      fields: [
        { key: 'inrunLen', label: 'długość', step: 0.5, unit: 'm', auto: true, info: 'w poziomie, auto 268 jednostek' },
        { key: 'inrunDeg', label: 'kąt', step: 0.1, unit: '°', auto: true, info: 'auto: wysokość SJ3' },
        { key: 'topLen', label: 'nad startem', step: 0.5, unit: 'm', auto: false, info: 'długość przedłużenia / platformy' },
        { key: 'mPerUnit', label: 'skala', step: 0.0005, unit: 'm/j', auto: true, info: 'auto z K; ręcznie tylko dla odtworzeń' },
      ],
    },
  ],
  build: (p) => buildClassic(p),
  geom: (r) => classicGeom(r),
  mPerUnit: (r) => r.r.mPerUnit,
  data: (r) => ({ k: r.r.k, hs: r.r.hs, p: r.r.p, gates: 30 }),
  resolved: (r) => r.r as unknown as Record<string, unknown>,
  src: (r) => r.r.src as Record<string, string | undefined>,
  srcLabel: { input: '', sj3: 'SJ3', derived: 'wylicz.' },
  notes: (r) => r.notes,
  summary: (r) => [
    ['skala', `${fmt(r.r.mPerUnit, 4)} m/jedn. (pk ${fmt(4 * r.r.mPerUnit, 4)})`],
    ['P / K / HS', `${fmt(r.r.p, 1)} / ${fmt(r.r.k, 1)} / ${fmt(r.r.hs, 1)} m${r.check.slopeAtK !== null ? ` · kąt przy K ${fmt(r.check.slopeAtK, 1)}°` : ''}`],
    ['zeskok', `bula do x ${fmt(r.pts.knoll[0], 1)} m, wypłaszczenie od ${fmt(r.check.flattenDist, 1)} m (x ${fmt(r.pts.flatten[0], 1)}), wybieg od x ${fmt(r.pts.flatEnd[0], 1)} m`],
    ['uskok / stół', `${fmt(r.r.step, 2)} m (${fmt(r.r.step / r.r.mPerUnit, 1)} jedn.) / ${fmt(r.r.flatLen, 1)} m (${fmt(r.r.flatLen / r.r.mPerUnit, 0)} jedn.)`],
    ['rozbieg', `${fmt(r.r.inrunLen, 1)} m w poziomie (${fmt(r.r.inrunLen / r.r.mPerUnit, 0)} jedn.), ${fmt(r.r.inrunDeg, 1)}°, wysokość ${fmt(r.check.inrunHeight, 1)} m`],
    ['wybieg', `${fmt(r.r.outrunLen, 1)} m, ${fmt(r.r.outrunDeg, 1)}° ${r.r.outrunDeg < 0 ? '(pod górę)' : r.r.outrunDeg > 0 ? '(w dół)' : '(płaski)'}`],
  ],
  extra: (group, p, set) => (group === 'Rozbieg' ? [field('nad startem', selectOf(TOP_OPTS, p.top, (v) => set({ top: v as ClassicTop } as Partial<ClassicParams & AnyParams>)))] : []),
  marks: (r) => [
    { pt: r.pts.knoll, label: 'koniec buli' },
    { pt: r.pts.flatten, label: 'wypłaszczenie' },
    { pt: r.pts.flatEnd, label: 'wybieg' },
    { pt: r.pts.E1, label: 'E1' },
    { pt: r.pts.E2, label: 'stół' },
    { pt: r.pts.inrunStart, label: 'start rozbiegu' },
  ],
};

const FIS: Gen<FisParams & AnyParams, FisResult> = {
  kind: 'fis-profile',
  title: 'Normowy (zaawansowany)',
  intro: 'Profil wg normy budowy skoczni z 2018 r. (docs/09 §3): dużo parametrów, presety z certyfikatów. Uwaga: bula z normy biegnie tuż pod torem lotu, więc w grze skoki są niskie — do gry lepszy jest tryb klasyczny.',
  defaults: FIS_DEFAULTS as FisParams & AnyParams,
  presets: FIS_PRESETS as unknown as Gen<FisParams & AnyParams, FisResult>['presets'],
  groups: [
    {
      title: 'Zeskok (K, HS, P)',
      fields: [
        { key: 'w', label: 'K (w)', step: 0.5, unit: 'm', auto: false, info: 'odległość punktu K' },
        { key: 'hs', label: 'HS', step: 0.5, unit: 'm', auto: false, info: 'norma: HS = w/0,9' },
        { key: 'p', label: 'P', step: 0.5, unit: 'm', auto: true },
        { key: 'hn', label: 'h/n', step: 0.005, unit: '', auto: true, info: 'stromość (pasmo normy)' },
        { key: 'h', label: 'h (K)', step: 0.05, unit: 'm', auto: true, info: 'z certyfikatu: h i n razem' },
        { key: 'n', label: 'n (K)', step: 0.05, unit: 'm', auto: true },
        { key: 'beta0', label: 'β0', step: 0.1, unit: '°', auto: true, info: 'bula przy progu (βP/6)' },
        { key: 'betaP', label: 'βP', step: 0.1, unit: '°', auto: true, info: 'β + 0,5·α − 2,5 (≤ 37°)' },
        { key: 'beta', label: 'β (K)', step: 0.1, unit: '°', auto: true },
        { key: 'betaL', label: 'βL', step: 0.1, unit: '°', auto: true },
        { key: 'rL', label: 'rL', step: 1, unit: 'm', auto: true, info: 'podany = jeden łuk P–L' },
        { key: 'l1', label: 'l1 (P–K)', step: 0.5, unit: 'm', auto: true },
        { key: 'l2', label: 'l2 (K–L)', step: 0.5, unit: 'm', auto: true },
      ],
    },
    {
      title: 'Próg',
      fields: [
        { key: 's', label: 's', step: 0.05, unit: 'm', auto: true, info: 'wysokość progu nad bulą' },
        { key: 'flatLen', label: 'wypłaszczenie', step: 0.1, unit: 'm', auto: true, info: 'stół poziomy (SJ3: 6,7 Otepää · 7,2 Chamonix · 11,9 Lillehammer)' },
        { key: 't', label: 't', step: 0.05, unit: 'm', auto: true, info: 'długość stołu z normy' },
        { key: 'alpha', label: 'α', step: 0.1, unit: '°', auto: true, info: 'kąt stołu z normy (liczy się też do βP)' },
      ],
    },
    {
      title: 'Rozbieg',
      fields: [
        { key: 'gamma', label: 'γ', step: 0.1, unit: '°', auto: true, info: 'kąt prostej' },
        { key: 'r1', label: 'r1', step: 1, unit: 'm', auto: true, info: 'promień w E2' },
        { key: 'r1Shape', label: 'kształt łuku', step: 0.05, unit: '', auto: true, info: '0 = okrąg, 1 = klotoida' },
        { key: 'v0', label: 'v0', step: 0.1, unit: 'm/s', auto: true, info: 'tylko do wartości auto' },
      ],
    },
    {
      title: 'Szczyt rozbiegu (belki)',
      fields: [
        { key: 'e', label: 'e', step: 0.5, unit: 'm', auto: true, info: 'najwyższa belka → próg' },
        { key: 'es', label: 'es', step: 0.5, unit: 'm', auto: true, info: 'najniższa → najwyższa' },
        { key: 'gateStep', label: 'odstęp belek', step: 0.01, unit: 'm', auto: true },
        { key: 'topLen', label: 'nad belką', step: 0.5, unit: 'm', auto: false, info: 'długość przedłużenia / platformy' },
      ],
    },
    {
      title: 'Łuk L–U i wybieg',
      fields: [
        { key: 'r2L', label: 'r2L', step: 1, unit: 'm', auto: true, info: 'promień przy L' },
        { key: 'r2', label: 'r2', step: 1, unit: 'm', auto: true, info: 'promień przy U' },
        { key: 'outrunDeg', label: 'kąt wybiegu', step: 0.5, unit: '°', auto: false, info: '> 0 w dół, < 0 pod górę' },
        { key: 'a', label: 'a', step: 1, unit: 'm', auto: true, info: 'długość wybiegu za U' },
      ],
    },
  ],
  build: (p) => buildFis(p),
  geom: (r) => fisGeom(r),
  mPerUnit: (r) => metersPerUnitForK(r.r.w),
  data: (r) => ({ k: r.r.w, hs: r.r.hs, p: Math.round(r.check.pDist * 10) / 10, gates: Math.max(1, Math.min(60, r.r.gates)) }),
  resolved: (r) => r.r as unknown as Record<string, unknown>,
  src: (r) => r.r.src as Record<string, string | undefined>,
  srcLabel: { input: '', norm: 'norma', est: 'szac.', derived: 'wylicz.' },
  notes: (r) => r.notes,
  summary: (r) => [
    ['K (h, n)', `${fmt(r.r.h, 2)} m, ${fmt(r.r.n, 2)} m · h/n ${r.r.hn.toFixed(3)}`],
    ['P / K / HS', `${fmt(r.check.pDist, 1)} / ${fmt(r.check.kDist, 1)} / ${fmt(r.check.hsDist, 1)} m (odległość = 1,005 × cięciwa)`],
    ['βP / β / βL', `${fmt(r.r.betaP, 1)}° / ${fmt(r.r.beta, 1)}° / ${fmt(r.r.betaL, 1)}° · β0 ${fmt(r.r.beta0, 1)}°`],
    ['l1 / l2', `${fmt(r.r.l1, 2)} / ${fmt(r.r.l2, 2)} m${r.r.rL ? ` · rL ${fmt(r.r.rL, 0)} m` : ''}`],
    ['łuk L–U', `${fmt(r.check.transitionLen, 1)} m · r2L ${fmt(r.r.r2L, 0)} · r2 ${fmt(r.r.r2, 0)} m`],
    ['zU', `${fmt(r.check.zU, 2)} m`],
    ['wybieg a', `${fmt(r.r.a, 1)} m, ${fmt(r.r.outrunDeg, 1)}°`],
    ['rozbieg', `prosta ${fmt(r.check.inrunStraight, 1)} + łuk ${fmt(r.check.inrunCurveLen, 1)} + stół ${fmt(r.r.tableLen, 2)} m · v0 ≈ ${fmt(r.r.v0, 1)} m/s`],
    ['belki', `${r.r.gates} co ${fmt(r.r.gateStep, 2)} m`],
  ],
  extra: (group, p, set) => {
    if (group === 'Próg') {
      return [
        field('stół', selectOf([['flat', 'poziomy, jak w SJ3 (domyślnie)'], ['fis', 'pod kątem α, jak w normie']], p.tableFlat === false ? 'fis' : 'flat', (v) => set({ tableFlat: v !== 'fis' } as Partial<FisParams & AnyParams>))),
      ];
    }
    if (group.startsWith('Szczyt')) return [field('nad belką', selectOf(TOP_OPTS, p.top, (v) => set({ top: v as TopKind } as Partial<FisParams & AnyParams>)))];
    return [];
  },
  marks: (r) => [
    { pt: r.pts.A, label: `A belka ${r.r.gates}` },
    { pt: r.pts.B, label: 'B belka 1' },
    { pt: r.pts.E1, label: 'E1' },
    { pt: r.pts.E2, label: 'E2' },
    { pt: r.pts.U, label: `U (zU ${fmt(r.check.zU, 1)} m)` },
    { pt: r.pts.end, label: 'koniec wybiegu' },
  ],
};

const LEVEL: Record<'info' | 'warn' | 'bad', string> = { info: '#8d9bb3', warn: LEVEL_COLOR.warn, bad: LEVEL_COLOR.bad };
type Mode = 'classic' | 'fis';
const GENS: Record<Mode, Gen<any, any>> = { classic: CLASSIC, fis: FIS };
const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;

export class FisTab {
  mode: Mode = 'classic';
  params: Record<Mode, AnyParams> = { classic: clone(CLASSIC_PRESETS[3]!.params) as unknown as AnyParams, fis: clone(FIS_PRESETS[0]!.params) as unknown as AnyParams };
  presetId: Record<Mode, string> = { classic: CLASSIC_PRESETS[3]!.id, fis: FIS_PRESETS[0]!.id };
  res: unknown = null;
  error: string | null = null;
  draft: Model | null = null;
  private view: ProfileView;
  private timer = 0;
  private touched = false;
  private busy = false;

  constructor(
    private side: HTMLElement,
    canvas: HTMLCanvasElement,
    private readout: HTMLElement,
    private d: FisTabDeps,
  ) {
    this.view = new ProfileView(canvas, {
      model: () => this.draft ?? d.current(),
      changed: () => this.view.draw(),
      readout: (t) => (this.readout.textContent = t),
      guides: () => (this.draft ? guideLines(this.draft) : null),
      overlay: (ctx, sx, sy) => this.overlay(ctx, sx, sy),
    });
    this.view.overlays = { strip: true, snow: false, chords: false };
    this.rebuild();
    this.render();
  }

  private get gen(): Gen<AnyParams, unknown> {
    return GENS[this.mode];
  }

  /** the tab became visible */
  shown(): void {
    const cur = this.d.current();
    if (!this.touched && cur.cfg.recipe) this.loadRecipe(cur.cfg);
    requestAnimationFrame(() => this.view.fit());
  }

  loadRecipe(cfg: PackConfig): void {
    const r = cfg.recipe;
    if (!r) return;
    const mode: Mode | null = r.kind === 'fis-profile' ? 'fis' : r.kind === 'classic-profile' ? 'classic' : null;
    if (!mode) return;
    this.mode = mode;
    this.params[mode] = { ...clone(GENS[mode].defaults), ...(r.params as Partial<AnyParams>) } as AnyParams;
    this.presetId[mode] = '';
    this.touched = true;
    this.rebuild();
    this.render();
    this.view.fit();
  }

  private rebuild(): void {
    try {
      this.res = this.gen.build(this.params[this.mode]);
      const out = geomSvg(this.gen.geom(this.res), { mPerUnit: this.gen.mPerUnit(this.res), generator: this.gen.kind });
      this.draft = modelFrom(this.config(out.startX), out.svg, this.id());
      this.error = this.draft.error;
    } catch (e) {
      this.error = e instanceof Error ? e.message : String(e);
      this.res = null;
      this.draft = null;
    }
  }

  private id(): string {
    return slug(this.params[this.mode].name) || 'skocznia';
  }

  private config(startX: number): PackConfig {
    const id = this.id();
    const name = this.params[this.mode].name;
    const cfg = emptyConfig(id, name, id);
    const cur = this.d.current().cfg;
    const dat = this.gen.data(this.res);
    const pk = Math.round(4 * this.gen.mPerUnit(this.res) * 10000) / 10000;
    // the Classic tuning and the layers carry over when the same generated hill is made again at the same scale
    const keep = cur.id === id && cur.base.pk === pk ? cur : null;
    cfg.author = `SJ4 · generator profilu (${this.gen.title})`;
    cfg.base = { kr: dat.k, hs: dat.hs, p: dat.p, pk, plsave: keep?.base.plsave ?? 0.32, vxfinal: keep?.base.vxfinal ?? 145, gates: dat.gates };
    cfg.startX = startX;
    cfg.guides = { on: Object.fromEntries(GUIDES.map((g) => [g.id, true])) };
    cfg.recipe = { kind: this.gen.kind, version: 2, params: clone(this.params[this.mode]) as Record<string, unknown> };
    if (keep?.tuned) cfg.tuned = keep.tuned;
    if (keep && keep.layers.length) cfg.layers = clone(keep.layers);
    if (keep?.vector) cfg.vector = clone(keep.vector);
    return cfg;
  }

  private changed(full = false): void {
    this.touched = true;
    this.rebuild();
    this.view.draw();
    window.clearTimeout(this.timer);
    // re-render the side panel a little later (keeps the focus while typing)
    if (full) this.render();
    else this.timer = window.setTimeout(() => this.renderResults(), 30);
  }

  private resultsBox = h('div', { class: 'box' });

  render(): void {
    const b = this.side;
    clear(b);
    const g = this.gen;
    const p = this.params[this.mode];
    b.append(
      field('generator', selectOf([['classic', CLASSIC.title], ['fis', FIS.title]], this.mode, (v) => {
        this.mode = v as Mode;
        this.changed(true);
        this.view.fit();
      })),
      h('div', { class: 'note', textContent: g.intro }),
      field('preset', selectOf([['', '— własne —'], ...g.presets.map((x) => [x.id, x.label] as [string, string])], this.presetId[this.mode], (v) => {
        const pre = g.presets.find((x) => x.id === v);
        if (!pre) return;
        this.presetId[this.mode] = v;
        this.params[this.mode] = clone(pre.params);
        this.changed(true);
        this.view.fit();
      })),
    );
    const pre = g.presets.find((x) => x.id === this.presetId[this.mode]);
    if (pre) b.append(h('div', { class: 'note', textContent: `Źródło: ${pre.source}` }));
    b.append(field('nazwa', (() => {
      const i = h('input', { value: p.name, style: { flex: '1' } });
      i.addEventListener('change', () => {
        p.name = i.value || 'Skocznia';
        this.changed(true);
      });
      return i;
    })(), h('span', { class: 'note', textContent: `id: ${this.id()}` })));
    const cur = this.d.current();
    if (cur.cfg.recipe) b.append(h('div', { class: 'row' }, [h('button', { textContent: 'wczytaj przepis otwartej skoczni', onclick: () => this.loadRecipe(cur.cfg) }), h('span', { class: 'note', textContent: `${cur.cfg.id} (${cur.cfg.recipe.kind})` })]));
    const set = (patch: Partial<AnyParams>): void => {
      Object.assign(p, patch);
      this.presetId[this.mode] = '';
      this.changed(true);
    };
    for (const grp of g.groups) {
      const box = h('div', { class: 'box' }, [h('b', { textContent: grp.title })]);
      box.append(...g.extra(grp.title, p, set));
      for (const f of grp.fields) box.append(this.fieldRow(f));
      b.append(box);
    }
    b.append(h('div', { class: 'row' }, [
      h('label', { style: { width: 'auto' } }, [h('input', { type: 'checkbox', checked: this.view.overlays.snow, onchange: (e: Event) => { this.view.overlays.snow = (e.target as HTMLInputElement).checked; this.view.draw(); } }), ' pokaż linie pomocnicze (trafią do SVG)']),
      h('label', { style: { width: 'auto' } }, [h('input', { type: 'checkbox', checked: this.view.overlays.strip, onchange: (e: Event) => { this.view.overlays.strip = (e.target as HTMLInputElement).checked; this.view.draw(); } }), ' pasek ryzyka (Classic)']),
    ]));
    b.append(this.resultsBox);
    this.renderResults();
  }

  private fieldRow(f: FieldDef): HTMLElement {
    const p = this.params[this.mode] as Record<string, unknown>;
    const r = this.res ? this.gen.resolved(this.res) : undefined;
    const src = this.res ? this.gen.src(this.res) : {};
    const isAuto = f.auto && p[f.key] === null;
    const raw = isAuto ? r?.[f.key] : p[f.key];
    const shown = typeof raw === 'number' && Number.isFinite(raw) ? raw : null;
    const inp = numInput(shown === null ? 0 : Math.round(shown * 10000) / 10000, (v) => {
      p[f.key] = v;
      if (this.mode === 'fis' && (f.key === 'h' || f.key === 'n')) {
        const other = f.key === 'h' ? 'n' : 'h';
        if (p[other] === null) p[other] = Math.round(((r?.[other] as number) ?? 1) * 100) / 100;
      }
      cb.checked = false;
      inp.disabled = false;
      this.presetId[this.mode] = '';
      this.changed();
    }, { step: f.step, width: 76 });
    inp.disabled = isAuto;
    if (shown === null) inp.value = '';
    inp.dataset.key = f.key;
    const cb = h('input', { type: 'checkbox', checked: isAuto, disabled: !f.auto, title: 'auto' });
    cb.addEventListener('change', () => {
      if (cb.checked) {
        p[f.key] = null;
        if (this.mode === 'fis' && (f.key === 'h' || f.key === 'n')) p.h = p.n = null;
      } else p[f.key] = Number.isFinite(inp.valueAsNumber) ? inp.valueAsNumber : 0;
      this.presetId[this.mode] = '';
      this.changed(true);
    });
    const s = src[f.key];
    const tag = isAuto && s ? this.gen.srcLabel[s] ?? s : '';
    return h('div', { class: 'row' }, [
      h('label', { textContent: f.label }),
      inp,
      h('span', { class: 'note', style: { width: '28px' }, textContent: f.unit }),
      f.auto ? h('label', { style: { width: 'auto' } }, [cb, ' auto']) : h('span', { style: { width: '46px' } }),
      h('span', { class: 'note', textContent: [tag && `(${tag})`, f.info].filter(Boolean).join(' ') }),
    ]);
  }

  /** the computed values and the checks; also refreshes the auto fields in place */
  private renderResults(): void {
    const b = this.resultsBox;
    clear(b);
    b.append(h('b', { textContent: 'Wynik' }));
    if (this.error || !this.res) {
      b.append(h('div', { class: 'bad', textContent: `Błąd: ${this.error ?? 'brak profilu'}` }));
      return;
    }
    const g = this.gen;
    const p = this.params[this.mode] as Record<string, unknown>;
    const rr = g.resolved(this.res);
    for (const inp of Array.from(this.side.querySelectorAll<HTMLInputElement>('input[data-key]'))) {
      const k = inp.dataset.key as string;
      const v = rr[k];
      if (p[k] === null && document.activeElement !== inp) inp.value = typeof v === 'number' && Number.isFinite(v) ? String(Math.round(v * 10000) / 10000) : '';
    }
    b.append(h('table', { class: 'stat' }, g.summary(this.res).map(([l, v]) => h('tr', {}, [h('th', { textContent: l }), h('td', { textContent: v })]))));
    if (this.draft?.built) {
      const imp = this.draft.built.pack.imp;
      b.append(h('div', { class: 'note', textContent: `SVG: płótno ${imp.canvas.w}×${imp.canvas.h} px, pk ${imp.def.pk}, próg w kolumnie ${imp.def.takeoffEdgeX}, start w kolumnie ${imp.def.startColumn}.` }));
      for (const w of imp.warnings) b.append(h('div', { class: 'warn', textContent: `⚠ import (Classic): ${w}` }));
    }
    for (const n of g.notes(this.res)) b.append(h('div', { style: { color: LEVEL[n.level] }, textContent: `${n.level === 'bad' ? '✗' : n.level === 'warn' ? '⚠' : 'ℹ'} ${n.text}` }));
    const id = this.id();
    const exists = this.d.savedIds().includes(id);
    b.append(
      h('div', { class: 'row' }, [
        h('button', { class: 'primary', textContent: this.busy ? 'dostrajam…' : 'użyj w edytorze →', disabled: !this.draft?.built || this.busy, onclick: () => void this.use() }),
        h('span', { class: exists ? 'warn' : 'note', textContent: exists ? `⚠ skocznia „${id}” już jest zapisana: zapis ją nadpisze` : `nowa skocznia „${id}” (profiles/${id}.svg)` }),
      ]),
      h('div', { class: 'note', textContent: '„Użyj”: skocznia trafia do edytora z liniami pomocniczymi w SVG i przepisem (pole recipe), a plsave / vxfinal są od razu dostrojone (idealny skok w K, fizyka Classic). Potem „zapisz skocznię” (karta „Dane skoczni” → Zapis) i zagraj.' }),
    );
  }

  private async use(): Promise<void> {
    if (!this.res || !this.draft?.built || this.busy) return;
    const out = geomSvg(this.gen.geom(this.res), { mPerUnit: this.gen.mPerUnit(this.res), generator: this.gen.kind });
    const next = modelFrom(this.config(out.startX), out.svg, this.id());
    const done = acceptGuides(next, GUIDES.map((g) => g.id));
    next.svgDirty = true;
    let tuned = '';
    if (next.built) {
      this.busy = true;
      this.renderResults();
      this.d.status('Dostrajam plsave / vxfinal (idealny skok w K)…');
      try {
        const t = await tune(next.built.pack.imp.def, 20);
        next.cfg.base.plsave = t.plsave;
        next.cfg.base.vxfinal = t.vxfinal;
        next.cfg.tuned = { plsave: t.plsave, vxfinal: t.vxfinal, mean: Math.round(t.after.mean * 10) / 10 };
        next.built = null;
        modelRebuild(next);
        tuned = `, vxfinal ${t.vxfinal}, plsave ${t.plsave}: średnia ${fmt(t.after.mean, 1)} m, upadki ${fmt(t.after.falls * 100, 0)}%`;
      } catch (e) {
        tuned = ` (dostrajanie nie wyszło: ${String(e)})`;
      }
      this.busy = false;
      this.renderResults();
    }
    this.d.adopt(next);
    this.d.status(`Profil „${this.params[this.mode].name}” w edytorze (${done.length} linii pomocniczych${tuned}); jeszcze nie zapisany na dysk`, 'ok');
  }

  private overlay(ctx: CanvasRenderingContext2D, sx: (x: number) => number, sy: (y: number) => number): void {
    if (!this.res || !this.draft) return;
    const geom = this.gen.geom(this.res);
    ctx.strokeStyle = MARK_COLOR;
    ctx.fillStyle = MARK_COLOR;
    ctx.lineWidth = 1.5;
    ctx.font = '11px system-ui';
    ctx.beginPath();
    for (const q of geom.gates) {
      ctx.moveTo(sx(q[0]), sy(q[1]));
      ctx.lineTo(sx(q[0]), sy(q[1]) - 5);
    }
    ctx.stroke();
    for (const m of this.gen.marks(this.res)) {
      ctx.beginPath();
      ctx.arc(sx(m.pt[0]), sy(m.pt[1]), 3, 0, 6.3);
      ctx.fill();
      ctx.fillText(m.label, sx(m.pt[0]) + 5, sy(m.pt[1]) + 14);
    }
  }
}


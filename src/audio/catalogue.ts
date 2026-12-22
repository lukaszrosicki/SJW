// The sound slots (docs/scenery/H3_PLAN.md, stage 5): what can sound, the two proposals of each, and how loud each one is
// next to the others. The sample page (sound-lab.html) lists exactly this; the game will play from the same list.
import { level, type Pcm } from './dsp';
import { flightLoop, rainLoop, signalShot, snowfallLoop, windLoop } from './sounds/air';
import { crowdBed, reactionLoudness, reactionShot, type Reaction, type Stands } from './sounds/crowd';
import { fallShot, inrunLoop, landingShot, outrunLoop, takeoffShot, type InrunSurface, type LandingSurface, type Proposal } from './sounds/snow';

export type { Attendance, Reaction, Stands } from './sounds/crowd';
export type { InrunSurface, LandingSurface, Proposal } from './sounds/snow';

export const PROPOSALS: readonly Proposal[] = ['a', 'b'];

/** what some slots need to know besides the proposal */
export interface RenderContext {
  /** the take-off sounds like the inrun it leaves */
  inrun: InrunSurface;
  /** how many people take part in a reaction */
  stands: Stands;
}
export const DEFAULT_CONTEXT: RenderContext = { inrun: 'ice', stands: 'full' };

export interface SoundSlot {
  id: SlotId;
  group: string;
  label: string;
  kind: 'loop' | 'shot';
  /** the context fields the sound depends on */
  uses?: (keyof RenderContext)[];
  about: Record<Proposal, string>;
  render(which: Proposal, ctx: RenderContext): Pcm;
}

export type SlotId =
  | `inrun.${InrunSurface}`
  | 'takeoff'
  | 'wind.calm'
  | 'wind.windy'
  | 'flight'
  | 'precip.snow'
  | 'precip.rain'
  | `${'landing' | 'outrun' | 'fall'}.${LandingSurface}`
  | `crowd.${Stands}`
  | `cheer.${Reaction}`
  | 'signal';

const INRUN: [InrunSurface, string, Record<Proposal, string>][] = [
  ['ice', 'Najazd lodowy', { a: 'gładki, jasny szum w lodowym torze', b: 'twardszy, z dzwoniącymi tonami toru' }],
  ['snow', 'Najazd śnieżny', { a: 'miękki, stłumiony szum ubitego śniegu', b: 'ziarnisty, śnieg skrzypi pod nartami' }],
  ['summer', 'Najazd letni', { a: 'równy mokry szum z drobnym terkotem', b: 'wyraźny terkot porcelanowych ślizgów' }],
];

const COVER: [LandingSurface, string][] = [['snow', 'śnieg'], ['matting', 'igelit']];

const CHEER: [Reaction, string, Record<Proposal, string>][] = [
  ['weak', 'Słaby skok', { a: 'uprzejme oklaski', b: 'oklaski i pojedyncze dzwonki' }],
  ['good', 'Dobry skok', { a: 'okrzyk i oklaski', b: 'to samo z krowimi dzwonkami' }],
  ['great', 'Bardzo dobry skok', { a: 'głośny okrzyk i oklaski', b: 'z dzwonkami i trąbkami' }],
  ['record', 'Rekord', { a: 'długa wrzawa z gwizdami', b: 'z dzwonkami i trąbkami' }],
  ['fall', 'Upadek', { a: 'długi jęk „ooo”, potem oklaski', b: 'krótkie westchnienie, potem oklaski' }],
];

/** loudness of a generated sound (RMS at full volume); together they set the mix */
const mono = (x: Float32Array, rms: number): Pcm => level([x], rms);

export const SLOTS: readonly SoundSlot[] = [
  ...INRUN.map(([s, label, about]): SoundSlot => ({ id: `inrun.${s}`, group: 'Najazd', label, kind: 'loop', about, render: (p) => mono(inrunLoop(s, p), 0.14) })),
  {
    id: 'takeoff', group: 'Najazd', label: 'Wybicie', kind: 'shot', uses: ['inrun'],
    about: { a: 'dwa stuknięcia nart i świst', b: 'krótkie szurnięcie, jedno stuknięcie i świst' },
    render: (p, c) => mono(takeoffShot(c.inrun, p), 0.085),
  },
  {
    id: 'wind.calm', group: 'Powietrze', label: 'Wiatr: cicho', kind: 'loop',
    about: { a: 'ciemny, spokojny powiew', b: 'jaśniejszy, z lekkim szelestem' },
    render: (p) => level(windLoop(false, p), 0.045),
  },
  {
    id: 'wind.windy', group: 'Powietrze', label: 'Wiatr: wietrznie', kind: 'loop',
    about: { a: 'szerokie porywy', b: 'porywy z pogwizdywaniem przy wieży' },
    render: (p) => level(windLoop(true, p), 0.13),
  },
  {
    id: 'flight', group: 'Powietrze', label: 'Lot (pęd powietrza)', kind: 'loop',
    about: { a: 'gładki szum pędu', b: 'z łopotaniem kombinezonu' },
    render: (p) => level(flightLoop(p), 0.14),
  },
  {
    id: 'precip.snow', group: 'Opad', label: 'Śnieg', kind: 'loop',
    about: { a: 'bardzo cichy, miękki szum', b: 'to samo z drobnym szelestem płatków o kurtkę' },
    render: (p) => level(snowfallLoop(p), 0.022),
  },
  {
    id: 'precip.rain', group: 'Opad', label: 'Deszcz', kind: 'loop',
    about: { a: 'równy, średni deszcz', b: 'większe krople, bliżej' },
    render: (p) => level(rainLoop(p), 0.07),
  },
  ...COVER.flatMap(([s, name]): SoundSlot[] => [
    {
      id: `landing.${s}`, group: 'Lądowanie', label: `Lądowanie: ${name}`, kind: 'shot',
      about: { a: 'dwie narty prawie naraz, krótkie uderzenie', b: 'niższe uderzenie, narty wyraźnie jedna po drugiej (telemark)' },
      render: (p) => mono(landingShot(s, p), 0.1),
    },
    {
      id: `outrun.${s}`, group: 'Lądowanie', label: `Wybieg: ${name}`, kind: 'loop',
      about: { a: 'równy ślizg', b: 'hamowanie: szuranie krawędzią na zmianę' },
      render: (p) => mono(outrunLoop(s, p), 0.11),
    },
    {
      id: `fall.${s}`, group: 'Lądowanie', label: `Upadek: ${name}`, kind: 'shot',
      about: { a: 'seria uderzeń coraz rzadziej', b: 'jedno mocne uderzenie i długi ślizg' },
      render: (p) => mono(fallShot(s, p), 0.1),
    },
  ]),
  {
    id: 'crowd.few', group: 'Trybuny', label: 'Tło: mało ludzi', kind: 'loop',
    about: { a: 'spokojne rozmowy', b: 'żywsze, czasem dzwonek' },
    render: (p) => level(crowdBed('few', p), 0.032),
  },
  {
    id: 'crowd.full', group: 'Trybuny', label: 'Tło: pełne', kind: 'loop',
    about: { a: 'gwar dużego tłumu', b: 'gwar z dzwonkami, okrzykami i trąbkami' },
    render: (p) => level(crowdBed('full', p), 0.085),
  },
  ...CHEER.map(([k, label, about]): SoundSlot => ({
    id: `cheer.${k}`, group: 'Reakcje trybun', label, kind: 'shot', uses: ['stands'], about,
    render: (p, c) => level(reactionShot(k, c.stands, p), 0.17 * reactionLoudness(k) * (c.stands === 'full' ? 1 : 0.5)),
  })),
  {
    id: 'signal', group: 'Sygnały', label: 'Sygnał startu (skoczek na belce)', kind: 'shot',
    about: { a: 'trzy krótkie piknięcia i dłuższe wyższe', b: 'łagodny gong na dwóch nutach' },
    render: (p) => mono(signalShot(p), 0.09),
  },
];

export const slotById = (id: SlotId): SoundSlot => SLOTS.find((s) => s.id === id)!;

/** the key of a rendered sound: the same key = the same samples */
export const renderKey = (slot: SoundSlot, which: Proposal, ctx: RenderContext): string =>
  [slot.id, which, ...(slot.uses ?? []).map((u) => ctx[u])].join('|');

// What sounds where, and who decides. Three levels, each replacing a whole slot of the one below:
//   1 the defaults here (the user's choice from the sample page, 2026-11-30),
//   2 the shared file public/sounds/sounds.json (editor tab "Dźwięk", "wszystkie skocznie"),
//   3 the hill's own `sound.slots` ("tylko ta skocznia").
// A slot may carry variants for a season and / or a weather, picked by the same rule as the picture variants of a layer.
// The hill also says how full the stands are (`attendance`, a field of its own: the drawing of the crowd will share it).
// Pure, no DOM; everything read from a file is checked here.
import { SEASONS, WEATHERS, seasonOf, weatherOf, type LightStyleId, type SeasonId, type WeatherId } from '../vector/light/styles';
import { SLOTS, type Attendance, type InrunSurface, type LandingSurface, type Proposal, type SlotId, type Stands } from './catalogue';

export type SoundPick = Proposal | 'off' | 'file';

export interface SoundChoice {
  pick: SoundPick;
  /** 1 = as made, 0..2 */
  volume: number;
  /** pick 'file': a file name in public/sounds/files */
  file?: string;
  /** author and licence of the file (docs/14: only own, CC0 or CC-BY with the author) */
  credit?: string;
}

export type SoundVariant = SoundChoice & { season?: SeasonId; weather?: WeatherId };
export type SlotSettings = SoundChoice & { variants?: SoundVariant[] };
export type SlotTable = Partial<Record<SlotId, SlotSettings>>;

/** public/sounds/sounds.json */
export interface SoundsFile {
  version: 1;
  slots: SlotTable;
}

export type PrecipSound = 'none' | 'snow' | 'rain';

/** `sound` of a hill; every field missing = automatic */
export interface HillSound {
  /** missing = summer track in summer, ice in winter */
  inrun?: InrunSurface;
  /** missing = what the game draws */
  precip?: PrecipSound;
  slots?: SlotTable;
}

export const SOUNDS_FILE_PATH = 'sounds/sounds.json';
export const SOUND_FILES_DIR = 'sounds/files';
/** the editor keeps its unsaved shared sounds here, so the test jump (?draft=1) hears them */
export const SOUNDS_DRAFT_KEY = 'sj2027.sounds.draft';
export const MAX_VOLUME = 2;

export const ATTENDANCES: readonly [Attendance, string][] = [['empty', 'puste'], ['few', 'mało ludzi'], ['full', 'pełne']];
export const INRUN_SURFACES: readonly [InrunSurface, string][] = [['ice', 'lodowy'], ['snow', 'śnieżny'], ['summer', 'letni']];
export const PRECIPS: readonly [PrecipSound, string][] = [['none', 'brak'], ['snow', 'śnieg'], ['rain', 'deszcz']];

const of = (pick: SoundPick, volume = 1): SlotSettings => ({ pick, volume });

/** chosen by the user on sound-lab.html, 2026-11-30; two slots left unmarked there play A, as the demo jump did */
export const DEFAULT_SLOTS: Readonly<Record<SlotId, SlotSettings>> = {
  'inrun.ice': of('a'),
  'inrun.snow': of('b'),
  'inrun.summer': of('b'),
  takeoff: of('a'),
  'wind.calm': of('a'),
  'wind.windy': of('b', 0.25),
  flight: of('off'),
  'precip.snow': of('off'),
  'precip.rain': of('b', 0.4),
  'landing.snow': of('off'),
  'outrun.snow': of('a', 0.3),
  'fall.snow': of('off'),
  'landing.matting': of('off'),
  'outrun.matting': of('b'),
  'fall.matting': of('off'),
  'crowd.few': of('off'),
  'crowd.full': of('off'),
  'cheer.weak': of('a'),
  'cheer.good': of('b'),
  'cheer.great': of('b'),
  'cheer.record': of('b'),
  'cheer.fall': of('a'),
  signal: of('b'),
};

export const isSoundFileName = (v: unknown): v is string => typeof v === 'string' && /^[\w-]+\.(wav|ogg|mp3)$/i.test(v);

function choiceFrom(v: unknown): SoundChoice | null {
  const o = v as Partial<SoundChoice> | null;
  if (!o || typeof o !== 'object' || !['a', 'b', 'off', 'file'].includes(o.pick as string)) return null;
  const out: SoundChoice = {
    pick: o.pick as SoundPick,
    volume: typeof o.volume === 'number' && Number.isFinite(o.volume) ? Math.max(0, Math.min(MAX_VOLUME, o.volume)) : 1,
  };
  if (isSoundFileName(o.file)) out.file = o.file;
  if (typeof o.credit === 'string' && o.credit) out.credit = o.credit;
  return out;
}

/** a slot table from a file: unknown slots and broken entries are dropped */
export function normalizeSlots(raw: unknown): SlotTable {
  const out: SlotTable = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const s of SLOTS) {
    const v = (raw as Record<string, unknown>)[s.id] as { variants?: unknown } | undefined;
    const base = choiceFrom(v);
    if (!base) continue;
    const slot: SlotSettings = base;
    const variants = (Array.isArray(v!.variants) ? v!.variants : []).flatMap((x): SoundVariant[] => {
      const c = choiceFrom(x);
      if (!c) return [];
      const { season, weather } = x as SoundVariant;
      const when: Pick<SoundVariant, 'season' | 'weather'> = {};
      if (SEASONS.some((q) => q.id === season)) when.season = season;
      if (WEATHERS.some((q) => q.id === weather)) when.weather = weather;
      return when.season || when.weather ? [{ ...c, ...when }] : [];
    });
    if (variants.length) slot.variants = variants;
    out[s.id] = slot;
  }
  return out;
}

export const parseSoundsFile = (raw: unknown): SoundsFile => ({ version: 1, slots: normalizeSlots((raw as { slots?: unknown } | null)?.slots) });
export const emptySoundsFile = (): SoundsFile => ({ version: 1, slots: {} });

export function normalizeHillSound(raw: unknown): HillSound {
  const o = (raw && typeof raw === 'object' ? raw : {}) as HillSound;
  const out: HillSound = {};
  if (INRUN_SURFACES.some(([id]) => id === o.inrun)) out.inrun = o.inrun;
  if (PRECIPS.some(([id]) => id === o.precip)) out.precip = o.precip;
  const slots = normalizeSlots(o.slots);
  if (Object.keys(slots).length) out.slots = slots;
  return out;
}

export const normalizeAttendance = (v: unknown): Attendance => (v === 'few' || v === 'full' ? v : 'empty');

export type SlotSource = 'default' | 'shared' | 'hill';

/** the settings of a slot and where they come from */
export function slotSettings(id: SlotId, shared: SlotTable, hill?: SlotTable): { settings: SlotSettings; source: SlotSource } {
  const own = hill?.[id];
  if (own) return { settings: own, source: 'hill' };
  const common = shared[id];
  return common ? { settings: common, source: 'shared' } : { settings: DEFAULT_SLOTS[id], source: 'default' };
}

/** what plays in a lighting style: the best fitting variant (season + weather > season > weather), else the slot itself */
export function choiceIn(s: SlotSettings, style: LightStyleId): SoundChoice {
  let best: SoundChoice = s;
  let score = 0;
  for (const v of s.variants ?? []) {
    if ((v.season && v.season !== seasonOf(style)) || (v.weather && v.weather !== weatherOf(style))) continue;
    const n = (v.season ? 2 : 0) + (v.weather ? 1 : 0);
    if (n > score) [best, score] = [v, n];
  }
  return best;
}

/** the surroundings of a jump as the sound hears them */
export interface SoundScene {
  attendance: Attendance;
  inrun: InrunSurface;
  landing: LandingSurface;
  precip: PrecipSound;
}

/** what the editor's test jump (or the address bar) forces */
export type SoundTest = Partial<Pick<SoundScene, 'attendance' | 'inrun' | 'precip'>>;

/** `falling`: the game draws precipitation (it draws none in summer) */
export function soundScene(hill: { attendance?: unknown; sound?: unknown } | undefined, style: LightStyleId, falling: boolean, test: SoundTest = {}): SoundScene {
  const own = normalizeHillSound(hill?.sound);
  const summer = seasonOf(style) === 'summer';
  return {
    attendance: test.attendance ?? normalizeAttendance(hill?.attendance),
    inrun: test.inrun ?? own.inrun ?? (summer ? 'summer' : 'ice'),
    landing: summer ? 'matting' : 'snow',
    precip: test.precip ?? own.precip ?? (falling ? (summer ? 'rain' : 'snow') : 'none'),
  };
}

/** the parts a jump can play; each is one slot in a given scene (or none) */
export type SoundRole =
  | 'signal' | 'inrun' | 'takeoff' | 'calm' | 'windy' | 'flight' | 'precip' | 'landing' | 'outrun' | 'fall' | 'bed'
  | 'cheer.weak' | 'cheer.good' | 'cheer.great' | 'cheer.record' | 'cheer.fall';

/** the slots of a scene, in the order they are worth preparing: what is heard first comes first */
export function sceneSlots(s: SoundScene): Partial<Record<SoundRole, SlotId>> {
  const stands: Stands | null = s.attendance === 'empty' ? null : s.attendance;
  const out: Partial<Record<SoundRole, SlotId>> = {
    calm: 'wind.calm',
    windy: 'wind.windy',
    inrun: `inrun.${s.inrun}`,
    signal: 'signal',
    takeoff: 'takeoff',
    flight: 'flight',
  };
  if (s.precip !== 'none') out.precip = `precip.${s.precip}`;
  if (stands) out.bed = `crowd.${stands}`;
  out.landing = `landing.${s.landing}`;
  out.fall = `fall.${s.landing}`;
  out.outrun = `outrun.${s.landing}`;
  if (stands) for (const k of ['good', 'weak', 'great', 'fall', 'record'] as const) out[`cheer.${k}`] = `cheer.${k}`;
  return out;
}

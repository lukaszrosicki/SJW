// Jumper HD: the catalogue of outfit pieces (suit, skis, helmet, gloves, bib) and the ready-made kits. Pure data; look.ts
// turns a choice into the CSS (and SVG gradients) of a sprite file. Labels are what the UI shows (Polish).
//
// A piece is described by base colours; every element derives its own shading ramp from a base colour (look.ts), so a new
// variant is one line. `stops` run along the silhouette: suit 0 = shoulders … 1 = ankles, skis 0 = tail … 1 = tip.
// Two equal positions = a hard edge (two-colour pattern), different positions = a smooth gradient (Skoki 2002 style).

export type Slot = 'suit' | 'skis' | 'helmet' | 'gloves' | 'bib';
export const SLOTS_ORDER: readonly Slot[] = ['suit', 'skis', 'helmet', 'gloves', 'bib'];
export const SLOT_LABELS: Readonly<Record<Slot, string>> = { suit: 'kombinezon', skis: 'narty', helmet: 'kask', gloves: 'rękawice', bib: 'plastron' };

export type Group = 'SJ3' | 'gładkie' | 'gradient' | 'wzór';
export type Stop = readonly [number, string];

export interface Piece {
  id: string;
  label: string;
  group: Group;
  /** one stop = a plain colour */
  stops: readonly Stop[];
  /** a hand-given shading ramp instead of the derived one (the SJ3 colours, so the old look is unchanged) */
  ramp?: readonly string[];
  /** suit: colour of the shadow-side strip of every limb (side panels); helmet: the stripe */
  accent?: string;
}

const solid = (id: string, label: string, hex: string, group: Group = 'gładkie', ramp?: readonly string[], accent?: string): Piece => ({
  id, label, group, stops: [[0, hex]], ...(ramp ? { ramp } : {}), ...(accent ? { accent } : {}),
});
/** a smooth gradient through evenly spaced colours */
const grad = (id: string, label: string, ...hex: string[]): Piece => ({ id, label, group: 'gradient', stops: hex.map((c, i): Stop => [i / (hex.length - 1), c]) });
/** hard-edged bands: [colour, where it ends] … the last one ends at 1 */
const bands = (id: string, label: string, ...parts: [string, number][]): Piece => {
  const stops: Stop[] = [];
  let from = 0;
  for (const [c, to] of parts) {
    stops.push([from, c], [to, c]);
    from = to;
  }
  return { id, label, group: 'wzór', stops };
};
const panels = (id: string, label: string, body: string, side: string): Piece => ({ id, label, group: 'wzór', stops: [[0, body]], accent: side });

export const SUIT_PIECES: readonly Piece[] = [
  // the eight SJ3 suits (SJ3 Suits[], ramps as applyOutfit makes them)
  solid('violet', 'fioletowy', '#d745d7', 'SJ3', ['#d745d7', '#ba3dba', '#a235a2', '#862d86']),
  solid('orange', 'pomarańczowy', '#df862d', 'SJ3', ['#df862d', '#c27528', '#a66522', '#8e551c']),
  solid('green', 'zielony', '#2dc249', 'SJ3', ['#2dc249', '#28aa41', '#209238', '#1c7d2d']),
  solid('blue', 'niebieski', '#6171ff', 'SJ3', ['#6171ff', '#5561e3', '#4955c2', '#3d45a2']),
  solid('red', 'czerwony', '#ff4545', 'SJ3', ['#ff4545', '#df3d3d', '#c23535', '#a22d2d']),
  solid('grey', 'szary', '#868686', 'SJ3', ['#868686', '#757575', '#656575', '#555555']),
  solid('black', 'czarny', '#282828', 'SJ3', ['#656565', '#515151', '#3d3d3d', '#282828']),
  solid('purple', 'purpurowy', '#b645ff', 'SJ3', ['#b645ff', '#9e3ddf', '#8a35c2', '#712da2']),
  solid('crimson', 'karmazynowy', '#b3122e'),
  solid('navy', 'granatowy', '#1d2c66'),
  solid('sky', 'błękitny', '#3fb6f2'),
  solid('yellow', 'żółty', '#ffd21f'),
  solid('pink', 'różowy neon', '#ff3d9a'),
  solid('white', 'biały', '#e8ecf4'),
  grad('fire', 'ogień', '#ffe53b', '#ff8a14', '#d4121c'),
  grad('ocean', 'ocean', '#5ef2e6', '#1d7fe0', '#132a7a'),
  grad('sunset', 'zachód słońca', '#ffd34d', '#ff4f8b', '#5b1fa6'),
  grad('forest', 'las', '#c8f53c', '#1f9e4a', '#0b3d2e'),
  grad('ice', 'lód', '#ffffff', '#7fd4ff', '#1f55c9'),
  grad('lava', 'lawa', '#ff3b1f', '#8c0f12', '#17070a'),
  grad('rainbow', 'tęcza', '#ff2d2d', '#ffa21f', '#ffe92b', '#2fc94a', '#2a8bff', '#8a3df0'),
  grad('neon', 'neon', '#ff2bd6', '#7a5cff', '#14e8ff'),
  grad('gold', 'złoto', '#fff2a8', '#e8ac1c', '#7a4a08'),
  grad('night', 'noc', '#9a4dff', '#232c8f', '#0a0d1f'),
  bands('split-pl', 'biało-czerwony', ['#f4f4f4', 0.5], ['#d81324', 1]),
  bands('split-bee', 'żółto-czarny', ['#ffd21f', 0.5], ['#202028', 1]),
  bands('stripes', 'pasy niebiesko-białe', ['#1c4fd6', 0.22], ['#f4f4f4', 0.42], ['#1c4fd6', 0.62], ['#f4f4f4', 0.82], ['#1c4fd6', 1]),
  bands('belt', 'czarny z czerwonym pasem', ['#1f1f27', 0.42], ['#e8202a', 0.62], ['#1f1f27', 1]),
  panels('side-red', 'czarny, boki czerwone', '#24242e', '#ff2f2f'),
  panels('side-blue', 'biały, boki niebieskie', '#e9edf4', '#1f5ae0'),
];

export const SKI_PIECES: readonly Piece[] = [
  solid('yellow', 'żółte', '#ffff82', 'SJ3'),
  solid('white', 'białe', '#f3f3f3', 'SJ3'),
  solid('green', 'zielone', '#86f386', 'SJ3'),
  solid('red', 'czerwone', '#ffaeae', 'SJ3'),
  solid('black', 'czarne', '#25252d'),
  solid('blue', 'niebieskie', '#2457e6'),
  solid('crimson', 'karmazynowe', '#c8102e'),
  solid('orange', 'pomarańczowe', '#ff8c14'),
  solid('lime', 'limonkowe', '#a8ee14'),
  solid('cyan', 'turkusowe', '#14d8e0'),
  solid('pink', 'różowe', '#ff3d9a'),
  solid('violet', 'fioletowe', '#7a2fd0'),
  solid('silver', 'srebrne', '#aab4c4'),
  solid('gold', 'złote', '#e8b023'),
  grad('fire', 'ogień', '#d4121c', '#ff8a14', '#ffe53b'),
  grad('ocean', 'ocean', '#132a7a', '#1d7fe0', '#5ef2e6'),
  grad('sunset', 'zachód słońca', '#5b1fa6', '#ff4f8b', '#ffd34d'),
  grad('neon', 'neon', '#14e8ff', '#7a5cff', '#ff2bd6'),
  grad('night', 'noc', '#0a0d1f', '#232c8f', '#9a4dff'),
  grad('rainbow', 'tęcza', '#8a3df0', '#2a8bff', '#2fc94a', '#ffe92b', '#ffa21f', '#ff2d2d'),
  bands('tips-red', 'czarne, czerwone dzioby', ['#25252d', 0.68], ['#e8202a', 1]),
  bands('tips-black', 'żółte, czarne dzioby', ['#ffd21f', 0.68], ['#202028', 1]),
  bands('flag', 'biało-czerwone', ['#f4f4f4', 0.5], ['#d81324', 1]),
  bands('striped', 'pasiaste', ['#25252d', 0.2], ['#ffe14d', 0.4], ['#25252d', 0.6], ['#ffe14d', 0.8], ['#25252d', 1]),
];

/** helmets: shell colour + stripe (accent) */
const lid = (id: string, label: string, shell: string, stripe: string, ramp?: readonly string[]): Piece => solid(id, label, shell, ramp ? 'SJ3' : 'gładkie', ramp, stripe);
export const HELMET_PIECES: readonly Piece[] = [
  lid('grey', 'szary, żółty pas', '#b9bec8', '#ffe14d', ['#eef1f5', '#b9bec8', '#767c88']),
  lid('white', 'biały, czerwony pas', '#e6e9f0', '#e8202a'),
  lid('white-blue', 'biały, niebieski pas', '#e6e9f0', '#1f5ae0'),
  lid('black', 'czarny, biały pas', '#2a2a34', '#f4f4f4'),
  lid('black-red', 'czarny, czerwony pas', '#2a2a34', '#ff2f2f'),
  lid('black-gold', 'czarny, złoty pas', '#2a2a34', '#f2b81f'),
  lid('red', 'czerwony, biały pas', '#e0182a', '#f4f4f4'),
  lid('crimson', 'bordowy, złoty pas', '#7d0f26', '#f2b81f'),
  lid('blue', 'niebieski, biały pas', '#2457e6', '#f4f4f4'),
  lid('navy', 'granatowy, czerwony pas', '#1d2c66', '#ff3a3a'),
  lid('sky', 'błękitny, granatowy pas', '#4fc0f5', '#14225c'),
  lid('green', 'zielony, biały pas', '#1f9e4a', '#f4f4f4'),
  lid('lime', 'limonkowy, czarny pas', '#b4f01c', '#1b1b22'),
  lid('yellow', 'żółty, czarny pas', '#ffd21f', '#1b1b22'),
  lid('orange', 'pomarańczowy, biały pas', '#ff7a12', '#ffffff'),
  lid('pink', 'różowy, czarny pas', '#ff3d9a', '#1b1b22'),
  lid('violet', 'fioletowy, żółty pas', '#7a2fd0', '#ffe14d'),
  lid('cyan', 'turkusowy, różowy pas', '#14c8d0', '#ff3d9a'),
  lid('gold', 'złoty, biały pas', '#e8ac1c', '#fff7d0'),
  lid('silver', 'srebrny, niebieski pas', '#9aa6ba', '#2457e6'),
  lid('plain-red', 'czerwony gładki', '#e0182a', '#e0182a'),
  lid('plain-black', 'czarny gładki', '#23232c', '#23232c'),
];

export const GLOVE_PIECES: readonly Piece[] = [
  solid('yellow', 'żółte', '#ffe14d', 'SJ3', ['#ffe14d', '#c79f22']),
  solid('white', 'białe', '#f0f2f6'),
  solid('black', 'czarne', '#2c2c36'),
  solid('red', 'czerwone', '#e8202a'),
  solid('blue', 'niebieskie', '#2a63ee'),
  solid('green', 'zielone', '#25b050'),
  solid('orange', 'pomarańczowe', '#ff7a12'),
  solid('pink', 'różowe', '#ff3d9a'),
];

/** the bib over the torso; `none` = no bib: the torso shows the suit (gradients and patterns are seen best this way) */
export const BIB_NONE = 'none';
export const BIB_PIECES: readonly Piece[] = [
  solid('white', 'biały', '#f2f1ec', 'SJ3', ['#f2f1ec', '#c3c4ce']),
  solid('leader', 'lidera (żółty)', '#ffd83a', 'SJ3', ['#ffd83a', '#c9a21e']),
  solid('red', 'czerwony', '#e0202c'),
  solid('blue', 'niebieski', '#2a5fe0'),
  solid('green', 'zielony', '#21a04c'),
  solid('black', 'czarny', '#26262e'),
  solid(BIB_NONE, 'bez plastronu', '#000000'),
];

export const PIECES: Readonly<Record<Slot, readonly Piece[]>> = { suit: SUIT_PIECES, skis: SKI_PIECES, helmet: HELMET_PIECES, gloves: GLOVE_PIECES, bib: BIB_PIECES };

export type JumperLook = Readonly<Record<Slot, string>>;
/** the SJ3 look the HD sets are drawn with */
export const DEFAULT_LOOK: JumperLook = { suit: 'violet', skis: 'yellow', helmet: 'grey', gloves: 'yellow', bib: 'white' };

export interface Kit {
  id: string;
  label: string;
  look: JumperLook;
}
const kit = (id: string, label: string, suit: string, skis: string, helmet: string, gloves: string, bib = 'white'): Kit => ({ id, label, look: { suit, skis, helmet, gloves, bib } });

export const KITS: readonly Kit[] = [
  kit('sj3', 'Klasyk', 'violet', 'yellow', 'grey', 'yellow'),
  kit('sj3-orange', 'Pomarańcz', 'orange', 'white', 'black', 'black'),
  kit('sj3-green', 'Zieleń', 'green', 'white', 'white', 'white'),
  kit('sj3-blue', 'Błękit', 'blue', 'white', 'white-blue', 'white'),
  kit('sj3-red', 'Czerwień', 'red', 'white', 'red', 'black'),
  kit('sj3-black', 'Czerń', 'black', 'yellow', 'black-gold', 'yellow'),
  kit('crimson', 'Karmazyn', 'crimson', 'black', 'crimson', 'black'),
  kit('navy', 'Granat', 'navy', 'crimson', 'navy', 'red'),
  kit('bumblebee', 'Trzmiel', 'yellow', 'black', 'black-gold', 'black', 'black'),
  kit('flamingo', 'Flaming', 'pink', 'black', 'plain-black', 'black', 'black'),
  kit('fire', 'Ogień', 'fire', 'fire', 'black-red', 'black', BIB_NONE),
  kit('ocean', 'Ocean', 'ocean', 'ocean', 'navy', 'white', BIB_NONE),
  kit('sunset', 'Zachód słońca', 'sunset', 'sunset', 'violet', 'yellow', BIB_NONE),
  kit('forest', 'Las', 'forest', 'lime', 'green', 'black', BIB_NONE),
  kit('ice', 'Lód', 'ice', 'blue', 'white-blue', 'blue', BIB_NONE),
  kit('lava', 'Lawa', 'lava', 'orange', 'plain-black', 'orange', BIB_NONE),
  kit('rainbow', 'Tęcza', 'rainbow', 'rainbow', 'white', 'white', BIB_NONE),
  kit('neon', 'Neon', 'neon', 'neon', 'cyan', 'pink', BIB_NONE),
  kit('gold', 'Złoty orzeł', 'gold', 'gold', 'gold', 'white', BIB_NONE),
  kit('night', 'Nocny lot', 'night', 'night', 'black', 'blue', BIB_NONE),
  kit('poland', 'Biało-czerwoni', 'split-pl', 'flag', 'white', 'red', BIB_NONE),
  kit('wasp', 'Osa', 'split-bee', 'striped', 'yellow', 'black', BIB_NONE),
  kit('sailor', 'Marynarz', 'stripes', 'blue', 'white-blue', 'blue', BIB_NONE),
  kit('racer', 'Rajdowiec', 'belt', 'tips-red', 'black-red', 'red', BIB_NONE),
  kit('carbon', 'Karbon', 'side-red', 'tips-red', 'plain-red', 'red', BIB_NONE),
  kit('glacier', 'Lodowiec', 'side-blue', 'black', 'silver', 'black', BIB_NONE),
  kit('contrast-snow', 'Na jasny śnieg', 'navy', 'black', 'red', 'red', 'black'),
  kit('contrast-dark', 'Na ciemne tło', 'yellow', 'orange', 'orange', 'white'),
];

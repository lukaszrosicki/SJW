// The colours of the scenery styles: ramps from shade to light, day colours only (tint.ts makes the other times of day).
// A generator takes its colours from here and nowhere else.
import type { SeasonId, WeatherId } from '../light/styles';

export interface SceneryPalette {
  sky: readonly [top: string, middle: string, low: string, horizon: string];
  cloud: readonly [shade: string, body: string, light: string];
  rock: readonly string[];
  /** rock of the far mountains, five tones */
  massif: readonly string[];
  snow: readonly string[];
  forest: readonly string[];
  meadow: readonly string[];
  /** near spruces */
  spruce: readonly [string, string, string, string];
  trunk: string;
  bush: readonly string[];
  /** the ground beside the hill, five tones */
  ground: readonly string[];
  /** groomed snow of the hill: deep shade, shade, body, light */
  piste: readonly [string, string, string, string];
  /** the landing hill and the run-out in summer: plastic matting / grass */
  mat: readonly [string, string, string, string];
  concrete: readonly string[];
  steel: readonly string[];
  wood: readonly string[];
  roof: readonly string[];
  wall: readonly string[];
  glass: readonly [dark: string, body: string, light: string, glint: string];
  /** boards along the run-out: no yellow */
  boards: readonly string[];
  red: string;
  blue: string;
  white: string;
  ink: string;
  lamp: readonly [core: string, glow: string];
  window: string;
  flower: string;
  /** open water: deep, body, light, glint */
  water: readonly [string, string, string, string];
  /** broad-leaved trees, four tones: bare twigs in winter, leaves or blossom in summer */
  leaf: Readonly<Record<SeasonId, readonly string[]>>;
  /** painted timber houses: shade, body, light of every colour in use */
  paint: readonly (readonly [string, string, string])[];
  /** bark of the broad-leaved trees: shade, light */
  bark: readonly [string, string];
}

/** bare twigs of the winter: shade to light */
const TWIGS = ['#4c4654', '#786e7e', '#a69db0', '#d9d6e2'] as const;

const SNOW = ['#6f9fd2', '#9cc1e6', '#c6dcf2', '#e6f1fb', '#ffffff'] as const;

const TATRA: SceneryPalette = {
  sky: ['#0f66c6', '#2f8fe4', '#74bff3', '#cfeafb'],
  cloud: ['#a9cfee', '#e3f2fc', '#ffffff'],
  rock: ['#3f5270', '#61748f', '#8fa1b8', '#c3d0de'],
  massif: ['#2a4068', '#3f5c88', '#6581a8', '#91a9c6', '#bccbdd'],
  snow: SNOW,
  forest: ['#0c3643', '#124b4c', '#1c6054', '#2d765b', '#478f66'],
  meadow: ['#2f6a4c', '#458654', '#67a059', '#8ab865', '#adcb76'],
  spruce: ['#0a2b36', '#124a45', '#236b55', '#48915f'],
  trunk: '#46301f',
  bush: ['#133f36', '#266244', '#46874a', '#7db158'],
  ground: ['#2c5636', '#3b6a3b', '#527f41', '#709a4a', '#c0cf6d'],
  piste: ['#7fa9d6', '#b0cfec', '#e2effa', '#ffffff'],
  mat: ['#1f6a48', '#3a9a5c', '#69c272', '#a9e08a'],
  concrete: ['#3a4760', '#55647f', '#7788a2', '#9dacc1', '#c8d3e0'],
  steel: ['#1c2a44', '#2f4363', '#4a6288', '#7e97b8', '#c5d4e6'],
  wood: ['#4a2a17', '#7a431f', '#a9652c', '#cf8c45', '#e9b878'],
  roof: ['#2b3a52', '#425672', '#5f7591'],
  wall: ['#b7a68d', '#d9c9ae', '#f1e6d0'],
  glass: ['#123c74', '#1f6fc0', '#5db2ee', '#d5f0ff'],
  boards: ['#d3262e', '#ffffff', '#1557b8', '#6fb7ea'],
  red: '#d3262e',
  blue: '#1557b8',
  white: '#ffffff',
  ink: '#142440',
  lamp: ['#fffdf0', '#ffe9a8'],
  window: '#ffd37a',
  flower: '#8a5cc8',
  water: ['#0f4f94', '#1f77c2', '#58a9e4', '#c4e6fa'],
  leaf: { winter: TWIGS, summer: ['#17452f', '#2c6b39', '#569345', '#92bd58'] },
  paint: [['#8a1f22', '#c23330', '#dd5a4a'], ['#b98a2c', '#e2b548', '#f3d27c'], ['#a9b4c2', '#dfe6ee', '#ffffff']],
  bark: ['#3c2a24', '#6b4c3c'],
};

/** high limestone chain in clear air: cooler rock, fresh green alms */
const ALPY: SceneryPalette = {
  ...TATRA,
  sky: ['#0a58ba', '#2684e0', '#6cbcf4', '#d4edfc'],
  massif: ['#34466a', '#50658c', '#7d90ae', '#aab7ca', '#d3dae4'],
  forest: ['#0d3a3c', '#15503f', '#226849', '#3a8150', '#62a058'],
  meadow: ['#2f7a3f', '#4f9a42', '#79b84a', '#a5cf5c', '#cfe27e'],
  ground: ['#2d6a35', '#418238', '#5f9c3e', '#86b84c', '#d8d860'],
  wood: ['#4b2512', '#7f421c', '#b16a2c', '#d99548', '#f0c280'],
  roof: ['#4a3128', '#6d4636', '#92644c'],
  wall: ['#bdb4a4', '#e4dccd', '#fbf6ea'],
};

/** low, soft, wooded mountains; warm light, rust of the beeches, white houses with red roofs */
const BESKIDY: SceneryPalette = {
  ...TATRA,
  sky: ['#2a78cc', '#559fe2', '#9acdf0', '#f0ecd8'],
  forest: ['#143f3a', '#1d5745', '#2f7050', '#4a8a58', '#74a563'],
  meadow: ['#4a7a3e', '#689646', '#8bb053', '#b2c868', '#d6da8c'],
  spruce: ['#0f3230', '#1b5140', '#33704c', '#5d9658'],
  ground: ['#3d6a35', '#527f3a', '#719844', '#97b352', '#dccb66'],
  leaf: { winter: ['#564349', '#816a68', '#a9958f', '#d8ccc6'], summer: ['#1d4a2c', '#357036', '#669843', '#a6bf55'] },
  roof: ['#7c2a22', '#a83e2e', '#cc6146'],
  wall: ['#c4b8a4', '#e8dfcc', '#fdf8ec'],
  paint: [['#c4b8a4', '#eee6d4', '#fffaf0'], ['#b89a68', '#e0c488', '#f4dfae'], ['#8a5a34', '#b57e4a', '#d6a46c']],
};

/** the Black Forest: near-black firs, mist in the valleys, timbered houses under huge roofs, a dark lake */
const SCHWARZWALD: SceneryPalette = {
  ...TATRA,
  sky: ['#2a78c4', '#5aa2dc', '#a2cfee', '#eef4ee'],
  cloud: ['#b4c8da', '#e6eef4', '#ffffff'],
  forest: ['#0b2b34', '#113c3f', '#1a5049', '#2b6853', '#4a8360'],
  spruce: ['#081f29', '#0f3539', '#1c5146', '#3a7552'],
  meadow: ['#336a42', '#4c8648', '#70a350', '#97bc62', '#c0d27e'],
  ground: ['#2a5a34', '#3c713a', '#588b42', '#7da54e', '#c6cb68'],
  roof: ['#3a2a28', '#57403a', '#7d5f52'],
  wall: ['#bdb3a0', '#e6ddc9', '#fbf5e6'],
  wood: ['#3a2016', '#5e3420', '#8a5330', '#b37b48', '#d9ab78'],
  water: ['#123c5c', '#23618a', '#5b97b8', '#cfe4ea'],
  paint: [['#bdb3a0', '#eee6d2', '#fffaee'], ['#b99c72', '#dcc496', '#f0dfb8'], ['#a08a80', '#cbb6a8', '#e6d6ca']],
};

/** lakes among wooded hills: the water is as blue as the sky, birches still golden, red and yellow houses */
const JEZIORA: SceneryPalette = {
  ...TATRA,
  sky: ['#0f74d4', '#3a9aec', '#86cbf7', '#dcf2fd'],
  forest: ['#0c3b40', '#14524a', '#226a50', '#3d8456', '#69a25c'],
  meadow: ['#4d8240', '#6e9e47', '#97b956', '#bccd6c', '#dfdf92'],
  water: ['#0c5aa6', '#1c83d2', '#54b0ee', '#d2effd'],
  leaf: { winter: TWIGS, summer: ['#2d6a34', '#4c8f3c', '#7cb24a', '#b4d267'] },
  bark: ['#8f98a4', '#f2f4f6'],
  roof: ['#3a4152', '#565f74', '#7d879c'],
  rock: ['#46505f', '#66717f', '#929ba6', '#c0c6cc'],
};

/** the fjord: steep dark walls over deep teal water, white falls, bright painted houses */
const FIORD: SceneryPalette = {
  ...TATRA,
  sky: ['#0c62b4', '#3390d8', '#80c2ea', '#d6ecf4'],
  massif: ['#1f3450', '#33506f', '#54718e', '#8199ae', '#aebfcc'],
  forest: ['#0b3540', '#124a4a', '#1e6152', '#3a7e58', '#6a9e5e'],
  meadow: ['#3a7446', '#57904b', '#80ab56', '#a8c46a', '#cdd88c'],
  water: ['#083f66', '#126493', '#3f94bd', '#c2e6ef'],
  rock: ['#2c3a4c', '#46566a', '#73839a', '#adb9c7'],
  leaf: JEZIORA.leaf,
  bark: JEZIORA.bark,
  roof: ['#38414e', '#55606f', '#7c8896'],
};

/** Oslo: brick and glass over the fjord */
const MIASTO: SceneryPalette = {
  ...FIORD,
  sky: ['#1a6cc4', '#4498e2', '#92c9f0', '#f2efe4'],
  paint: [['#8c4a38', '#b56850', '#d28d72'], ['#a98f6c', '#d6bd94', '#eedcba'], ['#8fa0b4', '#c2cedb', '#e8eef4'], ['#5f7896', '#8ba4c0', '#b8cbde']],
};

/** Lapland: the low sun of the north, white fells, trees under frost */
const LAPONIA: SceneryPalette = {
  ...TATRA,
  sky: ['#2c6fc2', '#6ea8e0', '#b8d6ee', '#fde4cf'],
  cloud: ['#b9c6e2', '#eaeef8', '#fff8f2'],
  snow: ['#7d9fd4', '#aac4e8', '#cfdff3', '#ebf2fb', '#ffffff'],
  massif: ['#3c5078', '#566d96', '#7c92b6', '#a6b6d0', '#ccd6e6'],
  forest: ['#1b4358', '#2a5a6c', '#43778a', '#6f9fb0', '#a3c4d0'],
  spruce: ['#0e2f42', '#1b4a58', '#356e74', '#6a9c98'],
  meadow: ['#7a6a3a', '#96863f', '#b5a04c', '#cfbd6c', '#e6d89a'],
  ground: ['#5c5a34', '#77713a', '#968a44', '#b5a558', '#d98a4a'],
  piste: ['#8aa8da', '#b8cdec', '#e6eefa', '#ffffff'],
  leaf: { winter: TWIGS, summer: ['#8a5a1e', '#b98a2c', '#d9b044', '#f0d070'] },
  bark: ['#7f8896', '#e9edf2'],
  paint: [['#8a1f22', '#c23330', '#dd5a4a'], ['#5a4634', '#80664a', '#a88a66'], ['#b98a2c', '#e2b548', '#f3d27c']],
  roof: ['#38414e', '#55606f', '#7c8896'],
};

/** Japan: one great cone, blossom in the green season, dark timber and vermilion */
const JAPONIA: SceneryPalette = {
  ...TATRA,
  sky: ['#0c6cda', '#3398ee', '#84ccf8', '#e2f3fc'],
  massif: ['#1c3f7a', '#2c5c9e', '#4c80bc', '#7ba4d2', '#adc8e4'],
  forest: ['#0e3f40', '#17564a', '#286f52', '#46895a', '#74a666'],
  leaf: { winter: TWIGS, summer: ['#b8446a', '#dd7296', '#f2a0bb', '#ffd0dd'] },
  bark: ['#3a2224', '#6a4240'],
  wood: ['#3a2018', '#603524', '#8c5434', '#b97f50', '#e0b484'],
  roof: ['#26364c', '#3d5270', '#607896'],
  wall: ['#cbbfa6', '#eadfc6', '#fff6e2'],
  paint: [['#9c2418', '#d23c24', '#ee6a44'], ['#cbbfa6', '#eee4cc', '#fff8e8'], ['#4a3226', '#6f4c38', '#97704f']],
  steel: ['#2a2236', '#47384c', '#6c5a6e', '#9a8a9c', '#d6ccd8'],
};

/** the Rockies: broad blue-grey faces, dark firs, lodges of logs and stone */
const SKALISTE: SceneryPalette = {
  ...TATRA,
  sky: ['#0b5cc0', '#2c8ae6', '#76bff5', '#d8eefb'],
  massif: ['#2e3f5e', '#4a5f80', '#7486a2', '#a3b0c2', '#cdd4de'],
  forest: ['#0a333a', '#114842', '#1c5e48', '#357852', '#5f955a'],
  water: ['#0c5a86', '#1c86ac', '#58b8cc', '#d2f2f2'],
  wood: ['#42230f', '#6e3d1a', '#9a5f2a', '#c18744', '#e4b67a'],
  roof: ['#2c3a3c', '#435654', '#667c76'],
};

/** the Adirondacks: old round hills in rust and gold, a dark lake, lodges */
const ADIRONDACK: SceneryPalette = {
  ...TATRA,
  sky: ['#1f6cc4', '#4c99e2', '#98cbf0', '#f6ead2'],
  forest: ['#1a3a3c', '#26504a', '#3d6852', '#628258', '#8f9c60'],
  meadow: ['#6a6a34', '#8a843c', '#aaa04c', '#c8bc66', '#e2d68e'],
  ground: ['#4c5a30', '#667038', '#868a42', '#a8a452', '#dc9a48'],
  water: ['#143f6c', '#25679e', '#5f9cca', '#d6e8f2'],
  leaf: { winter: ['#564349', '#816a68', '#a9958f', '#d8ccc6'], summer: ['#7c3420', '#b5562a', '#dc8636', '#f4bc58'] },
  wood: SKALISTE.wood,
  roof: ['#2f4a3c', '#456655', '#6a8a76'],
};

/** the Julian Alps: pale limestone, emerald lake, a church on an island */
const JULIJSKIE: SceneryPalette = {
  ...ALPY,
  sky: ['#0e62be', '#3492e2', '#80c6f2', '#e0f2f8'],
  massif: ['#48597a', '#6a7c9c', '#97a6bd', '#c0cad8', '#e2e7ee'],
  water: ['#0b5a62', '#17858a', '#52b5b0', '#d0f2ea'],
  roof: ['#7a2f24', '#a24632', '#c86a4c'],
  leaf: BESKIDY.leaf,
};

/** a city under the Alps: a row of coloured fronts along the river, towers with green onions */
const TYROL: SceneryPalette = {
  ...ALPY,
  sky: ['#1460b8', '#3a8edc', '#86c4f0', '#f0eee0'],
  paint: [['#c08a3a', '#ecb95a', '#f8d68c'], ['#b0584a', '#dc8270', '#f0a894'], ['#6c96a4', '#9cc4cc', '#c4e0e2'], ['#b8aa90', '#ece2cc', '#fff8e8'], ['#7c9c64', '#aac88a', '#cce0ae']],
  roof: ['#4a3430', '#6e4e46', '#94706a'],
};

/** the valley of Planica: high pale walls on both sides, black-green spruces up to the rock */
const DOLINA: SceneryPalette = {
  ...ALPY,
  sky: ['#0b59b8', '#2c88de', '#78c0f2', '#dceefa'],
  massif: ['#3d4d6c', '#5d6f8e', '#8d9db5', '#bac5d4', '#dfe5ec'],
  forest: ['#0a3034', '#104440', '#1a5a48', '#30754f', '#578f58'],
  spruce: ['#09262e', '#10403c', '#1f614c', '#41875a'],
  roof: ['#4a3630', '#6e5046', '#946e5e'],
};

/** the Giant Mountains: bald, wind-swept ridges over old spruce woods, dark timber cottages with white joints */
const KARKONOSZE: SceneryPalette = {
  ...TATRA,
  sky: ['#1b67bc', '#4694da', '#92c8ec', '#e8f0ee'],
  massif: ['#33476a', '#4d648a', '#7389a8', '#9fb1c6', '#c8d3de'],
  forest: ['#12383e', '#1a4d49', '#296353', '#437d5c', '#6e9a66'],
  meadow: ['#5a7240', '#778c48', '#97a856', '#b8c26c', '#d8d892'],
  ground: ['#38603a', '#4b7440', '#698e48', '#8fa854', '#cdbf66'],
  wood: ['#2e1a12', '#4f2e1e', '#7a4c30', '#a5744c', '#d2a67c'],
  paint: [['#3e2418', '#6a4028', '#94623e'], ['#8a1f22', '#b23a30', '#d0604c'], ['#7c6a44', '#a8945c', '#cebc84'], ['#bdb4a4', '#e8e0d0', '#fdf8ee']],
  roof: ['#38424e', '#546170', '#7a8896'],
  leaf: BESKIDY.leaf,
};

/** the Dolomites: towers of pale rock with a touch of rose in the sun, green alms at their feet */
const DOLOMITY: SceneryPalette = {
  ...ALPY,
  sky: ['#0d5dc0', '#3390e4', '#80c4f4', '#f0ecea'],
  massif: ['#57506e', '#8a7a8e', '#b89f9e', '#dcc3b0', '#f4e3cd'],
  forest: ['#103a38', '#17503f', '#276a49', '#438451', '#70a35a'],
  roof: ['#5a2c22', '#86432f', '#b0644a'],
  paint: [['#bdb4a4', '#eee6d6', '#fffaf0'], ['#b98a4c', '#e2ba78', '#f4d9a4'], ['#a85c44', '#cf8064', '#e8a68a']],
};

/** Calgary: the foothills in dry gold, the Rockies as a blue line on the horizon, a city of glass with its tower */
const PRERIA: SceneryPalette = {
  ...SKALISTE,
  sky: ['#0e62c6', '#3592ea', '#88c9f7', '#f4eedd'],
  massif: ['#36507c', '#4f6b98', '#7690b6', '#a4b6d0', '#ced9e6'],
  forest: ['#1a3e40', '#27544c', '#3c6c54', '#5c875c', '#879f66'],
  meadow: ['#8a7a3e', '#a8964a', '#c4b05c', '#dac878', '#eee0a4'],
  ground: ['#5e6434', '#7a7c3c', '#9a9648', '#bcb05a', '#dcae58'],
  paint: [['#4c6688', '#7c9abc', '#b4cce2'], ['#8a7a66', '#b8a890', '#dccfba'], ['#5c6674', '#8c98a8', '#c0cad6'], ['#8c4a38', '#b56850', '#d28d72']],
  leaf: { winter: TWIGS, summer: ['#5a6a24', '#8a9430', '#bcb440', '#e8d868'] },
};

export const PALETTES = {
  tatra: TATRA, alpy: ALPY, tyrol: TYROL, julijskie: JULIJSKIE, beskidy: BESKIDY, schwarzwald: SCHWARZWALD, jeziora: JEZIORA, fiord: FIORD,
  miasto: MIASTO, laponia: LAPONIA, japonia: JAPONIA, skaliste: SKALISTE, adirondack: ADIRONDACK,
  dolina: DOLINA, karkonosze: KARKONOSZE, dolomity: DOLOMITY, preria: PRERIA,
} as const satisfies Record<string, SceneryPalette>;

/** the sky of the times of day: top, middle, low, horizon; the day sky belongs to the style */
const SKIES = {
  morning: ['#3f82cc', '#86b8e6', '#f3cdb8', '#ffe8c8'],
  dusk: ['#26357e', '#74529c', '#e0777a', '#ffc27e'],
  night: ['#040a22', '#0a1740', '#183068', '#2f5190'],
  overcast: ['#8193a8', '#a3b1c1', '#c3cdd8', '#dbe1e8'],
  fog: ['#b9c5d0', '#c9d3dc', '#d8dfe6', '#e4e9ee'],
} as const;

export const skyOf = (pal: SceneryPalette, time: WeatherId): readonly [string, string, string, string] => (time === 'day' ? pal.sky : SKIES[time]);

export type SceneryId = keyof typeof PALETTES;
export const isScenery = (v: unknown): v is SceneryId => typeof v === 'string' && Object.hasOwn(PALETTES, v);

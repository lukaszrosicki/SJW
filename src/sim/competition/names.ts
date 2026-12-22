// Fictional CPU jumpers (docs/17 §2): country + name syllables typical of the language. Generated from the seed only;
// no lists of real athletes.
import { Rng } from '../core';
import { athletesFromPack, type AthletePack } from './athletePack';
import type { Level } from './difficulty';

interface Language {
  code: string;
  /** share of the field (relative) */
  weight: number;
  first: string[];
  start: string[];
  end: string[];
}

const w = (s: string): string[] => s.split(' ');

export const LANGUAGES: Language[] = [
  { code: 'NOR', weight: 8, first: w('Anders Eirik Sindre Halvard Torje Even Joakim Vegard Håkon Sverre'), start: w('Brek Sol Haug Lien Vik Strand Nord Berg Aas Fjell'), end: w('stad rud voll haugen sen li bakk nes dal vik') },
  { code: 'AUT', weight: 8, first: w('Lukas Florian Manuel Stefan Daniel Michael Tobias Niklas Elias Julian'), start: w('Hinter Ober Stein Moos Leit Wald Gruber Egg Pichl Aschau'), end: w('berger egger bacher hofer maier reiter ner auer lechner wimmer') },
  { code: 'GER', weight: 8, first: w('Felix Moritz Jonas Paul Leon Tim Simon Constantin Luca Philipp'), start: w('Rau Eisen Linden Falken Brom Haber Kess Wolf Stahl Birk'), end: w('mann bach feld hardt inger berg meier schmid dorf ler') },
  { code: 'POL', weight: 7, first: w('Kacper Szymon Bartek Wojtek Mateusz Janek Franek Olek Filip Tymek'), start: w('Brzez Kowal Sob Wrzos Lisow Gron Zawad Jabło Mrocz Kaczor'), end: w('iński czyk ek iak owski ak uła ik ewicz ski') },
  { code: 'SLO', weight: 7, first: w('Žiga Anže Domen Rok Nejc Tilen Jaka Gašper Luka Matic'), start: w('Hrib Kos Zaj Brez Pot Jer Kralj Rav Dol Mlin'), end: w('ovec nik ar šek ič lin jak ar nikar ec') },
  { code: 'JPN', weight: 7, first: w('Haruto Ren Sota Yuki Kaito Daiki Riku Takumi Shota Kenta'), start: w('Mori Yama Kawa Taka Naka Ishi Fuji Oka Sasa Hoshi'), end: w('moto da hara saki bayashi yama no zawa kura mura') },
  { code: 'FIN', weight: 5, first: w('Eetu Aleksi Niko Joona Antti Lauri Ville Paavo Onni Valtteri'), start: w('Koski Lehto Mäki Ranta Salo Harju Niemi Korpi Aho Lampi'), end: w('nen la sto inen vaara mäki lahti salo järvi pää') },
  { code: 'SUI', weight: 4, first: w('Nico Jan Remo Sandro Andri Yannick Reto Silvan Loris Fabio'), start: w('Am Zur Bühl Rüt Inder Gass Im Flüe Matt Schild'), end: w('mann egger ener li stein bühler iger acher matter on') },
  { code: 'CZE', weight: 3, first: w('Tomáš Ondřej Vojtěch Matěj Adam Šimon Radek Filip Dominik Jakub'), start: w('Hor Vrab Koub Slad Tich Bene Mal Pokor Šimek Doubr'), end: w('ák ec ek ík ný ál ovský ánek ička ař') },
  { code: 'USA', weight: 2, first: w('Tyler Cody Mason Hunter Logan Chase Ryan Blake Carter Dylan'), start: w('Ash Brook Cald Dun Fair Hart Lock Pres Whit Wood'), end: w('well field ford ton man ridge wood son ley by') },
  { code: 'ITA', weight: 2, first: w('Matteo Davide Andrea Marco Luca Simone Alex Giacomo Pietro Francesco'), start: w('Bell Mart Ross Dal Zan Colle Pian Ferr Mont Val'), end: w('ini etti aro otto egri ani one asso in uzzi') },
  { code: 'FRA', weight: 2, first: w('Hugo Mathis Valentin Enzo Jules Rémi Théo Maxime Arthur Louis'), start: w('Beau Mont Char Del Four Gir Lam Mar Per Val'), end: w('champ ard ier eau in ot et elle oux ain') },
  { code: 'EST', weight: 2, first: w('Karl Rasmus Markus Kristjan Siim Märt Hendrik Oskar Tanel Priit'), start: w('Kuus Tamm Sepp Kask Mets Lepik Saar Õun Raud Pihl'), end: w('maa saar ik oja mägi son pere ste salu kivi') },
  { code: 'UKR', weight: 2, first: w('Andrij Taras Jurij Bohdan Ostap Marko Nazar Roman Danyło Oleh'), start: w('Kowal Hryc Melny Bond Szew Tkacz Moroz Lysen Krawc Hnat'), end: w('enko czuk iw ko yszyn ak uk yj ec ski') },
  { code: 'KAZ', weight: 2, first: w('Sabit Nurlan Aibek Danijar Jerlan Sanżar Ałmas Rusłan Timur Arman'), start: w('Akh Bek Dos Ser Nur Tleu Kair Zhak Omar Mukh'), end: w('metov bolat anov ikbaev gali enov zhan ulov kozha tar') },
];

/** the countries as the tables of teams name them */
export const COUNTRY_NAME: Readonly<Record<string, string>> = {
  NOR: 'Norwegia', AUT: 'Austria', GER: 'Niemcy', POL: 'Polska', SLO: 'Słowenia', JPN: 'Japonia', FIN: 'Finlandia', SUI: 'Szwajcaria',
  CZE: 'Czechy', USA: 'USA', ITA: 'Włochy', FRA: 'Francja', EST: 'Estonia', UKR: 'Ukraina', KAZ: 'Kazachstan', SWE: 'Szwecja', SVK: 'Słowacja',
  CAN: 'Kanada', BUL: 'Bułgaria', ROU: 'Rumunia', TUR: 'Turcja', CHN: 'Chiny', KOR: 'Korea Płd.', LAT: 'Łotwa', HUN: 'Węgry', GBR: 'Wielka Brytania',
};
export const countryName = (code: string): string => COUNTRY_NAME[code] ?? code;

/** `count` fictional jumpers of one country (a country without its own names borrows those of a neighbour on the list) */
export function namesOf(country: string, count: number, seed: number): Athlete[] {
  let salt = 0;
  for (const c of country) salt = Math.imul(salt ^ c.charCodeAt(0), 0x01000193) >>> 0;
  const rng = new Rng((seed ^ salt ^ 0x7ea35) >>> 0);
  const lang = LANGUAGES.find((l) => l.code === country) ?? (LANGUAGES[salt % LANGUAGES.length] as Language);
  const out: Athlete[] = [];
  while (out.length < count) {
    const name = `${lang.first[rng.rand(lang.first.length)]} ${lang.start[rng.rand(lang.start.length)]}${lang.end[rng.rand(lang.end.length)]}`;
    if (!out.some((a) => a.name === name)) out.push({ name, country });
  }
  return out;
}

/** at most this many jumpers of one country */
export const NATION_LIMIT = 9;

export interface Athlete {
  name: string;
  country: string;
  /** a human's outfit (step 4b profiles; render only, `suit:…,skis:…`); CPU athletes have none */
  look?: string;
}

let activePack: AthletePack | null = null;
/** the player's own pack replaces the fictional generator for CPU jumpers (set once at start-up / on import) */
export const setActiveAthletePack = (p: AthletePack | null): void => {
  activePack = p;
};
export const getActiveAthletePack = (): AthletePack | null => activePack;

/** an ordered pack is the World Cup: its best are missing in the Continental Cup, and the lower leagues have fictional names */
const PACK_SKIP: Record<Level, number | null> = { wc: 0, coc: 45, fis: null, jun: null };

export function generateAthletes(count: number, seed: number, level: Level = 'wc'): Athlete[] {
  const skip = activePack?.ordered ? PACK_SKIP[level] : 0;
  return activePack && skip !== null ? athletesFromPack(activePack, count, seed, (n) => generateFictional(n, seed), skip) : generateFictional(count, seed);
}

/** names of the generator, never of the player's pack */
export function generateFictional(count: number, seed: number): Athlete[] {
  const rng = new Rng((seed ^ 0x7a11e5) >>> 0);
  const used = new Map<string, number>();
  const names = new Set<string>();
  const out: Athlete[] = [];
  const pick = <T>(list: readonly T[]): T => list[rng.rand(list.length)] as T;
  while (out.length < count) {
    const open = LANGUAGES.filter((l) => (used.get(l.code) ?? 0) < NATION_LIMIT);
    if (open.length === 0) throw new Error('generateAthletes: field too large');
    let at = rng.rand(open.reduce((s, l) => s + l.weight, 0));
    const lang = open.find((l) => (at -= l.weight) < 0) as Language;
    const name = `${pick(lang.first)} ${pick(lang.start)}${pick(lang.end)}`;
    if (names.has(name)) continue;
    names.add(name);
    used.set(lang.code, (used.get(lang.code) ?? 0) + 1);
    out.push({ name, country: lang.code });
  }
  return out;
}

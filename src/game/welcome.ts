// What the commentator says when a hill opens, in the manner of Skoki Narciarskie 2002: one plain, courteous sentence of a
// television broadcast about the place, the day or the competition, no jokes. Picked by the seed. Pure.
import type { Conditions } from './conditions';

/** where the hill is, in the locative */
const PLACE: Readonly<Record<string, string>> = {
  lillehammer: 'w Lillehammer', ruka: 'w Ruce', wisla: 'w Wiśle', titisee: 'w Titisee-Neustadt', engelberg: 'w Engelbergu', oberstdorf: 'w Oberstdorfie',
  garmisch: 'w Garmisch-Partenkirchen', innsbruck: 'w Innsbrucku', bischofshofen: 'w Bischofshofen', zakopane: 'w Zakopanem', sapporo: 'w Sapporo',
  willingen: 'w Willingen', 'lake-placid': 'w Lake Placid', lahti: 'w Lahti', 'lahti-nh': 'w Lahti', vikersund: 'w Vikersund', oslo: 'w Oslo',
  planica: 'w Planicy', kulm: 'w Bad Mitterndorf', 'oberstdorf-loty': 'w Oberstdorfie', 'harrachov-loty': 'w Harrachovie', chocholow: 'w Chochołowie',
  goleszow: 'w Goleszowie', harrachov: 'w Harrachovie', szczyrk: 'w Szczyrku', hinterzarten: 'w Hinterzarten', murzasichle: 'w Murzasichlu',
  seefeld: 'w Seefeld', kuopio: 'w Kuopio', kranj: 'w Kranju', calgary: 'w Calgary', falun: 'w Falun', villach: 'w Villach', rovaniemi: 'w Rovaniemi',
  predazzo: 'w Predazzo', frenstat: 'we Frenštácie', zao: 'w Zaō', whistler: 'w Whistler',
};
const bare = (id: string): string => id.replace(/^pack-/, '');
export const placeOf = (hill: { id: string; name: string }): string => PLACE[bare(hill.id)] ?? `na skoczni ${hill.name}`;

/** what is known about a place; the lines about the Olympic Games name the hosts of the jumping only */
const ABOUT: Readonly<Record<string, readonly string[]>> = {
  zakopane: ['Witamy z Zakopanego, stolicy Tatr.', 'Zakopane wita Państwa pod Wielką Krokwią.'],
  lillehammer: ['Witamy z miejsca byłych igrzysk olimpijskich, z Lillehammer w Norwegii.', 'Norweskie Lillehammer wita Państwa.'],
  ruka: ['Witamy z dalekiej północy, z Ruki w Finlandii.', 'Fińska Ruka wita Państwa.'],
  wisla: ['Witamy z Wisły, z serca Beskidów.', 'Beskidzka Wisła wita Państwa.'],
  titisee: ['Witamy ze Schwarzwaldu, z Titisee-Neustadt.', 'Niemieckie Titisee-Neustadt wita Państwa.'],
  engelberg: ['Szwajcarski Engelberg wita Państwa.', 'Witamy z alpejskiej doliny, z Engelbergu w Szwajcarii.'],
  oberstdorf: ['Witamy z Oberstdorfu, z niemieckich Alp.', 'Bawarski Oberstdorf wita Państwa.'],
  garmisch: ['Witamy z miejsca byłych igrzysk olimpijskich, z Garmisch-Partenkirchen.', 'Garmisch-Partenkirchen wita Państwa u stóp Alp.'],
  innsbruck: ['Witamy z Innsbrucku, stolicy Tyrolu.', 'Witamy z miejsca byłych igrzysk olimpijskich, z Innsbrucku w Austrii.'],
  bischofshofen: ['Austriackie Bischofshofen wita Państwa.', 'Witamy z Bischofshofen w Austrii.'],
  sapporo: ['Witamy z miejsca byłych igrzysk olimpijskich, z Sapporo w Japonii.', 'Japońskie Sapporo wita Państwa.'],
  willingen: ['Willingen już czeka na najlepszych skoczków świata.', 'Niemieckie Willingen wita Państwa.'],
  'lake-placid': ['Witamy zza oceanu, z Lake Placid w Stanach Zjednoczonych.', 'Witamy z miejsca byłych igrzysk olimpijskich, z Lake Placid.'],
  lahti: ['Fińskie Lahti wita Państwa.', 'Witamy z Lahti, z krainy jezior.'],
  vikersund: ['Norweskie Vikersund wita Państwa.', 'Witamy z Vikersund, z jednej z największych skoczni świata.'],
  oslo: ['Witamy ze stolicy Norwegii, z Oslo.', 'Oslo wita Państwa na słynnym Holmenkollen.'],
  planica: ['Słoweńska Planica wita Państwa.', 'Witamy z Planicy, z doliny wielkich skoczni.'],
  kulm: ['Witamy z Bad Mitterndorf, spod austriackiego Kulmu.', 'Austriackie Bad Mitterndorf wita Państwa.'],
  chocholow: ['Podhalański Chochołów wita Państwa.', 'Witamy z Chochołowa na Podhalu.'],
  goleszow: ['Witamy z Goleszowa, z Beskidu Śląskiego.', 'Goleszów wita Państwa.'],
  harrachov: ['Czeski Harrachov wita Państwa.', 'Witamy z Karkonoszy, z Harrachova w Czechach.'],
  szczyrk: ['Beskidzki Szczyrk wita Państwa.', 'Witamy ze Szczyrku, spod Skrzycznego.'],
  hinterzarten: ['Witamy ze Schwarzwaldu, z Hinterzarten.', 'Niemieckie Hinterzarten wita Państwa.'],
  murzasichle: ['Witamy z Murzasichla, z widokiem na Tatry.', 'Podhalańskie Murzasichle wita Państwa.'],
  seefeld: ['Tyrolskie Seefeld wita Państwa.', 'Witamy z Seefeld w Austrii.'],
  kuopio: ['Fińskie Kuopio wita Państwa.', 'Witamy z Kuopio, z krainy jezior.'],
  kranj: ['Słoweński Kranj wita Państwa.', 'Witamy z Kranja, u stóp Alp Julijskich.'],
  calgary: ['Witamy z miejsca byłych igrzysk olimpijskich, z Calgary w Kanadzie.', 'Kanadyjskie Calgary wita Państwa.'],
  falun: ['Szwedzkie Falun wita Państwa.', 'Witamy z Falun w Szwecji.'],
  villach: ['Austriackie Villach wita Państwa.', 'Witamy z Villach w Karyntii.'],
  rovaniemi: ['Witamy z Laponii, z Rovaniemi.', 'Rovaniemi wita Państwa spod koła podbiegunowego.'],
  predazzo: ['Włoskie Predazzo wita Państwa.', 'Witamy z Predazzo, z serca Dolomitów.'],
  frenstat: ['Czeski Frenštát wita Państwa.', 'Witamy z Frenštátu w Czechach.'],
  zao: ['Japońskie Zaō wita Państwa.', 'Witamy z Zaō w Japonii.'],
  whistler: ['Kanadyjskie Whistler wita Państwa.', 'Witamy z miejsca byłych igrzysk olimpijskich, z Whistler w Kanadzie.'],
};
const aboutOf = (id: string): readonly string[] => ABOUT[bare(id)] ?? ABOUT[bare(id).replace(/-(nh|loty)$/, '')] ?? [];

export interface WelcomeInput {
  hill: { id: string; name: string; kr: number; hs: number };
  conditions: Conditions;
  seed: number;
  training?: boolean;
  event?: 'tcs' | 'championship' | 'king' | 'team';
  /** a competition of a season that has already begun: there are leaders with points */
  cup?: boolean;
}

/** the kind of day, as the greeting calls it */
export function dayOf(c: Conditions): string {
  const night = c.time === 'night';
  if (c.precip >= 2) return `${c.season === 'summer' ? 'deszczowy' : 'śnieżny'} ${night || c.time === 'dusk' ? 'wieczór' : c.time === 'morning' ? 'poranek' : 'dzień'}`;
  if (c.time === 'fog') return 'mglisty dzień';
  if (c.time === 'overcast') return 'pochmurny dzień';
  if (c.time === 'morning') return c.season === 'summer' ? 'pogodny poranek' : 'mroźny poranek';
  if (c.time === 'dusk') return 'piękny wieczór';
  if (night) return c.season === 'summer' ? 'ciepły wieczór' : 'mroźny wieczór';
  return c.season === 'summer' ? 'piękny, letni dzień' : 'piękny, słoneczny dzień';
}

/** the greeting: the day, the place or the competition */
export function greetings({ hill, conditions, training, event }: WelcomeInput): string[] {
  const p = placeOf(hill);
  const day = `Witamy w ten ${dayOf(conditions)} ${p}.`;
  const about = aboutOf(hill.id).filter((l) => !training || !l.includes('najlepszych skoczków'));
  if (training) return [day, ...about];
  const own = event === 'tcs' ? [`Witamy na Turnieju Czterech Skoczni ${p}.`]
    : event === 'championship' ? [`Witamy na mistrzostwach ${p}.`]
      : event === 'team' ? [`Witamy na konkursie drużynowym ${p}.`] : [];
  return own.length ? [...own, day] : [day, `Witamy na tegorocznych zawodach ${p}.`, ...about];
}

/** the second sentence, before a competition only */
export function remarks({ hill, conditions: c, training, event, cup }: WelcomeInput): string[] {
  if (training) return [];
  const out: string[] = [];
  if (c.crowd === 'full') out.push('Dolinę wypełniła prawdziwie festiwalowa atmosfera.', 'Trybuny wypełniły się do ostatniego miejsca.');
  else if (c.crowd === 'few') out.push('Kibice powoli zajmują miejsca na trybunach.');
  if (cup) out.push('Zobaczymy, czy liderom przyjdzie oddać tak cenne punkty zawodnikom z dalszych miejsc.', 'Walka o punkty w klasyfikacji generalnej trwa.');
  if (event === 'tcs') out.push('Zawodnicy skaczą dziś w parach.');
  if (event === 'championship') out.push('Dziś poznamy medalistów.');
  if (event === 'team') out.push('W każdej drużynie skacze czterech zawodników.');
  if (hill.hs >= 185) out.push('Przed nami loty narciarskie, zapowiadają się bardzo dalekie skoki.');
  if (c.precip >= 2) out.push(c.season === 'summer' ? 'Zawodnicy muszą sobie dziś radzić z deszczem.' : 'Obfite opady śniegu mogą utrudnić zawodnikom skoki.');
  if (c.time === 'fog') out.push('Zawodnikom może dziś przeszkadzać mgła.');
  if (c.time === 'night') out.push('Skocznia jest już oświetlona, zawodnicy przygotowują się do startu.');
  return out.length ? out : ['Za chwilę zobaczymy pierwszych zawodników.'];
}

export function welcome(o: WelcomeInput): { line: string; remark: string } {
  const pick = (list: readonly string[], salt: number): string => {
    let h = Math.imul((o.seed ^ salt) >>> 0, 0x9e3779b1);
    h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
    return list[((h ^ (h >>> 13)) >>> 0) % list.length] ?? '';
  };
  return { line: pick(greetings(o), 0x2f6b), remark: pick(remarks(o), 0x71c3) };
}

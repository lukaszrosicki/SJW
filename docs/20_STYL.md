# 20 — Styl scenerii skoczni

> Status: krok 2a (format i osiem stylów) oraz krok 3 (budowa sceny bez klikania, pory dnia w grze). 2026-12-08.

Styl to jeden plik, z którego wszystkie generatory sceny biorą kolory i ustawienia: niebo, góry, pagórki i jeziora, zbocza oraz sprite'y strefy za skocznią. Skocznia wskazuje swój styl polem `vector.style` w `public/hills/pack/<id>.json`.

## 1. Pliki

- `public/styles/index.json` — lista stylów (`styles: [id…]`). Edytor pokazuje je na liście „Styl”.
- `public/styles/<id>.json` — jeden styl. Jest jeden: `tatra` (pozostałe usunięte 2026-12-16).
- Odczyt i kontrola: `generatory_pasm/poly-style.js` (`PolyStyle.normalize`, `PolyStyle.install`). To skrypt klasyczny, wspólny dla stron generatorów i edytora. Typy: `src/vector/style/types.ts`, wczytywanie: `src/vector/style/load.ts`.

## 2. Format (`version: 1`)

| Pole | Co to jest |
|---|---|
| `id`, `name` | identyfikator (małe litery, cyfry, myślniki) i nazwa po polsku |
| `palette` | ograniczona paleta, 24–32 kolory w rampach od cienia do światła: `sky`, `snow`, `rock`, `forest`, `grass`, `water` po 4 kolory; `wood`, `roof`, `wall`, `accent` po 2 |
| `grade` | korekcja barw całego stylu: `warmth` (cieplej/zimniej), `blueCut` (mniej niebieskiego), `saturation` |
| `seasons.winter`, `seasons.summer` | `snowKeep` (ile śniegu w górach zostaje, 0–1; latem też może być śnieg na szczytach), `spriteSnow` (śnieg na kamieniach, krzakach i zaspach), `roofSnow` |
| `fog` | `air` (kolor powietrza) i dla każdego planu gór (`far`, `massif`, `ridge`, `low`, `side`, `valley`, `near`) `haze` (welon) oraz `mist` (pas mgły u stóp) |
| `times` | pory dnia inne niż dzień: `morning`, `dusk`, `night`, `overcast`, `fog`. Każda to reguła światła (`light`, `shadow`, `air`, opcjonalnie `airAmount`, `saturation`, `mist`) i opcjonalnie własne niebo `sky` (4 kolory od zenitu do horyzontu). Dzień to sama paleta. |
| `generators` | ustawienia generatorów w kształcie, który każdy z nich przyjmuje: `sky`, `mountains`, `slopes`, `sprites`, `arena` (lista sprite'ów strefy za skocznią: `kind`, `shape`, `variant`, `layer`, `at` 0–1 wzdłuż wybiegu od K, `scale`) |

## 3. Budowa sceny ze stylu

### W edytorze

Pasek nad kartami edytora (`src/editor/sceneStyle.ts`):

1. Lista „Styl” ustawia `vector.style` i wygląd sprite'ów (`vector.poly`: paleta = id stylu, kierunek światła, śnieg na sprite'ach).
2. Przycisk „Zbuduj scenę ze stylu” uruchamia po kolei generatory: niebo, góry, pagórki i jeziora, zbocza. Każdy zapisuje swoje pliki SVG w `public/assets/svg/hills/<id>-…svg` i swoje warstwy w przepisie skoczni.
3. Na koniec układa strefę za skocznią (`generators.arena` albo domyślna: lampy, trybuna, telebim).
4. Skocznia zapisuje się na dysk tylko na serwerze dev.

Poprawki ręczne w generatorze zostają w przeglądarce jako projekt danego stylu.

### Bez klikania

Skocznie gry rysowane są dziś z kodu (docs/25) i nie mają plików scen; to poniżej dotyczy tylko skoczni ze stylem warstwowym (spec bez `build`).

`npm run hills` (`tools/build-hills.mjs`, docs/21) otwiera edytor w Chrome albo Edge bez okna (`--headless`). Strona dostaje adres `hill-editor.html?hill=<id>&buildStyle=1` i sama wywołuje „Zbuduj scenę ze stylu”. Wynik odbiera skrypt przez protokół DevTools (`tools/lib/scene-build.mjs`, wbudowany w Node `WebSocket`, bez nowych zależności). Przeglądarkę wskazuje się w razie potrzeby zmienną `SJ_BROWSER`.

- **Scena zawsze powstaje od czystego przepisu** (`newHillVector`: bez starych warstw, z `style` i `poly`). Generatory dopisują swoje warstwy do przepisu, który zastaną, więc budowa na starym przepisie zmieniałaby kolejność warstw.
- **Ten sam styl i ziarno dają te same pliki** (sprawdzone dwukrotną budową Oslo i Planiki).
- Jedna skocznia buduje się w 2–3 s.

## 4. Pory dnia w grze

- Gra rysuje scenę w kolorach dnia i przelicza je na inne pory regułą światła (`src/vector/light/styles.ts`, `makeLighting`).
- Od kroku 3 skocznia ze stylem bierze reguły pór dnia z `times` swojego stylu: `src/vector/style/rules.ts`, czyli `loadStyleRules`, `styleRules` i `withStyleRules`. Wcześniej brała reguły wspólne z `public/palettes/light.json` albo wbudowane `DEFAULT_RULES`.
- **Kolejność, od najsilniejszego:**
  1. kolor ustawiony ręcznie w karcie „Kolory”;
  2. reguła stylu;
  3. reguła wspólna;
  4. reguła wbudowana.
- Pola, których styl nie podaje, zostają z reguły wspólnej.
- Renderer gry wczytuje reguły stylu przed oświetleniem sceny. Edytor ma je od chwili, gdy wczyta styl skoczni.
- Niebo zmierzchu i nocy rysuje generator nieba już w kolorach `times.<pora>.sky`, jako osobne pliki `-dusk`, `-night` i `-overcast`.
- Skocznia bez stylu wygląda jak dawniej: test `src/vector/style/rules.test.ts`, hashe scen bez zmian.

## 5. Nowy styl

1. Skopiuj najbliższy plik z `public/styles/`, zmień `id` i `name`, dopisz id do `index.json`.
2. Sprawdź go w edytorze skoczni. Błędy formatu pokazuje `PolyStyle.normalize`, a test `src/vector/style/style.test.ts` sprawdza wszystkie style z listy.
3. Ustaw styl skoczni w `content/hills/*.json` (pole `style`) i zbuduj ją poleceniem `npm run hills -- --only <id>`.

## 6. Format v2: kolejność warstw (docs/24, etap 1)

`version: 2` dodaje pole `layers`: nazwy warstw od tyłu. Pliki `version: 1` działają bez zmian.

- Warstwy generatorów: `poly-sky`, `cloud-1..3`, `mountain-far|massif|ridge|low|lake|side|valley|near`, `slope-1..5`, `slope-front`, `arena-town|back|lights|stands|crowd`.
- Wbudowane: `sky`, `clouds`, `mtn-far`, `fog-far`, `ridges`, `fog-mid`, `valley`, `fog-valley`, `forest`, `ground`, `stadium`, `glow-back`, `hill`, `bands`, `front`, `glow-front`; do tego `jumper`.
- Po nazwie `jumper` mogą stać tylko warstwy, które mają go zasłaniać (nie `hill` ani tło).
- „Zbuduj scenę ze stylu” i `npm run hills` ustawiają kolejność na końcu budowy (`src/vector/style/layers.ts`). Warstwy, której skocznia nie ma, to nie dotyczy; warstwa spoza listy zostaje przy swoim sąsiedzie.
- Na razie jeden egzemplarz każdej nazwy; dowolna liczba warstw jednego typu to etap 4.
- `tatra` jest w v2 z dotychczasową kolejnością.

## 7. Pliki palet (docs/24, etap 2)

Styl może zamiast palety wpisanej w sobie wskazać plik: `"palette": "tatra"` → `public/palettes/tatra.json` (`version`, `id`, `name`, `ramps`).

| Rampy | Tonów | Co biorą dzisiejsze generatory |
|---|---|---|
| `sky`, `snow`, `rock`, `forest`, `grass`, `water` | 7 | 1., 3., 5., 7. |
| `wood`, `roof`, `wall` | 5 | 2. i 4. |
| `accent` | 4 | 1. i 2. |
| `rock2`, `forest2` (7), `concrete`, `steel`, `matting` (6) | | jeszcze nic |

- `style.palette` to tony dla generatorów, `style.full` i `look.full` to cała paleta.
- Reguła kolorów: każdy kolor dziennych plików sceny to kolor palety albo mieszanka dwóch. Jeden wyjątek: pień choinki (`#3a2418` w `poly-core.js`). Test tej reguły usunięto razem z plikami scen.

## 8. Warianty (docs/24, etapy 3–7)

Styl v2 może mieć `variants.<rodzaj>` (`sky`, `mountains`, `hills`, `slopes`, `arena`, `look`): lista `{id, name, data, thumb, hill, hash}`.
`data` to projekt generatora, układ sprite'ów za skocznią albo wygląd skoczni. Skocznia bierze `vector.styleVariants.<rodzaj>`,
a brakujące rodzaje losuje ze swojego ziarna (`src/vector/style/variants.ts`, każdy rodzaj osobno). Wybór: pasek stylu w
edytorze skoczni; `npm run hills` go zachowuje. Styl bez wariantów buduje się jak dotąd.

Inne pola: `sprites` (`"fir:0"`, `"file:nazwa.svg"`; ogranicza kształty choinek i kamieni), `copies` (druga warstwa z tego samego
pliku), `off` (warstwy wyłączone), `generators.arena.sprites` (układ startowy za skocznią).

## 9. Pasma mgły

`mists[]` (do 6): `{n, y, height, opacity, tone, parallax, drift, seed, times}`. Każde pasmo to warstwa `mist-<n>` z plikiem
`<skocznia>-mist-<n>.svg`; `times.<pora>` mnoży gęstość (0 = brak warstwy o tej porze). `src/vector/style/mist.ts`.

## 10. Faktury skoczni

`variants.look[].data = {colours: {<część>: "rampa.indeks"}, textures: {<część>: "concrete"|"planks"|"sheet"|"truss"|"stone"}}`,
części jak w `vector.substructure`. Kafle leżą poziomo. `src/vector/style/textures.ts`.

## 11. Edytor stylów

`http://localhost:5173/style-editor.html` (tylko serwer dev). Karty: Warstwy, Generatory, Warianty, Sprite'y, Mgły, Skocznia.
Podgląd buduje scenę w pamięci na Szczyrku, Zakopanem lub Planicy; na dysk pisze tylko „Zapisz styl” (i dodane rysunki
sprite'ów w `public/assets/sprites/`).

## 12. Dalekie góry (runda 2)

- **Piętra** (`plans.<plan>.belts`: `[{type, to}]`, `to` = % wysokości od podstawy): `foothills`, `broadleaf`, `conifer`,
  `dwarf`, `meadow`, `scree`. Skała (turnie) to to, co zostaje nad najwyższym piętrem. `firn` = wieczny śnieg (% od szczytu,
  także latem). Piętro to tylko kolor całych faset: pas siatki między graniami jest pocięty na warstwy liczone od szczytu,
  bez nakładania. Brzeg zwisa z wyższej warstwy: `beltEdge` = `sharp` (ostry) / `round` (wypukły); `treeSnow` ośnieża piętra lasu.
- **Szczyty i skała:** `flat` (plateau, krater), `wall` (ściany), `concave` (stożek wulkanu), `detail` (żleby, żebra),
  `rock`: `rock2` / `dolomite` (z warstwami) / `volcanic`. `smooth` 0..1 wygładza fasety (grań, światło, brzegi śniegu i pięter). `flip` odbija plan poziomo (światło zostaje).
- **Sprite'y malowane** (`stamps`): `{x, y, h, k, s, sn, sd}`, x od środka planu, y od podstawy; `rowStyle` (`contrast` / `fade`) barwi ich rzędy.
- **Jeden szeroki plan:** pasmo rysuje się w szerokości 1280, każda skocznia pokazuje jego środek.
- **Rampy palety** dodatkowe (min. 4 tony): `scree, alpine, dwarf, conifer, broadleaf, field, firn, dolomite, volcanic`.
- **Paralaksa** planów: `parallax["mountain-<plan>"]` w pliku stylu (edytor stylów, karta Warstwy).

## 13. Lato, las w rzędach i sprite'y (runda 3)

- **Pagórki latem:** pokrycie `snow` topnieje do łąki (także brzeg jeziora i śnieg na kamieniach; `firn` to śnieg wieczny i zostaje).
  Pola `coverSummer` i `underSummer` pozwalają wybrać inne pokrycie na lato.
- **Warstwa „las” (`type: 'forest'`):** rzędy drzew pod linią wskazanego pagórka (`link`), z jego paralaksą; `drop`, `rows`, `rowStep`.
- **Zbocza:** `treeRamps`, `rowStyle`, `treeSnow` jak w pagórkach; `treeBelow`, `treeDrop`, `treeStep` to rzędy w dół zbocza.
- **Sprite'y stylu:** `layer` to `back`, `stands` albo klucz warstwy (`slope-1`, `ground`…). W strefie za skocznią `at`/`lift` jak dotąd,
  na innej warstwie to ułamki jej szerokości i wysokości (środek podstawy). Przeciąga się je myszką w podglądzie edytora stylów.
- **Pliki sprite'ów:** `public/assets/sprites/`, w przepisie skoczni jako `sprite.<plik>`. Wygenerowane
  (`<rodzaj>-<kształt>-<wariant>-<paleta>.svg`, `-summer`, `-front`) zapisują się raz i nie są nadpisywane (poza „przerysuj wszystkie”),
  więc podmieniony plik o tej samej nazwie gra pokaże sama. Rysunek zachowuje proporcje i stoi na środku dolnej krawędzi swojego pola.

## 14. Skocznie z edytora stylów

Karta „Skocznie” buduje zaznaczone skocznie w otwartym (zapisanym) stylu: każdą otwiera edytor skoczni w ukrytej ramce
(`hill-editor.html?hill=<id>&style=<id>&buildStyle=1`), tą samą drogą co `npm run hills`, i zapisuje. Profil się nie zmienia.

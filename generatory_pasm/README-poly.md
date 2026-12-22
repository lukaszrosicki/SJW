# Generatory low poly: zbocza V6 i sprite'y V2

Samodzielne strony HTML, bez zależności. Otwierają się z dysku (zbocza w edytorze skoczni przez serwer dev).
`poly-core.js` i `poly-structures.js` muszą leżeć obok.

| Plik | Rola |
|---|---|
| `poly-core.js` | palety, światło, rng i rysowanie przyrody (choinki, kamienie, ...); rejestr rodzajów i stylów |
| `poly-structures.js` | budowle stylu alpejskiego: domki, trybuny, lampy, domek na górze, znicz |
| `generator-sprite-poly-v2.html` | zestawy sprite'ów, poprawki, zapis i odczyt folderu |
| `generator-zboczy-v6.html` | zbocza przed skocznią |
| `generator-pagorkow-v1.html`, `poly-hills.js`, `hills-game.js` | pagórki, jeziora i miasteczko za skocznią (warstwy `near-1`…`near-8`) |

Pliki `poly-*.js` to zwykłe skrypty, nie moduły ES, bo przeglądarka blokuje importy na `file://`.
To samo ziarno i te same parametry dają ten sam SVG.

## PolyCore

`makeSprite(kind, {shape, seed, palette, style, lights, light, height, aspect, snow, tint, tintAmount})`
zwraca `{body, width, height, anchor, minX, minY}`. `body` to ścieżki SVG z punktem
zaczepienia w (0, 0), więc w scenie wystarczy `<g transform="translate(x y)">`.

- `kind` (grupa **przyroda**): `fir` (6 kształtów), `rock` (5), `grass` (3), `outcrop` (3), `bush` (3), `drift` (3)
- `kind` (grupa **budowle**, `poly-structures.js`): płaskie kolory (kolor główny + jeden cień), bez gradientów, tekstur i śnieżnych podstaw; domki frontalnie, żywe kolory (wzór: arkusz użytkownika).
  `house` (domek, chałupa, chałupa duża, hotel, kościół, ratusz, kawiarnia, stodoła, szeregowiec; wzór: arkusz modułowy użytkownika),
  `grandstand` (trapez z barierką, z daszkiem, z daszkiem i oknami; bez kibiców i reflektorów),
  `lamp` (reflektor 4×3, 3×2, dwa reflektory, kratownica 4×3; lampy w równych odstępach),
  `hut` (kabina startowa, schronisko, wieża startowa), `flame` (znicz: misa na cokole, wysoki pylon, kocioł na schodach, pochodnia)
- `bury`: śnieżna podstawa kamieni i krzaków (domyślnie włączona w rdzeniu, w generatorze sprite'ów wyłączona)
- `snowRoof`: dachy ze śniegiem (jeden prosty biały kształt); śnieg to osobny kształt `class="snow"` nad dachem w kolorze dachu, więc latem wystarczy go przekolorować lub usunąć (kamienie i krzaki nadal mają `snow` 0–1)
- `style`: `alpine` (jedyny na razie). Styl daje materiały budowli (drewno, tynk, dachy, beton, metal, szkło, miejsca na kibiców, płomień);
  nowy styl to nowy wpis w `PolyCore.styles` z funkcją `materials(pal, o, rng, paletteId)`
- `palette`: `winter-day`, `fjord`, `dusk`, `overcast`; materiały budowli dostają jej odcień
- `lights`: okna świecą (reflektory zawsze)
- `light`: stopnie, 0 z prawej, 90 z góry, 180 z lewej
- `snow`: 0–1, czapa i przysypana podstawa (kamień, skała, krzak, dachy)
- nowy rodzaj: `PolyCore.register(kind, {label, shapes, height}, painter)`

## Generator sprite'ów V2

Sterowanie: styl, paleta, światło, światła zapalone, ziarno, liczba wariantów na kształt, śnieg, skala, rodzaje, powiększenie podglądu.
Parametry w adresie, np. `?palette=dusk&lights=1&only=house,lamp&variants=3&zoom=200`.

### Praca nad zestawem (poprawki zostają)

1. **Zapisz zestaw do folderu** (Chrome lub Edge): podfolder `sprites/` z jednym SVG na sprite, `kit.json` i arkusz.
   Dobry folder to np. `public/assets/sprites/alpejski/`; przeglądarka zapamięta ostatni.
2. Popraw wybrane pliki w edytorze SVG (Inkscape itp.). Zostaw grupę o id sprite'a z jej `translate(...)`: to punkt zaczepienia.
   Plik bez takiej grupy też się wczyta (zaczep zostaje stary).
3. **Wczytaj poprawione z folderu** (albo „Wczytaj pliki SVG…”): pliki różne od wygenerowanych stają się Twoje (pomarańczowa kropka).
   Poprawki trzyma przeglądarka (`localStorage`, klucz `sj2027.sprites.<styl>`) pod id sprite'a, więc zmiana ziarna, światła czy
   skali **ich nie zmienia**. „Przywróć wygenerowany” cofa jeden sprite. Kolejny zapis do folderu zapisuje już poprawione wersje.

Id sprite'a: `<rodzaj>-<kształt>-<wariant>-<paleta>` (numery od 1). Poprawki dotyczą jednej palety: inna paleta to inne sprite'y.

### Zestaw JSON (baza dla generatora skoczni)

```json
{
  "version": 2, "style": "alpine", "seed": 1234, "light": 135, "palette": "winter-day", "snow": 0.55, "scale": 1, "lights": false,
  "sheet": { "file": "sprites-alpine-winter-day.svg", "width": 1600, "height": 448 },
  "sprites": [
    { "id": "house-1-1-winter-day", "kind": "house", "shape": 0, "variant": 0, "edited": true,
      "width": 60, "height": 102, "anchor": { "x": 31.31, "y": 101 },
      "sheet": { "x": 16, "y": 16 }, "file": "house-1-1-winter-day.svg", "svg": "<?xml ...>" }
  ]
}
```

`meta` (tylko niektóre rodzaje, współrzędne w pliku sprite'a): `lights` = `[{x, y, r}]` środki i promienie lamp reflektora (do punktów świetlnych i wiązek),
`stretch` = `{x0, x1}` środek trybuny, który można rozciągać (aleje ze schodkami zostają po bokach).

`svg` to cały plik sprite'a (z poprawkami), więc sam `kit.json` wystarcza za bazę. `anchor` to punkt u podstawy liczony od lewego
górnego rogu pliku. `edited` mówi, czy sprite jest Twój. Integracji z generatorem skoczni jeszcze nie ma.

## Generator zboczy V6

Układ startowy (`preset`: `winter`, `fjord`) odtwarza jedną z dwóch referencji i zastępuje
warstwy. Każda warstwa zaczyna się prawie białym grzbietem i ciemnieje w dół (`slope` w palecie).
Choinki i kamienie stoją **za** śniegiem swojej warstwy, więc ich podstawa jest zasłonięta.

Obiekty dodaje się narzędziem i przeciągnięciem zakresu w osi X:

| Narzędzie | Zakresy | Gdzie |
|---|---|---|
| Choinki | `treeZones` | za grzbietem wybranej warstwy |
| Kamienie | `rockZones` | za grzbietem wybranej warstwy |
| Wychodnie | `outcropZones` (jeden zakres = jedna skała) | pod grzbietem wybranej warstwy |

**Pagórek na przodzie** to osobna, ostatnia pozycja na liście warstw (grupa `front-hill` w SVG),
włączana w każdym układzie i palecie. Edytuje się go jak warstwę (punkty, linia, obiekty, pędzel).
Pokrycie: `grass` (trawa i skała) albo `snow`; `grassDepth`, `rocks` (duże skały nad trawą: `{x, w, h}`, środek i szerokość w % W, wysokość w % H; przeciąganie w bok w trybie Podgląd).

**Końce linii** warstw i pagórka można odsunąć od krawędzi; wolny koniec schodzi łagodnie w dół.
Prawy klik w trybie Punkty usuwa też punkt skrajny (zostają co najmniej dwa).

**Pędzel** (Zaawansowane): skała, trawa, gumka; działa na wybranej
warstwie (`paint`: `{x, y, r, m}` jako ułamki rozmiaru profilu). Przekolorowuje istniejące fasety, geometrii nie zmienia.

Scena: `palette`, `light`, `plane` (rozmiar faset), `irregularity`, `contrast`.
Reszta (liczba warstw, odstępy, schowanie za śniegiem, grupy i rzędy lasu, śnieg na kamieniach,
muldy) jest w „Zaawansowane”.

Parametry w adresie: `?preset=fjord&light=45&layer2.treeDensity=100`, `view=scene` pokazuje sam podgląd,
`hill=grass|snow` włącza pagórek.

Projekty V5 (`version: 2`) wczytują się, ale wyglądają inaczej. V6 zapisuje `version: 5`.

## Zbocza w skoczni z gry

Edytor skoczni, zakładka **„4 · Zbocza”** (`src/editor/slopesTab.ts` + `game.js`).

1. Otwórz skocznię w edytorze i przejdź do zakładki. Pod rysunkiem są cztery kadry gry (start, próg, K, wybieg).
2. Na rysunku widać skocznię z gry (linie profilu są opcjonalne) i białą ramkę: tyle widzi skoczek; suwak nad rysunkiem
   przesuwa go od startu do wybiegu. Popraw zbocza. Czerwona przerywana linia: niżej kamera gry nie zagląda.
3. „Zapisz do skoczni”: pliki `<id>-slope-N[-summer].svg` i warstwy własne „Zbocze N” / „Pagórek zboczy”, po czym
   edytor zapisuje skocznię. Kolejny zapis je zastępuje.

Otwarty osobno (poza edytorem) generator tylko rysuje i eksportuje SVG.

- Zbocza leżą za terenem i skocznią, pagórek przed bandami (za skoczkiem). Domyślna paralaksa: 1 / 1,05 / 1,12,
  pagórek 1,3 (suwaki w panelu). „Przedni plan” gry ma 1,0.
- Lato to osobny plik w zieleniach gry (wariant warstwy); pogodę liczy gra.
- Zapis wyłącza generowany teren pod skocznią (zbocza go zastępują; leżałby przed nimi i je zakrywał).
- Układ zboczy każdej skoczni pamięta przeglądarka (localStorage). Kopię na dysk daje „Zapisz projekt”.
- Edytor skoczni otwarty w tym czasie trzeba przeładować, inaczej jego zapis nadpisze zbocza.

## Generator dalekich gór V1

`generator-gor-v1.html`, rysowanie w `poly-mountains.js` (obiekt `PolyMountains`), integracja ze skocznią w
`mountains-game.js`. Wymaga `poly-core.js` obok; `poly-core.js`, `game.js` i generator zboczy nie są zmienione.
Wymiary w pikselach warstwy, czyli jednostkach kadru gry (320 szerokości). Te same parametry dają ten sam SVG,
a szersza warstwa tylko dodaje rysunek z prawej.

Układ startowy `winter` (referencja 1) albo `fjord` (referencja 2). Cztery plany, od tyłu:

| Plan (`klucz`) | Co rysuje | Paralaksa |
|---|---|---|
| dalekie (`far`) | blade szczyty | 0,10 / 0,07 |
| masywy (`massif`) | fasetowane góry z szerokimi płatami śniegu | 0,18 / 0,12 |
| las (`near`) | ciemne pasmo z lasem (w układzie Fiord boczne zbocza z przerwą na wodę) | 0,32 / 0,22 |
| dolina (`valley`) | łąki, ściana lasu w tle, miasteczko | 0,45 / 0,30 |

- **Fragmenty pasma:** „+ Podział”, linie podziału można przeciągać. Fragment ma własną gęstość, wysokość, nachylenie,
  głębokość przełęczy i linię śniegu; może być przerwą (bez gór).
- **Las:** gęstość 0–1. Poniżej 0,4 osobne świerki z `PolyCore`, od 0,4 korony zlewają się w jedną sylwetkę.
- **Jeziora:** osobne warstwy między planami (wybór miejsca, szerokość, głębokość, brzeg, wyspy, klify).
  Warstwa wody ma paralaksę pośrednią między sąsiadami. Uchwyt na rysunku przesuwa jezioro.
- Scena: paleta (`winter-day`, `fjord`, `dusk`, `overcast`, `summer`), kierunek światła, siła faset, nieregularność.
- Parametry w adresie: `?preset=fjord&light=45&massif.snowLine=70&near.forest=1`, `view=scene` pokazuje sam rysunek.
  Parametr planu ustawia też wszystkie jego fragmenty.
- Piętra pasma skalnego: `meadowBand` (hale) i `woodBand` (las), % wysokości planu nad podstawą, 0 = brak; `lean` -1..1 obraca szczyty w jedną stronę (z `tilt` daje masyw ustawiony w jednym kierunku).

### Góry w edytorze skoczni

Zakładka **„5 · Góry”** w `hill-editor.html` (tylko z serwera dev), na skoczni otwartej w edytorze. Biała ramka na
rysunku to kadr skoczka z paralaksą jak w grze, pod spodem cztery kadry gry. Samodzielna strona skoczni nie wczytuje.

- Pliki `<id>-mountain-1|2|3|valley[-summer].svg` i `<id>-mountain-water-1|2|3[-summer].svg` w
  `public/assets/svg/hills/`, warstwy „Góry: …” zaraz po chmurach w `public/hills/pack/<id>.json`. Kolejny zapis je zastępuje.
- Zapisują się barwy dzienne (zima lub fiord) i lato. Zmierzch i pochmurno w palecie to tylko podgląd; pogodę liczy gra.
- Zapis domyślnie wyłącza wbudowane góry, mgły, dolinę i las.
- Zapisy zboczy i gór (od 2026-12-07) tylko **wyłączają** wbudowane warstwy, nigdy ich nie włączają z powrotem, więc kolejność zapisu
  jest obojętna. Stare warstwy wyłącza też przycisk „wyłącz stare warstwy” w „9 · Inne warstwy”, a nowa skocznia startuje bez nich.

### Dwie karty: góry i pagórki z jeziorami
Edytor pokazuje stronę `generator-gor-v1.html` dwa razy: `?part=far` („5 · Góry”: dalekie plany i masywy) oraz `?part=near`
(„6 · Pagórki i jeziora”: las, dolina z miasteczkiem, jeziora). Bez parametru strona działa jak wcześniej, na wszystkich planach.
- Każda karta edytuje i zapisuje tylko swoje warstwy (`Góry: dalekie`, `Góry: masywy` albo `Góry: woda 2`, `las`, `woda 3`, `dolina`)
  i wyłącza tylko swoje wbudowane warstwy (góry i mgły albo dolinę i las). Warstwy pagórków wchodzą tuż za masywami.
- Projekt w `localStorage` (`sj2027.mountains.<id>`) jest wspólny: karta zapisuje do niego tylko to, co do niej należy
  (paleta, światło, siła faset: „Góry”; wysokość wysp: „Pagórki”), a drugą część wczytuje przy każdym pokazaniu karty.
- Jezioro „przed dalekimi” zniknęło z wyboru, bo leżałoby między warstwami dwóch kart; stary projekt przenosi je przed masywy.

#### Warstwy w obu kartach (po drugiej rundzie)
- „Góry” (`?part=far`): 1–3 warstwy dalekich gór (`dalekie`, `masywy`, `grzbiet`); lista „Liczba warstw” włącza je od masywów w dół.
- „Pagórki i jeziora” (`?part=near`), od najdalszej: `niski plan` (zawsze), `jezioro` (opcjonalne, bez klifów), `pagórki z boku`
  (opcjonalne; domyślnie boki z przerwą pośrodku), `dolina` z miasteczkiem (opcjonalna), `bliski las` (opcjonalny, domyślnie wyłączony:
  las za skocznią, trybuny i reflektory układa się w innych warstwach).
- Pliki: `<id>-mountain-1/2/ridge/low/lake/side/valley/near[-summer].svg`. Stare nazwy warstw (`woda 1–3`, `las`) usuwa zapis
  karty „Pagórki”; stare pliki zostają na dysku. Stary projekt z przeglądarki jest przenoszony: dawne pagórki stają się „pagórkami z boku”.

## Sprite'y w skoczni: PolyKit i karta „7 · Za skocznią” (2026-12-07)

Rysowanie zostaje tutaj, rozmieszczanie jest w przepisie skoczni. Wspólny kod jednego sprite'a to `poly-kit.js`
(zwykły skrypt po `poly-core.js` i `poly-structures.js`, także `globalThis.PolyKit`): ziarno wariantu
(`seedOf`: ziarno zestawu + rodzaj·10007 + kształt·1009 + wariant·101), id, plik SVG z grupą zaczepu, `meta` we współrzędnych
pliku, poprawki użytkownika z `localStorage` (`parseEdit`) i `frontSvg` (kształty z `class="front"`). Generator V2 i edytor skoczni
(`src/editor/polyLibrary.ts`, import side-effect) używają tego samego kodu. Samo przeniesienie kodu nie zmieniło wyniku generatora V2
(sprawdzone: 1104 sprite'y, 0 różnic); trybuna zmieniła się potem o `class="front"` i `meta.seats`.

- Paleta **`summer`** („Lato”: baza fiordu, zielone stoki, bez śniegu) jest w rdzeniu (`PolyCore.palettes`), więc mają ją też
  zbocza, góry i sprite'y.
- Trybuna podaje **`meta.seats`**: 3 bloki (lewy, środek, prawy między schodkami) po 3 rzędy, rogi tam, gdzie siedzą kibice,
  wielkość osoby i odstęp. Cokół i barierka mają `class="front"`: edytor robi z nich osobny plik `…-front.svg`, który gra rysuje
  nad kibicami.
- Reflektory: `meta.lights` (już były) zapalają się same o zmierzchu i w nocy (warstwa świateł strefy).
- Nowe rodzaje-szkice: **`screen`** (telebim: na dwóch nogach, na pylonie, szeroki; sylwetka skoczka na ekranie)
  i **`flag`** (maszt z flagą: Polska, Norwegia, Niemcy, Austria, Finlandia, Szwecja, Czechy, Szwajcaria, Japonia).
- Edytor zapisuje każdy wstawiony sprite jako `<skocznia>-arena-<rodzaj>-<kształt>-<wariant>.svg` (zima, paleta skoczni),
  `…-summer.svg` (paleta „Lato”, bez śniegu na dachach) i dla trybun `…-front.svg`. Po poprawkach rysunku tutaj albo w generatorze V2:
  „przerysuj wszystkie sprite'y” w karcie.

## Generator nieba V1 i karta „8 · Niebo” (2026-12-08)

`generator-nieba-v1.html`: rysowanie w `poly-sky.js` (obiekt `PolySky`, potrzebny `poly-core.js`), integracja ze skocznią
w `sky-game.js`. Ziarno i parametry wystarczą, żeby odtworzyć ten sam SVG. Wymiary są w pikselach warstwy (kadr gry ma 320 szerokości).

Niebo celowo **nie jest** low poly (decyzja użytkownika 2026-12-08): gładki gradient, obłe chmury i miękka zorza
odcinają się od fasetowanych gór jak powietrze. Gwiazd nie ma.

- **Niebo** (`PolySky.sky`): gradient liniowy przez 6 barw od zenitu do jasnego pasa przy horyzoncie, a poniżej horyzontu ostatnia barwa.
  Słońce to jednolite koło z miękką poświatą (gradient radialny do przezroczystości), które o zmierzchu wisi nisko nad horyzontem.
  W nocy jest księżyc z taką samą poświatą, opcjonalnie jako sierp (maska). Pierścieni i obwódek nie ma.
- **Zorza** (tylko noc): 1–3 wstęgi. Każda wstęga to dwie gładkie krzywe (główna i cieńsza fałda) z gradientem
  od jasnej stopy do przezroczystości u góry. Boki wygasają maską, a całość jest lekko rozmyta (`feGaussianBlur`).
  Barwa: zielona albo zielono-fioletowa. Ma własne ziarno.
- **Chmury** (`PolySky.clouds`): 0–3 warstwy. Chmura to nałożone elipsy, scalone w jedną sylwetkę (`clipPath` z elips) i ucięte równo od dołu.
  Boczne elipsy mają środek na linii spodu, więc są kopułami, nie kółkami widzianymi z boku. Trzy tony: cień (cała sylwetka),
  jaśniejszy korpus przesunięty ku światłu i najjaśniejszy wierzch; przy spodzie zostaje pas cienia.
  Pole warstwy `front` (domyślnie `false`) oznacza chmury, które mają iść przed góry; na razie tylko dane, bez podpięcia w grze.
  Kierunek światła ustawia suwak.
  Parametry warstwy: liczba na kadr, wielkość, pas podstaw (góra i dół jako część drogi do horyzontu), rozrzut,
  wysokość do szerokości, smugi (cirrus: cienkie soczewki), ziarno, paralaksa X/Y.
- Identyfikatory gradientów, masek i przycięć mają przedrostek warstwy (`sky-…`, `cloud1-…`), więc warstwy nie kolidują we wspólnym podglądzie.
- Pogody w podglądzie: Dzień (barwy zimy albo fiordu, wg układu startowego), Zmierzch, Noc, Pochmurno, Lato. Geometria jest ta sama, a zmieniają się barwy.
- Parametry w adresie: `?preset=fjord&weather=night&aurora=1&cloud2.count=1.2&moon.crescent=true&view=scene`.

### W edytorze skoczni
Zakładka **„8 · Niebo”** (dalsze karty przesunięte o jeden: 9 Inne warstwy … 13 Podgląd i skok testowy). Pod rysunkiem są cztery kadry gry
w pogodzie z podglądu.

- „Zapisz do skoczni” tworzy warstwy własne `Niebo` (paralaksa 0) oraz `Niebo: chmury 1–3` (domyślnie 0,03/0,02 · 0,06/0,04 · 0,10/0,07).
  Leżą zaraz za wbudowanym niebem, czyli za górami. Kolejny zapis je zastępuje (warstwy rozpoznaje po nazwach).
- Pliki: `<id>-poly-sky[-summer|-dusk|-night|-overcast].svg` i `<id>-poly-cloud-N[…].svg` (nie `<id>-sky.svg`: to nazwa ręcznego
  pliku wbudowanej warstwy nieba). Plik bez dopisku to dzień. Zmierzch, noc i pochmurno to
  warianty `asDrawn` (gra ich nie przekolorowuje). Lato ma wariant `season: summer` oraz `summer + dusk|night|overcast` wskazujące te same pliki,
  bo wariant pory roku ma pierwszeństwo przed pogodą i latem w nocy zasłoniłby zorzę. Poranek i mgłę gra liczy z dnia.
- Zapis domyślnie wyłącza wbudowane `sky` i `clouds` (tylko wyłącza, nigdy nie włącza z powrotem).
- Projekt w przeglądarce: `sj2027.sky.<id>`.

## Góry: piętra, szczyty, pędzel

Warstwy dodajesz i usuwasz przyciskami. Dla każdej: gotowe szczyty (ostre, dolomity, skaliste, wulkan), rodzaj skały,
piętra od wiecznego śniegu po pogórze, a na koniec pędzel: zaznacz sprite'y (świerki, drzewa liściaste, kamienie) i maluj
po rysunku (to, co stoi przed malowaną warstwą, na czas malowania blednie). Format: docs/20 §12.

## Pagórki i jeziora V1

`generator-pagorkow-v1.html` (rysowanie w `poly-hills.js`, obiekt `PolyHills`; połączenie ze skocznią w `hills-game.js`).
Zastępuje zakładkę `?part=near` generatora gór. Warstwy od najdalszej, do ośmiu, każda jest pagórkiem, jeziorem albo miasteczkiem;
kolejność zmieniają strzałki, więc pagórek da się wstawić między warstwy jeziora (wyspa, brzeg).

- **Pagórek** jak zbocze: linia grzbietu z punktów lub rysowana ręcznie, rzędy faset pod nią, pokrycie i „pod pokryciem” z dowolnej rampy palety,
  opcjonalna stopa (wyspa, wzgórze z boku), pędzel przekolorowujący fasety, zakresy choinek, kamieni i wychodni przeciągane po podglądzie.
  Lasu automatycznego nie ma. Choinki: kilka ramp naraz (iglaste, las, las jasny, kosodrzewina, liściaste), rzędy na zmianę jasne i ciemne,
  ciemne z przodu i wyblakłe w głąb, albo każde drzewo inne; rozrzut wielkości. Suwak „Wygładzenie faset” 0–1 uspokaja i zagęszcza fasety.
- **Jezioro**: woda z płaskich faset (bez odbić), górny brzeg płaski (suwak „Płaskość górnej krawędzi”), woda z rampy `water`, `firn` i innych
  z domieszką drugiej barwy, brzegi ze śniegu, trawy, skały lub piargów.
- Warstwa w pliku skoczni nazywa się `Góry: bliskie N`, jej klucz w stylu to `near-N` (kolejność w `layers`, paralaksa w `parallax`).
  Pliki: `<skocznia>-near-N.svg` i `-summer.svg`. Projekt: `kind: "sj2027-hills"`; starszy projekt gór (`sj2027-mountains`) otwiera się jako układ startowy.
- Parametry w adresie: `?preset=fjord&view=scene&layer2.cover=snow&active=2`.

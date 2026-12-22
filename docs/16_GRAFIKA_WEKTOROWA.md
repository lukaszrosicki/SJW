# 16 · Grafika wektorowa

Jedyna grafika skoczni w grze (stan 2026-11-27). Pixel art (`src/editor/art`, `src/scenery`), renderery `classic` i `svg` i pierwszy styl wektorowy skoczni (v1) zostały usunięte. Skocznię rysuje styl z etapu 1 Scenery 2.0, tło (plany P0–P4 i mgła) to etap 2. Opis warstw V1 niżej jest historyczny.

## 1. Decyzja (2026-11-26)

Kierunek: **„Soft Vector Art + Low Poly 2D + Retro Vector Game”** (obrazek referencyjny z GPT): płaskie wypełnienia, miękkie gradienty, góry low poly ze ścianami światła i cienia, czyste wygładzone krzywe, wysoka rozdzielczość.

W paczce jest tylko K120; K15–K240 i oryginały H1 są w `src/testdata/` (dane testów).

## 2. Warstwy sceny

| Warstwa (`vec-…`) | paralaksa | Zawartość |
|---|---|---|
| `sky` | 0,06 | gradient trzech kolorów do horyzontu |
| `clouds` | 0,06 | puchate chmury: koła z płaskim spodem, dwa tony |
| `mtn-far` | 0,14 | duże ośnieżone szczyty low poly: grzbiet z losowych odcinków, grań dzieląca stronę światła i cienia, trójkątne ściany, czapa śniegu z zębami, mgła u podstawy |
| `mtn-mid` | 0,21 | niższe, ciemniejsze góry z mniejszymi czapami |
| `hills` | 0,3 | niebieskie wzgórza z drobnymi choinkami |
| `forest` | 0,46 | pasy lasu z trójkątnych choinek, mgła między pasami |
| `ground` | 1 | teren pod skocznią: jedna zamknięta ścieżka w 3 tonach i cień zeskoku (`hill2/builder.ts`) |
| `hill` | 1 | skocznia (`hill2/builder.ts`): najazd, podpory, wieża startowa, zeskok z podbudową; barierki, lampy i tablice (`hill2/objects.ts`) |
| `front` | 1 | duże choinki na przednim planie, zawsze ≥ 16 jedn. pod linią profilu |

Skocznia: `ProfileAdapter` (`hill2/adapter.ts`, tylko odczyt) → `HillVisualBuilder`. Górna krawędź powierzchni jazdy to łamana profilu z SVG; tony to pasy wypełnione, nie linie; moduły w metrach świata. Wejście (profil rozcięty na progu + linie `snow`, `base-ramp`, `base-hill`, `ramp-pylon`, `hill-ground`, `hill-supports` z SVG lub liczone) czyta `src/vector/input.ts`. Strefa P–K–HS to osobna nakładka (`slopeOverlay.ts`).

## 3. Architektura (`src/vector/`)

| Plik | Rola | DOM |
|---|---|---|
| `types.ts` | scena = warstwy; warstwa = lista kształtów (ścieżka, wypełnienie lub gradient, obrys, przycięcie, napis, prostokąt otaczający, rola) | nie |
| `path.ts`, `curve.ts`, `rng.ts` | budowanie ścieżek, krzywe, PRNG z ziarnem (osobny strumień dla każdej części) | nie |
| `recipe.ts`, `palette.ts`, `hill2/palette.ts` | przepis w paczce; paleta tła i paleta skoczni | nie |
| `input.ts`, `frame.ts` | wejście sceny z paczki; rozmiary warstw, horyzont, linie skoczni, zasięg kamery | nie |
| `layers/*.ts`, `hill2/*.ts`, `scene.ts` | generatory warstw, `buildScene`, `sceneHash` | nie |
| `tiles.ts` | łączenie warstw i plan kafelków | nie |
| `render.ts`, `bake.ts` | rysowanie Canvasem 2D i wypiek | tak |
| `svgExport.ts` | scena → SVG (podgląd, Inkscape) | nie |
| `hillScene.ts` | skocznia z paczki → scena (gra i edytor) | nie |
| `vectorTab.ts` | karta „Wektor” edytora | tak |

**Paczka:** pole `PackConfig.vector` (`version, theme, seed, horizon, peaks, clouds, forest, trees, lamps, boards, layers?`). Warstwy `vec-*` są wirtualne: nie ma plików PNG ani wpisów w `layers`. Własne warstwy PNG z `layers` rysują się razem z nimi według `z`. Skocznia bez przepisu pokazuje tylko swoje warstwy PNG.

**Wypiek:** przy ładowaniu skoczni (i po zmianie skali N) każda grupa warstw o tej samej paralaksie trafia do bitmap w skali ekranu: `sky+clouds`, `mtn-far`, `mtn-mid`, `hills`, `forest`, `ground+hill+front`. W grze to zwykłe przesuwanie bitmap 1:1, bez rysowania ścieżek co klatkę.

- kafelki mają najwyżej 1024 px, puste są pomijane, a każdy jest przycięty do treści;
- warstwa terenu jest dodatkowo przycięta od dołu do zasięgu kamery gry (`cameraFloor`, pilnuje tego test). **Zmiana reguły kamery w `PackRenderer.camera` wymaga zmiany `cameraFloor`.**

**Skala ekranu:** dla skoczni wektorowej N liczone jest w **pikselach urządzenia** (`devicePixelRatio`), a canvas ma w CSS rozmiar `fov·N / dpr`. N pozostaje całkowite, najwyżej 8 (2560×1600). W FHD to N = 5, czyli bufor 1600×1000.

**Opady** padają przed całą scenerią (warstwy wektorowe mają `z < 0`).

**Determinizm:** ziarno + przepis + skocznia ⇒ te same kształty (`sceneHash`, złote wartości w `hill2/baseline.test.ts`). Bez `Math.random`.

**Edytor:** karta „Wektor”: motyw, ziarno, horyzont, góry, chmury, las, choinki z przodu, lampy, tablice, włączanie warstw, podgląd w skali ekranu z kamerą jak w grze, „zmierz wypiek”, „zapisz przepis do skoczni”, „usuń przepis”.

## 4. Wydajność (2026-11-26)

Pomiar historyczny, jeszcze ze stylem v1 skoczni i w porównaniu z pixel artem. Dla v2 zmierzono tylko pamięć wypieku w testach (jak w V1, STAGE1 §3) i czas wypieku.


FHD (okno 1536×864 przy dpr 1,25 = 1920×1080 px ekranu), panel przeglądarki w aplikacji Claude na komputerze użytkownika. Benchmark gry (`sjBench`): 600 klatek idealnego skoku, odczyt 1 px po każdej, więc czas obejmuje GPU. Pierwszy przebieg po załadowaniu odrzucony (rozgrzewka: p95 70–150 ms, tak samo w pixel arcie).

| | bufor | wypiek | pamięć bitmap | kafle | klatka: średnia / p95 / p99 |
|---|---|---|---|---|---|
| K120 wektor | 1600×1000 (N=5) | 0,11–0,21 s | 86–91 MB | 49 | 6,0–7,0 / 8–10 / 9–11 ms |
| K240 wektor | 1600×1000 (N=5) | 0,45–0,88 s | 178 MB | 79 | 10,6–11,7 / 14–19 / 18–32 ms |
| K120 pixel art | 1280×800 (N=4) | — | 163 MB | | 9,5 / 11,4 / 14 ms |
| K240 pixel art | 1280×800 (N=4) | — | 216 MB | | 9,3–9,7 / 12 / 14–17 ms |

- Na żywo (K120, `?perf=1`): **114 fps**, 8,8 ms na klatkę, w tym rysowanie 2,9 ms.
- K120 jest szybsza i lżejsza niż pixel art mimo 56% więcej pikseli bufora. K240 ma średnią i ogony gorsze o kilka ms, ale mieści się w 60 Hz poza pojedynczymi klatkami. Rozrzut p99 na K240 jest duży (panel był w użyciu podczas pomiaru).
- **1.0 (2026-12-22), sceny z kodu, 1920×1080, Chrome bez okna:** Planica K200: wypiek 0,64 s, 245 MB, klatka 16,6 ms (p95 18,2); Sapporo K123: 0,46 s, 125 MB, 17,0 ms (p95 18).
- **Klatki skoczka** (595) idą przez jeden arkusz SVG (`src/game/render/spriteSheet.ts`), nie przez 595 osobnych dokumentów: 0,2–0,4 s zamiast ok. 2,5 s, a odświeżenie strony już nie zwalnia z każdym razem.
- Przy N = 6 (ekran ≥ 1920×1200): K120 ok. 130 MB, K240 przed przycięciem 296 MB; po przycięciu przy N = 6 nie mierzono.
- Opis sceny (`buildScene`) trwa ok. 20 ms na K120 i ok. 150 ms na K240; ok. 700–2100 kształtów.
- Nie mierzono: 4K (N = 8, na K240 szacunkowo ok. 450 MB — do sprawdzenia przed publikacją), słabe i mobilne GPU, zwykłe okno Chrome / Firefox.

## 5. Skoczek na nowym tle

Skoczek zostaje bez zmian. Pomiar (styl v1; dla v2 niepowtórzony) kontrastu z gry (`contrast.ts`, domyślny strój, cały lot idealnego skoku): **0 słabych klatek z 319 (K120) i z 400 (K240)**; pixel art na K120 miał 3. Na zrzutach był czytelny na niebie, śniegu gór i lesie.
Nie sprawdzone: ciemne stroje. Las w dole warstwy (`#123A53`) i pas boczny (`#2C304F`) są ciemne, więc granatowy lub czarny kombinezon może się z nimi zlewać; wtedy pomoże obrys albo jaśniejszy dolny pas lasu.

## 6. Czego brakuje do referencji

1. **Wieża startowa:** budka z oknem, reklamami, flagą i reflektorami (dziś tylko pomost z barierką); mocniejsza kratownica.
2. **Trybuny z kibicami** i flagami.
3. **Kolorowe bandy reklamowe** na wybiegu (z wymyślonymi markami, docs/14).
4. **Jezioro z wyspą** i odbiciami.
5. **Miasteczko:** domki, kościół z wieżą, dym, światła w oknach.
6. **Biblioteka sprite'ów SVG:** wieża sędziowska, maszty z reflektorami, latarnie, flagi, rękaw wiatrowy, kamery, domki; rozmieszczanie na liniach z karty „Linie”.
7. **Las i góry:** na dużych skoczniach przy lądowaniu widać prawie sam jednostajny las (rozbiją go jezioro, miasteczko, polany i wyraźniejsze wzgórza); więcej ostrych, mniejszych szczytów w dalekim paśmie.
8. **Teren z przodu:** większe skały, plastyczniejsze pagórki (fałdy i zaspy są dziś dość proste).
9. **Motywy** wieczór i noc (nowe palety + światła), pogoda.
10. **Animacje** (chmury, flagi) i płatki śniegu jako kółka zamiast kwadratów.
11. **Edytor:** podgląd w karcie „Warstwy”, eksport 1 PNG i szacunek wydajności nie obejmują jeszcze warstw wektorowych.

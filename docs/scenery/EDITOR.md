# Edytor skoczni po przebudowie (2026-11-27)

`hill-editor.html` nie ma już lewego paska. Ma sześć kart, a każda ma własny panel:

| Karta | Panel | Widok |
|---|---|---|
| 1 · Dane skoczni | otwieranie / profil SVG, nazwa, pk, plsave, vxfinal, belki; K / P / HS i start; nachylenie i bezpieczeństwo; gdzie lądują skoki (symulacja, strojenie); zapis | profil z oznaczeniami i histogram lądowań |
| 2 · Generator | generator profilu (bez zmian) | profil |
| 3 · Linie | tylko **śnieg (dolna krawędź), podbudowa skoczni, podbudowa najazdu, bandy** (+ warianty konstrukcji: słup, filary, grunt) | profil z liniami |
| 4 · Wektor | tryb **Automatyczny** (generator jak dotąd) albo **Ręczny (pliki SVG)** | podgląd w skali ekranu, kamera po profilu |
| 5 · Podgląd całości | co widać (każdy plan wektora i warstwa PNG z okiem), własne warstwy PNG, eksport | cała scena jak w grze: wektor + PNG, kamera po profilu albo cała skocznia, linie fizyki, zapis kadru PNG; zaznaczoną warstwę PNG przesuwa się myszą |
| 6 · Skok testowy | uruchom, strój, **kontrast skoczka**, wydajność i benchmark | gra w ramce |

## Prędkość i start skoczka (karta 1, sekcja „K, P, HS i start skoczka”)

- **Prędkość na progu (Modern):** „typowa dla K” (tabela prawdziwych skoczni, K120 92 km/h) albo „własna” (km/h, w paczce `modernSpeedKmh`). To prędkość realna, którą widzi gracz. Panel pokazuje prędkość fizyczną, na której leci model lotu, i współczynnik dobrany tak, żeby dobry skoczek lądował w K (docs/10 §3).
- **Start skoczka (tylko grafika):** automatycznie belka 30 tuż pod szczytem najazdu; ręcznie pole „belka 15 x (px)” albo przeciąganie zielonego znacznika (`modernStartX`). Zmienia tylko miejsce i czas jazdy, nie prędkość.
- Pole „start Classic” działa tylko w fizyce Classic (`?physics=classic`).

## Linie

- Usunięte z edytora i z plików: podział śniegu (`snow-split`), choinki (`trees`), trybuny (`stands`), płotek (`fence`). Przy otwarciu skoczni edytor wyjmuje je z SVG (`LEGACY_GUIDE_IDS`) i prosi o zapis. Stare ustawienia w JSON są pomijane.
- **Podbudowa skoczni — nowa reguła.** Linia wychodzi z linii śniegu przy progu albo `od progu` m dalej. Na długości `narastanie` × K płynnie schodzi do `max` px. Wraca płynnie do linii śniegu między miejscem, gdzie nachylenie wybiegu spada poniżej `zanika od`, a miejscem, gdzie jest już `płasko`. Te trzy punkty są wyznaczane raz na całej linii, więc linia jest gładka. Wcześniej głębokość liczyła się z lokalnego nachylenia w każdej kolumnie i miała załamania. Stare `fullDeg` przechodzi na `fadeDeg`.
- Linie zapisane w SVG mają pierwszeństwo przed liczonymi. Po zmianie parametrów trzeba kliknąć „akceptuj zaznaczone → SVG” i zapisać, żeby grafika je wzięła.

- **Biały pas zeskoku idzie po linii śniegu** (co najmniej 6 px). Wcześniej był 42% tej odległości, przycięte do 6–17 px, więc poszerzanie śniegu prawie nie było widać w grafice. Gdy linia w SVG różni się od parametrów, karta „Linie” ostrzega (grafika rysuje tę z SVG) i ma przycisk „przelicz tę linię w SVG”.

## Wektor → Ręczny (pliki SVG)

- Przepis (`PackConfig.vector`) dostaje `mode: "manual"` i `files: { <warstwa>: "<plik>.svg" }`. Pliki leżą w `public/assets/svg/hills/` (w repo go nie ma, serwer dev tworzy go przy zapisie). W trybie automatycznym `files` zostaje w pliku, ale nie jest używane.
- Każda warstwa (P0 niebo … przedni plan) to generator albo plik. Plik rysuje się na całą warstwę, z tą samą paralaksą X / Y i w tym samym miejscu kolejności co generator. Gra i podglądy rysują go jako obraz SVG w rozdzielczości ekranu, przy wypieku.
- **Szablon SVG** pobiera to, co dziś rysuje generator tej warstwy, z `viewBox` = rozmiar warstwy w px siatki i z `data-role` na kształtach. Poprawiasz go w Inkscape i wgrywasz z powrotem. Inny rozmiar = ostrzeżenie (domyślnie obraz jest rozciągany na warstwę).
- **Położenie i skala** (pod plikiem warstwy): przesunięcie x, y w px warstwy i skala szerokości / wysokości w % („razem” = proporcjonalnie), 100% przy (0, 0) = na całą warstwę (jak dotąd). Przyciski: „domyślnie”, „proporcje pliku” (jak największy w warstwie z zachowaniem proporcji, wyśrodkowany, przy dolnej krawędzi), „1:1 z pliku” (1 jednostka viewBox = 1 px warstwy). „Przesuwaj myszą w podglądzie” pozwala przeciągnąć obraz. Zapis w przepisie: `vector.place.<warstwa> = { x, y, sx, sy }` (tylko gdy różni się od domyślnego). To, co wystaje poza warstwę, jest obcinane.
- Bezpieczeństwo (spec §8): plik ze `<script>`, `on…=`, `<foreignObject>` albo odwołaniem do zewnętrznego pliku (`http:`, `//`, `javascript:`) jest odrzucany przez edytor, serwer dev (`/__pack/svg`) i grę (`checkSvgLayer`). SVG jest rysowany jako obraz, więc i tak niczego nie uruchamia.
- Bez serwera dev plik zostaje tylko w pamięci edytora (podglądy go widzą, gra w ramce nie).

## Warstwy „teren za skocznią” i „bandy na wybiegu” (2026-11-28)

Obie są warstwami świata (paralaksa 1 / 1, rozmiar jak W0), za skoczkiem i za opadami. Kolejność od tyłu: W0 teren (z −5) · **teren za skocznią** (`stadium`, z −4: tuż za barierką — trybuny, wieża komentatorów, znicz) · W1 skocznia (−3) · **bandy na wybiegu** (`bands`, z −2) · przedni plan (−1).

- **Teren za skocznią** nie ma generatora: pojawia się tylko jako plik SVG w trybie ręcznym. „Szablon SVG” daje pusty rysunek w dobrym rozmiarze; do układania pomaga eksport warstw z podglądu.
- **Bandy** mają prosty generator (`runoutBands` w `hill2/objects.ts`): kolorowe panele po 26 px od linii „bandy” (karta „Linie”, górna krawędź; parametry „wysokość” i „max kąt”) do śniegu, bez napisów i marek (docs/14). Linia z SVG ma pierwszeństwo. Gdy wybieg się nie wypłaszcza, warstwy nie ma. Można je zastąpić własnym plikiem.

## Podgląd całości → „zapisz warstwy SVG” (2026-11-28)

Zapisuje `<id>-warstwy.svg`: widoczne warstwy wektora (te z zaznaczonym polem w „Co widać”), każda jako nazwana warstwa dla Affinity / Inkscape, w układzie skoczni. `viewBox` = rozmiar warstw świata, więc W0, teren za skocznią, skocznię, bandy i przedni plan można po edycji wyeksportować pojedynczo (z zachowanym rozmiarem dokumentu) i wgrać w karcie „Wektor” bez ustawiania położenia. Plany z paralaksą leżą tam, gdzie widzi je kamera z podglądu (mają rozmiar tylko na zasięg kamery, więc nie przykrywają całego dokumentu); do ich edycji służy „szablon SVG” w karcie „Wektor”. Pliki ręczne są wklejone jako zagnieżdżone SVG (z prefiksami id). „Z liniami pomocniczymi” dodaje warstwę `POMOCNICZE (nie eksportuj)`: profil, próg i linie z karty „Linie”. Własne warstwy PNG skoczni nie wchodzą do pliku.

## Style oświetlenia (2026-11-28)

Ten sam rysunek w innych kolorach; kształty i fizyka bez zmian. Kod: `src/vector/light/`. Zimowy „Dzień” to rysunek taki, jaki jest (ta sama scena, te same hashe).

**Dwa przełączniki** dają 12 wariantów: **pora roku** (zima, lato) i **warunki** (poranek, dzień, zmierzch, noc, pochmurno, mgliście). Identyfikatory zimowe to nazwy warunków (`day`, `night`, `overcast`, `fog`…), letnie mają przedrostek `summer-`. Reguła warunków jest wspólna dla obu pór roku i ma też „gęstość pasm mgły” (mnoży krycie warstw mgły; mgliście: 220%). Pochmurno i mgliście zmieniają tylko kolory: chmury zachowują kształt i liczbę, wiatr i fizyka bez zmian.

**Lato** (`light/season.ts`) zaczyna od własnych kolorów dziennych, a warunki liczą się z nich:
- generator: zielony igelit na zeskoku, szary tor i rowki najazdu, łąki, choinki bez śniegu, na górach zostaje tylko najjaśniejszy śnieg; dach domku i biel tablic dostają osobne kolory, żeby nie zzieleniały;
- własne SVG warstw `mtn-far`, `ridges`, `valley`, `forest`, `ground`: biele i blade błękity zielenieją same (w górach przechodzą w szarozieloną skałę, najjaśniejsze zostają śniegiem). Automat nie odróżni śniegu od innych tak jasnych i chłodnych elementów (np. jasnej wody): taki kolor ustawia się ręcznie w kolumnie „Dzień” przy włączonym lecie. Trybuny, bandy, niebo, chmury i własny SVG skoczni zostają;
- zamiast automatu można podać **osobny letni plik warstwy** (karta „Wektor”, „na lato (opcja)”; `vector.summerFiles`); ma to samo położenie i skalę co plik zimowy;
- w grze latem nie pada śnieg (także przy `?snow=`) i nie ma śnieżnego rozbryzgu; skoczek bez zmian.



**Skąd bierze się kolor** zimą w warunkach innych niż dzień, od najmocniejszego: (1) ustawiony ręcznie dla warstwy, (2) ręcznie dla wszystkich warstw, (3) „świeci” (źródło światła: kolor dzienny), (4) wartość domyślna generatora (`builtin.ts`: niebo, chmury, mgła, lampy, szyby nocą), (5) reguła stylu z koloru dziennego: nasycenie → barwa światła (jasne części) i cienia (ciemne) → „powietrze” w dalekich planach (siła = reguła × (1 − paralaksa)). Ręcznie można też poprawić kolor dzienny; pozostałe style liczą się wtedy z niego.

**Gdzie to jest zapisane**
- `public/palettes/light.json` (wspólne dla wszystkich skoczni): zmiany reguł i kolorów generatora. Brak pliku = wartości domyślne.
- `vector.light` w pliku skoczni: `style` (z nim skocznia startuje w grze) i `colours` — wyjątki dla jej plików SVG, osobno dla każdej warstwy. Plików SVG gra ani edytor nie zmienia: kolory są podmieniane przy wczytaniu (`fill`, `stroke`, `stop-color` jako #hex, `rgb()` lub podstawowe nazwy). Kształt bez żadnego `fill` zostaje czarny, a wklejone bitmapy i własne warstwy PNG skoczni nie zmieniają kolorów.

**Karta „7 · Kolory”**: przełącznik stylu w podglądzie, styl domyślny skoczni, reguła warunków (światło, cień, powietrze, jego ilość, nasycenie, gęstość pasm mgły), paleta generatora albo plików SVG skoczni (filtr warstwy; przy próbce liczba użyć; ramka niebieska = ręcznie, przerywana = domyślna generatora, żółta = świeci), 👁 pokazuje kolor na różowo w podglądzie, ↺ cofa. Tabela ma sześć kolumn wybranej pory roku; latem każda warstwa ma własne wiersze, bo ta sama biel zmienia się w nich różnie. „Arkusz palety SVG” zapisuje próbki z widocznej listy w sześciu warunkach tej pory roku. Uwaga: paletę wspólną i skocznię zapisuje się osobnymi przyciskami.

**Wybór stylu**: „Skok testowy” → wiersze „pora roku” i „warunki” (zmieniają działającą grę bez przeładowania i obowiązuje też w podglądach edytora), „Podgląd całości” → „światło”, w grze panel F1 → „Ogólne” → „oświetlenie” albo `?light=morning|day|dusk|night|overcast|fog` (lato: `?light=summer-day` itd.). „Zapisz warstwy SVG” i „szablon SVG” zawsze dają kolory dzienne.

Poza zakresem: gwiazdy, księżyc, deszcz; skoczek wygląda tak samo w każdym stylu.

## Światła (2026-11-30, H3 etap 2; wcześniejsza wersja: 2026-11-28)

Światła leżą w **warstwach świateł**: dwóch wbudowanych („Światła za skocznią” `glow-back`, „Światła przed skocznią” `glow-front`) i dowolnej liczbie własnych („+ warstwa świateł” w karcie „Światła” lub „Warstwy”). Warstwa świateł to zwykła warstwa z listy: miejsce w kolejności, paralaksa, ruch (np. miganie, pulsowanie), widoczność, opcjonalny własny SVG. Domyślnie stoi za skoczkiem; można ją przeciągnąć przed niego (patrz „Warstwy przed skoczkiem”).

Cała warstwa świateł jest nakładana trybem **„screen” na wszystko, co leży pod nią** (także dalekie plany i niebo): światło tylko rozjaśnia. Styl nie zmienia jego koloru.

Karta **„8 · Światła”** (`editor/glowTab.ts`, `glowForms.ts`): wybór warstwy, lista jej świateł, ustawienia zaznaczonego. Nowe światło trafia do zaznaczonej warstwy; „+ rząd na progu” i „wzdłuż najazdu” biorą warstwę przed skocznią o paralaksie 1. Zmiana warstwy światła zostawia je w tym samym miejscu kadru. Rodzaje:

- **Snop**: źródło i cel (przeciągane), **szerokość u źródła i na końcu**, długość, miękkość, **zanik** (0% = równo do końca, 50% = gaśnie na końcu, 100% = gaśnie w połowie). Przyciski 12° / 28° / 45° ustawiają szerokość końca jak w stożku. Przy źródle jest mały blask.
- **Reflektor matrycowy**: rzędy × kolumny (do 20 × 20), osobny rozstaw środków w poziomie i pionie, rozmiar lampki, obrót, wspólna poświata. To jeden obiekt, jedno źródło. **Własny snop** (te same ustawienia co snop, plus siła). **Obudowa**: własny SVG pod lampami (rozmiar, przesunięcie, obraca się z matrycą), plik `<skocznia>-housing-<nazwa>.svg`. Obudowa jest przedmiotem, nie światłem: rysuje się normalnie, tuż pod warstwą, **we wszystkich warunkach** i zmienia kolory ze stylem. Karta „Kolory” nie pokazuje jej kolorów (nie da się im ustawić wyjątków). Pulsowanie i miganie warstwy nie dotyczą obudowy.
- **Rząd lamp**: łamana albo gładka krzywa przez punkty (do 60). Punkty przeciąga się w podglądzie; dwuklik na linii dodaje punkt, dwuklik na punkcie go usuwa; są też przyciski i pola x, y. Lampy stoją co równy odstęp wzdłuż linii: podaje się **liczbę** (od końca do końca) albo **odstęp w px**. „+ światełko” to rząd z jedną lampą.
- **Lampy podłużne** (rząd i matryca): długość, grubość, poświata; w rzędzie obrót zgodny z linią albo stały, w matrycy kąt względem niej.

**Wzdłuż najazdu**: od–do (metry od progu, w linii prostej, jak przy barierkach) i wysokość nad torem w metrach. Przycisk stawia zwykłe punkty gładkiej krzywej (nowy rząd albo przełożenie zaznaczonego); nie ma stałego powiązania z profilem.

Każde światło ma własną listę warunków, w których świeci (te same zimą i latem; domyślnie zmierzch i noc). **„Ustaw te warunki dla całej warstwy”** kopiuje je na wszystkie światła warstwy (i na jej plik SVG).

**Własny SVG** w warstwie świateł (karta „9 · Warstwy”): tryb rozjaśniania nadaje gra, kolory nie zmieniają się ze stylem; pod plikiem wybiera się warunki (`vector.glowStyles`, klucze to id warstw). Dla warstw wbudowanych wymaga trybu ręcznego. Warstwy świateł nie mają wariantów plików.

**Zapis**: `vector.glows` (pole `layer`), własne warstwy w `vector.extra` z `lights: true`. **Stare pliki** wczytują się same: `plane` → `glow-back` / `glow-front`, kąt stożka → dwie szerokości (2,8 px u źródła), rząd z dwoma końcami → dwa punkty, klucze `back` / `front` w `glowStyles` → id warstw. Po „zapisz skocznię” plik ma nowy format.

Kod: `vector/glow.ts` (dane, wczytywanie, wstawianie do sceny), `glowShapes.ts` (rysowanie), `glowEdit.ts` (uchwyty i punkty), `glowAlong.ts` (wzdłuż najazdu).

### Koszt i różnice (K120, noc, N = 4, 13 świateł w starym formacie na obu warstwach wbudowanych)

| | bez świateł | stary kod | nowy kod |
|---|---|---|---|
| pamięć bitmap | 79 MB | 79 MB | **120 MB** |
| bitmapy świata | 1 | 1 | 4 |
| rysowanie warstw na klatkę (pomiar w ukrytej karcie, orientacyjny) | 0,3 – 0,5 ms | 0,3 – 0,4 ms | 0,4 – 0,7 ms |

Czas wypieku wahał się między pomiarami 95 – 150 ms, bez wyraźnej różnicy.

- Prawie cały przyrost to rozcięcie bitmapy świata: warstwa świateł **w środku** świata (np. `glow-back`) dzieli go na część pod nią i nad nią (około +29 MB). Same bitmapy świateł to około 12 MB; są cięte na kafle 256 px (przy 1024 px zajmowały 21 MB). Warstwa na samym wierzchu (`glow-front`) niczego nie rozcina.
- Gdy żadne światło nie świeci i nie ma obudowy, obraz i pamięć są takie jak bez świateł. Sąsiednie warstwy świateł o tej samej paralaksie i bez ruchu dzielą jedną bitmapę.
- **Wygląd starych świateł**: tam, gdzie pod światłem są tylko dalsze plany, światło jest trochę jaśniejsze (dawniej zwykłe krycie, teraz „screen”). Najmocniej na lampach na tle nieba i gór (do 46 z 255 poziomów w kanale). Różnicę większą niż 2 poziomy ma 7,5 – 11% pikseli kadru, większą niż 12 poziomów 0,2 – 0,7%. Reszta to szum zaokrągleń w gradientach snopów.

Ograniczenie: „Zapisz warstwy SVG” (karta „Podgląd całości”) daje kolory zimowego dnia, bez postawionych świateł i bez obudów.

## Barierki (2026-11-28)

Karta „Wektor” → „barierka: najazd” i „barierka: zeskok”, każda osobno: **metalowa** (domyślna, jak dotąd), **drewniana** (pełne deski, słupki, listwa na górze: zimą ze śniegiem, latem drewniana) albo **brak**. Lampy na najeździe to osobny przełącznik. Zapis: `vector.rails` (tylko odstępstwa od metalowej). Dotyczy skoczni z generatora; własny SVG warstwy `hill` zawiera swoje barierki. Kolory drewna są w palecie (karta „Kolory”).

## Kontrast skoczka w Skoku testowym

- Panel „Kontrast skoczka” pokazuje wynik ostatniego lotu w ramce (gra liczy go w każdej klatce lotu, `contrast.ts`).
- Przycisk **test kontrastu (skok idealny)** gra idealny skok tej skoczni z pomiarem i dopisuje wynik do listy testów (godzina, skocznia, strój, kontur). Gra udostępnia `window.sjContrast()` i `window.sjContrastTest()`.

## Pliki

Nowe: `src/editor/previewTab.ts`, `src/editor/svgStore.ts`, `src/vector/compose.ts` (wspólne składanie kadru i linie fizyki), `src/vector/svgLayers.ts` (+ test). Zmienione: `hill-editor.html`, `src/editor/main.ts`, `src/editor/guides.ts` (+ test), `src/vector/vectorTab.ts`, `recipe.ts`, `types.ts`, `scene.ts`, `render.ts`, `bake.ts`, `src/game/render/pack/renderer.ts` (wczytuje pliki SVG przed wypiekiem), `src/game/bench.ts` (`runContrastTest`), `src/main.ts`, `vite.config.ts` (`/__pack/svg`), `src/preview/hillRender.ts`. Usunięte: `src/editor/sceneView.ts` (dawna karta „Warstwy”).

## Szczyt najazdu (2026-11-30)

Karta „Wektor”, ramka „Szczyt najazdu” (dotyczy skoczni z generatora, tylko rysunek):
- **na górze**: wieża z budką (domyślnie), sam pomost albo nic;
- **podpory pod najazdem**: można wyłączyć; ściana przy progu zostaje;
- **najazd wychodzi za lewą krawędź**: tor, belka i barierka są przedłużone prosto, z nachyleniem z początku profilu. Nic za nimi nie stoi (pomost i budka znikają).

Pola: `vector.inrunTop`, `inrunSupports`, `inrunToEdge`.

## Warstwy (2026-11-30)

Karta **„9 · Warstwy”** (`editor/layersTab.ts`, model w `vector/layerModel.ts`) przejęła z karty „Wektor” pliki SVG, ich położenie i włączanie warstw. Starsze opisy „Wektor → ręcznie” dotyczą teraz tej karty. Przełącznik Automatyczny / Ręczny został w „Wektor”: w trybie automatycznym pliki i warianty warstw wbudowanych są pomijane, **własne warstwy działają zawsze**.

- **Lista**: u góry warstwa najbliżej widza. Kolejność: strzałki albo przeciąganie wiersza (`vector.order`). Wiersz „— skoczek —” dzieli listę (patrz niżej). Własna paczka warstw PNG zachowuje swoje miejsca.
- **Paralaksa** X / Y (0–2, `vector.parallax`) z przyciskiem „domyślna”. Warstwa „W1 · skocznia” ma ją zablokowaną. Zmiana paralaksy zmienia rozmiar warstwy; obraz z pliku rozciąga się na nowy rozmiar.
- **Własne warstwy** (`vector.extra`): „+ warstwa” staje tuż przed zaznaczoną. „+ słońce” daje gotową poświatę na dalekim planie z powolnym pulsowaniem, zgaszoną w nocy, w pochmurny i mglisty dzień. Słońce świeci w trybie rozjaśniania i nie zmienia koloru ze stylem.
- **Warianty** (`vector.variants`): inny plik dla pory roku, warunków lub obu, albo ukrycie warstwy. Wygrywa: pora roku z warunkami → sama pora roku → same warunki → obraz domyślny. „Kolory jak w pliku” wyłącza przeliczanie kolorów przez regułę warunków (domyślnie włączone, gdy wariant ma warunki). Pora roku w wariancie wyłącza letni automat zieleni dla tego pliku. Dawne `summerFiles` wczytują się jako warianty „Lato”. Położenie i skala są wspólne dla wszystkich plików warstwy. Warstwy świateł (opis w „Światła”) nie mają wariantów (mają wybór warunków świecenia).
- Nazwy plików: `<skocznia>-<warstwa>.svg`, wariant `…-<pora>-<warunki>.svg`, dalsze klatki `…-k2.svg`, `…-k3.svg`.

### Warstwy przed skoczkiem (2026-12-01)

- Wiersz **„— skoczek —”** na liście: warstwy nad nim są rysowane po skoczku i go zasłaniają. Przesuwa się jak każdy wiersz (przeciąganie, strzałki) albo przeciąga się warstwę nad niego. **Domyślnie wszystkie warstwy są pod nim**, więc obraz bez zmian.
- Przed skoczkiem mogą stać **własne warstwy** (także kibice), **warstwy świateł** i wbudowany **„Przedni plan”**. Skocznia, bandy i tło zostają za nim (próba przesunięcia kończy się komunikatem).
- **Śnieg** pada w tym samym miejscu kolejności co dotąd, więc warstwy z przodu zasłaniają też płatki. Linie strefy lądowania i flaga rekordu też są pod nimi.
- Warstwy po dwóch stronach skoczka nigdy nie trafiają do jednej bitmapy.
- **Skok testowy** ma osobny od kontrastu raport **„Zasłanianie skoczka”**: w locie i przy lądowaniu (przyziemienie i 1,5 s wybiegu) średni i największy zasłonięty procent skoczka oraz liczba klatek zasłoniętych w co najmniej 25%. Ostrzeżenie, gdy takich klatek jest w którejś części ponad 10% albo gdy w którejś klatce zasłonięte jest co najmniej 50%. Warstwy świateł („screen”) tylko rozjaśniają i nie są liczone, także gdy rozjaśniają mocno. Pomiar kontrastu bez zmian: porównuje skoczka z tym, co jest **za** nim.
- Zapis: `vector.ahead` (liczba warstw z góry listy przed skoczkiem; brak = żadna). Kod: `vector/layerModel.ts`, `game/render/jumper/coverage.ts`.

### Animacja

- **Animowany SVG** (SMIL i animacje CSS) rozpoznaje się sam. Gra próbkuje jedną pętlę (domyślnie 12 klatek na sekundę, najwyżej 96 klatek na plik) jako kopie pliku z przesuniętym czasem (`vector/anim/svgTime.ts`); opóźnienia poszczególnych elementów zostają. Długość pętli to wspólna wielokrotność czasów z pliku (do 12 s), można ją wpisać ręcznie.
- **Nie działa**: JavaScript (taki plik jest odrzucany), start od kliknięcia lub od końca innej animacji, czasy w `var()`. Edytor to wypisuje pod plikiem.
- **Klatki z plików**: „+ dalsze klatki z plików” (kilka naraz, kolejność według nazw). Plik domyślny jest klatką 1.
- **Ruch całej warstwy** (`vector.motion`): przesuw w pętli (zapętla się na szerokości warstwy, więc brzegi obrazu muszą do siebie pasować), kołysanie, falowanie, pulsowanie, miganie. Gotowe: „chmury płyną”, „mgła płynie”, „kibice falują” (faluje cała warstwa, więc kibiców lepiej dać na osobną).
- Wypiek (`vector/bake.ts`): nieruchoma część raz, zmieniające się prostokąty raz na klatkę; limit 192 MB klatek na warstwę, powyżej gra bierze co drugą (trzecią…) klatkę i pisze o tym w uwagach. Warstwa z ruchem lub animacją jest osobną bitmapą. Koszt: „zmierz wypiek” w karcie „Warstwy”.
- Czas animacji to zegar ekranu (render), symulacja go nie widzi.
- Sprawdzone tylko w przeglądarce wbudowanej (Chromium), na prostych plikach testowych.

## Kibice (2026-12-01)

Karta „9 · Warstwy” → **„+ kibice”**: warstwa kibiców przypięta do warstwy trybun. Staje tuż przed nią. Domyślnie trybunami jest „Teren za skocznią”; gdy zaznaczona jest **własna** warstwa z plikiem, kibice przypinają się do niej (można zmienić polem „warstwa trybun”).

**Co potrzebne od trybun:** obraz z **pustymi** trybunami. Rysunek z wrysowanymi ludźmi zostanie pod kibicami. **Barierka, która ma zasłaniać nogi, musi być osobną warstwą nad kibicami.** (Plik `k120-stadium.svg` ma dziś wrysowanych widzów i barierkę w jednym rysunku.)

- **Przypięcie do obrazu:** miejsca i wielkości są zapisane jako części obrazu trybun, więc przesunięcie i skala obrazu („położenie i skala”) zabierają kibiców ze sobą. Paralaksa i ruch warstwy są takie jak trybun. Ukrycie trybun (wyłączenie albo wariant bez pliku) ukrywa też kibiców.
- **Miejsca:** „pole (rzędy)” to czworokąt z liczbą rzędów (pasuje do trapezowych trybun): rogi to punkty, w których stoją stopy, górna krawędź to najdalszy rząd. „Linia” to jeden rząd. W podglądzie przeciąga się rogi albo całe miejsce. Dla każdego: wysokość figury i odstęp (px warstwy), nierówność, a dla pola także „najdalszy rząd, %” (mniejsze i gęściej).
- **Frekwencja:** to samo pole `attendance`, które czyta dźwięk (puste / mało ludzi / pełne; ustawia się je też tutaj). Brak = puste trybuny, jak dotąd. Dla obrazu „mało” to domyślnie 35%, „pełne” 100% miejsc (do zmiany osobno dla każdej warstwy kibiców). Każde miejsce ma stały próg, więc pełniejsza trybuna **tylko dosadza** nowych. „W podglądzie tej karty” pokazuje każdy poziom bez zmiany skoczni; skok testowy ma to w „Dźwięk w skoku testowym → trybuny” (`?stands=`).
- **Figury:** wbudowane (6 zimowych i 6 letnich, każda z rękami w dole i w górze) działają bez plików; porą roku zmienia je styl. Własne **zestawy** wybiera się jak warianty warstw: pora roku z warunkami → pora roku → warunki → zestaw bez warunków → wbudowane. Jeden SVG = jedna osoba, stopy na dolnej krawędzi viewBox, pośrodku; cała wysokość viewBox to „wysokość figury”. Drugi plik (ręce w górze) w tych samych jednostkach, może być wyższy i szerszy; bez niego figura skacze w tej samej pozie. Figury mieszają się same, zawsze tak samo. Style oświetlenia przeliczają ich kolory jak innych plików. Animacja wewnątrz pliku figury nie gra. Pliki: `<skocznia>-<warstwa>-<zestaw>-<numer>.svg` i `…-up.svg`.
- Ograniczenia: najwyżej 4000 miejsc na warstwę; „Zapisz warstwy SVG” nie zawiera kibiców.

### Ruch kibiców

- **W czasie skoku** (ten ruch trwa cały czas, z przerwą na reakcję): stoją (domyślnie), fala wzdłuż trybuny, skaczą rzędami, co druga osoba, pojedynczy losowo. Ustawienia: wysokość podskoku (% figury) i długość rundy.
- **Reakcja po lądowaniu** (domyślnie włączona): na tym samym sygnale, na którym zaczyna się dźwięk trybun (0,55 s po lądowaniu, 0,3 s po upadku), także gdy dźwięk jest wyciszony. Słaby skok: skacze ok. 1/3 grup, nisko; dobry: ok. 3/4; bardzo dobry i rekord: wszyscy, wyżej i dłużej; upadek: ruch ustaje, trybuna na chwilę „przysiada”, ręce w dole. Nowy skok kończy reakcję. Przyciski „pokaż w podglądzie” pozwalają ją obejrzeć w edytorze.
- **Jak to się rysuje:** trybuna nie jest wypiekana klatka po klatce. Każdy rząd jest pocięty na odcinki (najwyżej 8, co najmniej 4 miejsca), każdy na dwie połówki „co druga osoba”; każda grupa jest wypieczona raz z rękami w dole i raz w górze, a gra tylko ją podnosi i podmienia, rząd po rzędzie. W rzędzie sąsiedzi z dwóch połówek mogą zasłaniać się w innej kolejności niż w nieruchomym obrazie. „Pojedynczy, losowo” to w praktyce małe grupki (do kilku osób co drugie miejsce) w różnych chwilach.
- Kibice, którzy **stoją i nie reagują**, są zwykłą nieruchomą warstwą.
- Czas ruchu to zegar ekranu (jak w animacjach warstw); w pauzie kibice ruszają się dalej. Symulacja go nie widzi.

### Koszt (K120, N = 5, bufor 1600×1000, 654 kibiców: 2 pola po 8 rzędów i linia)

Pomiar w ukrytej karcie przeglądarki wbudowanej, z odczytem piksela po każdej klatce, kamera na trybunach, po 2 serie 60 klatek.

| | bez kibiców | stoją, bez reakcji | fala | radość (rekord) |
|---|---|---|---|---|
| pamięć bitmap | 123,4 MB | 123,4 MB | 174,4 MB | 174,4 MB |
| z tego grupy kibiców (244 grupy) | – | – | 6,0 MB | 6,0 MB |
| klatka, mediana (dwie serie) | 12,3 / 20,6 ms | 20,1 / 21,5 ms | 15,0 / 14,6 ms | 14,9 / 14,7 ms |
| wypiek | 130 – 290 ms | 110 – 260 ms | 330 ms | 330 ms |

- **Czas klatki** w tym środowisku waha się bardziej (12 – 21 ms bez kibiców), niż różni się między wariantami, więc pomiar nie pokazuje wyraźnego kosztu ruchu; wcześniejsza seria dała +5 ms. To nie jest pomiar na widocznym ekranie: warto sprawdzić „benchmarkiem” i licznikiem fps.
- **Pamięć:** same grupy są tanie (6 MB). Około 45 MB bierze się z tego, że ruszająca się warstwa jest osobną bitmapą i leżąc **w środku świata** (między trybunami a skocznią) rozcina bitmapę świata, jak warstwa świateł. Ta sama warstwa przeniesiona **na wierzch** (za skoczkiem): **129,5 MB** zamiast 174,4. Warto to zrobić, gdy nic z warstw wyżej nie ma zasłaniać kibiców. Cieńsze kafle (256 px) nic nie dały (173 MB).

Kod: `vector/crowd/` (`model.ts` miejsca i zestawy, `figures.ts` figury wbudowane, `scene.ts` wstawianie do sceny, `anim.ts` grupy i ruch), `vector/bake.ts`, `editor/crowdBox.ts`. Zapis: `vector.extra[].crowd`.

## Kamera, barierki, odległości i podbudowa (2026-11-30)

**Kamera** trzyma skoczka na 35% szerokości i **40% wysokości** kadru (było 55%), przez cały skok, więc dół ekranu jest wolny pod HUD. Jedna reguła dla gry, podglądów edytora i zasięgu wypieku terenu: `CAMERA_AT` w `vector/frame.ts`. Kamera nadal nie wychodzi poza płótno: na górze najazdu skoczek jest wyżej, a na wybiegu, gdzie rysunek się kończy, niżej.

Wszystko poniżej: karta „Wektor” (`vector/structureBox.ts`), dotyczy skoczni z generatora (własny SVG warstwy `hill` zastępuje całość). Domyślnie rysunek jest jak dotąd.

**Barierki**, osobno najazd i zeskok:
- typ: metalowa, drewniana, siatka bezpieczeństwa, kolorowe panele, osłona z pleksi, brak;
- siatka i pleksi: własny kolor i krycie 5–100% (domyślnie siatka pomarańczowa 100%, pleksi błękitna 34%; słupki zostają). Zapis: `vector.railLooks.<inrun|landing> = { color, opacity }`; zmiana typu barierki je czyści;
- odcinek: „bliższy” i „dalszy koniec” w metrach w linii prostej od progu (na zeskoku to te same metry co długość skoku), oraz wysokość w metrach. Zapis: `vector.railSpans.<inrun|landing> = { from, to, height }`, tylko ustawione wartości;
- lampy na najeździe nie zależą od odcinka; tablica na słupku podnosi się nad wyższą barierkę.

**Odległości na zeskoku**: tabliczki i linie wybiera się osobno, mogą być razem.
- tabliczki (`vector.boards`, `vector.boardStyle`): na słupku (domyślnie), niska w śniegu, płaska plakietka na boku zeskoku;
- linie na śniegu (`vector.marks`): brak (domyślnie), krótkie kreski, przez cały biały pas; liczby przy liniach (`vector.markNumbers`) do włączenia, przy plakietkach pomijane. Płaska plakietka schodzi pod krótką kreskę, gdy pas jest dość głęboki;
- odległości te same dla tabliczek i linii; K czerwone, HS pomarańczowe;
- **linia strefy** (`vector.zoneStyle`): ciągła (domyślnie) albo kreski co 5 m (poniżej K60 co 2,5 m) od P do HS, z P, K i HS zawsze wśród nich; kolory SJ3 238 do K i 239 od K. Rysuje ją gra (`slopeOverlay.ts`), więc nie widać jej w podglądach edytora; przełącznik „linie strefy” w F1 wyłącza oba style.

**Wzór na buli** (`vector.knoll`, `vector/hill2/knoll.ts`, `vector/knollBox.ts`): do 6 wzorów z małych punktów na białym boku zeskoku.
- Wzór to siatka (4–96 kolumn × 2–40 wierszy) z kropką albo bez w każdym polu. Wiersze idą wzdłuż stoku, kolumny prostopadle do niego.
- Ustawienia: miejsce (m od progu, środek wzoru), długość w metrach, położenie w głębi pasa, wielkość kropki, kolor. Gdy pas jest za płytki, wzór rysuje się w całości, tylko mniejszy (panel o tym pisze).
- Edytor siatki: kliknięcie lub przeciągnięcie maluje, a zaczęte na kropce zmazuje. Gotowe: skoczek w locie, strzałki, pusta siatka.
- „z pliku SVG”: rysunek zamienia się na kropki (liczba kolumn z pola „siatka”, wiersze z proporcji rysunku). Ciemne i kolorowe miejsca dają kropki, białe i puste nie. Plik nie jest zapisywany: w skoczni zostaje sama siatka.
- Latem domyślna zieleń zmienia się w biel; własny kolor zostaje (przelicza go tylko reguła warunków).

**Podbudowa** (`vector.substructure`, `vector/hill2/substructure.ts`): cztery części — belka najazdu, ściana przy progu (i słup betonowy), filary z kratownicą, pas pod zeskokiem.
- `colours.<część>`: główny kolor; jasny i ciemny ton idą za nim. Style oświetlenia liczą się z niego regułą, a w karcie „Kolory” widać go na liście generatora.
- `textures.<część>`: powtarzany kafel SVG `{ file, w, h }` (rozmiar kafla w całych px siatki), przycięty do kształtu części, nad kolorem. Poziomy, nie wygina się wzdłuż stoku. Na cienkich belkach kratownicy zostaje sam kolor.
- `file`: własny SVG zamiast całej podbudowy, na całą warstwę skoczni (przycisk „pobierz szablon SVG” daje to, co rysuje generator). Tor, śnieg, barierki, odległości i szczyt najazdu dalej rysuje generator; plik leży za nimi.
- Pliki: `<skocznia>-substructure.svg`, `<skocznia>-tex-<część>.svg` w `public/assets/svg/hills/`; należą do warstwy `hill`, więc zmieniają kolory ze stylem jak inne pliki ręczne.

## Dźwięk (2026-11-30, H3 etap 5)

Dźwięk tylko słucha gry (`src/audio/director.ts` porównuje stan sesji między klatkami); `src/sim` bez zmian. Wbudowane dźwięki są liczone w kodzie (`src/audio/sounds/`), w grze w osobnym wątku (`synthWorker.ts`).

**Co i kiedy gra:** najazd (głośność, ton i jasność od prędkości), wybicie przy zejściu z progu, lot, lądowanie albo upadek, wybieg (bez upadku), wiatr (płynnie od „cicho” do „wietrznie”: 0,5–4 m/s), opad, tło trybun (ciszej na najeździe i w locie), reakcja trybun 0,55 s po lądowaniu (0,3 s po upadku): upadek → rekord → poniżej 90% K słaby → do połowy drogi K–HS dobry → dalej bardzo dobry. Sygnał startu: skoczek wraca na belkę (przy pierwszym wejściu na belkę cisza, bo przeglądarka włącza dźwięk dopiero po klawiszu lub kliknięciu). Pauza, ukryta karta, benchmark i test kontrastu: cisza. Powtórka skoku z rekordem brzmi jak ten skok. W grze: **M** wycisza, suwak głośności w górnym pasku (zapis w przeglądarce).

**Karta „10 · Dźwięk”:**
- u góry ustawienia skoczni: **trybuny** (`attendance`: puste / mało ludzi / pełne; brak = puste, wtedy bez tła i reakcji; to samo pole ma służyć rysowaniu kibiców), **tor najazdu** (`sound.inrun`; automatycznie: latem letni, zimą lodowy), **opad** (`sound.precip`; automatycznie: śnieg, gdy gra go rysuje). Zeskok: zimą śnieg, latem igelit;
- przełącznik **wszystkie skocznie** (`public/sounds/sounds.json`, przycisk „zapisz dźwięki wspólne”) albo **tylko ta skocznia** (`sound.slots` w pliku skoczni, „zapisz skocznię”);
- 23 gniazda: A, B, cisza albo własny plik; głośność 0–200%; odsłuch; warianty z warunkiem pora roku i/lub warunki (wygrywa: oba → pora roku → warunki → bez wariantu);
- pierwszeństwo: skocznia → plik wspólny → wybór domyślny w kodzie (`DEFAULT_SLOTS` w `settings.ts`, wybór użytkownika ze strony próbek);
- własne pliki: wav / ogg / mp3 do 4 MB w `public/sounds/files/` (zajęta nazwa dostaje numer), z polem „autor i licencja” (docs/14). O pętli decyduje gniazdo: ciągłe grają plik w kółko (bez wygładzania szwu), pozostałe raz. Pliku, którego nie da się odczytać, nie słychać.

**Skok testowy** ma sekcję „Dźwięk w skoku testowym” (trybuny, tor, opad, tylko na próbę; w adresie gry `?stands= &track= &precip=`). Niezapisane dźwięki wspólne skok testowy bierze ze szkicu w przeglądarce.


**Ograniczenia:** deszcz słychać, ale gra go jeszcze nie rysuje; muzyki nie ma.

## Za skocznią (2026-12-07)

Karta **„7 · Za skocznią”** (dalsze karty przesunięte o jeden: 8 Inne warstwy … 12 Podgląd i skok testowy). To ta sama klasa co
„Inne warstwy” (`editor/layersTab.ts` w trybie `arena`, panel w `editor/arenaBox.ts`), więc podgląd, kamera, styl, przeciąganie
sprite'ów i skalowanie rogiem działają tak samo. Strefę układa się ze sprite'ów generatora (`generatory_pasm/`), bez ręcznego eksportu.

- **Wygląd** (`vector.poly`: paleta zimą „Zimowy dzień” albo „Fiord”, kierunek światła, ziarno, śnieg). Latem sprite'y mają zawsze
  paletę „Lato”. „Przerysuj wszystkie sprite'y” rysuje ułożone sprite'y od nowa (po zmianie wyglądu albo poprawkach w generatorze);
  każdy zostaje w swoim miejscu i skali. Poprawki z generatora V2 (ta sama przeglądarka) są brane.
- **Układ startowy** (`vector/arena.ts`): „Za skocznią: miasteczko” (paralaksa 0,55 / 0,4, tuż za zboczami, a bez nich za górami
  albo lasem), „tył” (1 / 1, przed terenem pod skocznią) z warstwą świateł, „trybuny” i „kibice” na nich. Wyłącza wbudowany
  „Teren za skocznią”. Warstwy strefy mają `extra[].zone = 'arena'`; lista karty pokazuje tylko je (kolejność zmienia się w „Inne warstwy”).
- **Biblioteka**: rodzaj, wariant, miniatury kształtów w palecie skoczni. Klik wstawia sprite na zaznaczoną warstwę, na środek
  kadru (dalsze warstwy w skali 40%, bliskie 60%). **Zaznaczony sprite**: położenie, skala (stoi w miejscu na dolnej krawędzi),
  ▲▼, „inny wariant”, „inny kształt”, duplikuj, usuń.
- **Przepis sprite'a** (`vector.sprites[]`): poza `file, x, y, w, h` także `gen` (rodzaj, kształt, wariant), `alt` (plik dla pory
  roku i/lub warunków; ta sama reguła co warianty warstw), `seats` (bloki miejsc w częściach prostokąta sprite'a), `front`
  (plik barierki) i `lamps` (lampy `[u, v, r]`). Warstwa, której sprite'y mają letni `alt`, nie dostaje latem automatu zieleni.
- **Reflektory**: każda lampa sprite'a z `lamps` świeci w warstwie świateł, której `lightsFor` wskazuje warstwę sprite'a
  (`vector/spriteStyle.ts`, zmierzch i noc). Światła liczy się ze sprite'ów, więc idą za przeciąganiem; warstwa świateł ma
  paralaksę swojej warstwy. „+ światła tej warstwy” dodaje taką warstwę do dowolnej warstwy strefy.
- **Kibice na trybunach z generatora**: pole „także na trybunach z generatora sprite'ów” (`crowd.fromSprites`, włączone w układzie
  startowym). Miejsca podaje sama trybuna; przesunięcie i skala trybuny zabierają ludzi. Wszyscy kibice tych trybun mają jedną
  wielkość (tę z pierwszej trybuny na warstwie), we wszystkich rzędach, więc trybuny w jednej linii mają równych ludzi niezależnie od skali;
  większa trybuna ma więcej miejsc. Id bloków są stałe (id sprite'a × 100 + blok), więc frekwencja tylko dosadza. Barierka trybuny
  (`front`) rysuje się w osobnej, nieruchomej warstwie tuż nad kibicami.
- **Figury wbudowane bez nóg** (od 2026-12-07): sam tułów z głową, więc w ruchu skaczą tułowia i głowy. Wysokość miejsca dalej
  oznacza całą osobę (`FigurePicture.person`), więc ludzie mają ten sam rozmiar co wcześniej; dół figury (pas) stoi w miejscu stóp.
- **Stare warstwy**: nowa skocznia (`newHillVector`) startuje bez planów, które zastępują generatory (góry, mgły, dolina, las, teren
  pod skocznią, teren za skocznią, przedni plan, choinki przedniego planu). W starej skoczni robi to przycisk „wyłącz stare warstwy”
  w „8 · Inne warstwy” (wyłącza, nie kasuje). Uwaga: skocznia bez zboczy nie ma wtedy terenu pod skocznią.

Kod: `editor/arenaBox.ts`, `editor/polyLibrary.ts`, `vector/arena.ts`, `vector/spriteStyle.ts`, `vector/crowd/scene.ts`; testy w `vector/arena.test.ts`.

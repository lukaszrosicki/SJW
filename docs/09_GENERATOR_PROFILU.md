# 09 — Generator profilu skoczni (krok A planu Modern)

> Dwa generatory w jednej zakładce edytora **Generator**:
> - **klasyczny (SJ3) — domyślny** (A2, 2026-11-24, §6): kształt oryginałów SJ3 z kilku parametrów, wystarczy K. Kod: `src/sim/hillgen/classicProfile.ts`, `classicMeasure.ts` (pomiar oryginałów), `classicPresets.ts`, test `classicProfile.test.ts`;
> - **FIS — zaawansowany** (§3–§5): norma FIS 2018. Kod: `src/editor/fisProfile.ts`, `fisPresets.ts`, test `fisProfile.test.ts`.
>
> Wspólne: `src/sim/hillgen/profileGeom.ts` (zapis SVG), `src/editor/fisTab.ts` (zakładka), skala siatki z K w `src/sim/hill/scale.ts` (D1, §6.1). Wzory fizyki (`src/sim`) bez zmian.

**Dlaczego klasyczny jest domyślny (decyzja użytkownika 2026-11-24):** profile FIS są „okropne do gry” — bula FIS biegnie tuż pod torem lotu, więc lot jest niski; poza tym za dużo zmiennych. Generator ma tworzyć profile w stylu SJ3 (wyraźny uskok, stroma bula) z prostymi parametrami: K, a opcjonalnie HS, długość buli, kąt stoku, miejsce mocnego wypłaszczenia, wybieg, uskok, stół, rozbieg.

## 1. Jak używać

1. `npm run dev` → `hill-editor.html` → zakładka **Generator**; pole „generator”: **Klasyczny (SJ3)** (domyślnie) albo **FIS (zaawansowany)**.
2. Wybierz preset albo wpisz parametry (w trybie klasycznym wystarczy K). Każde pole z „auto” bierze wartość z median SJ3 (`SJ3`, tryb klasyczny), ze wzoru normy (`norma`), z szacunku (`szac.`) albo wylicza się z innych (`wylicz.`); odznaczenie „auto” albo wpisanie liczby robi z niego wejście. Podgląd profilu (fizyka Classic: pasek ryzyka, P/K/HS) i oznaczenia generatora (belki, A/B, E1/E2, U, koniec wybiegu) odświeżają się na żywo. Pod parametrami: wynik (h, n, h/n, odległości P/K/HS, kąty, łuki, zU, wybieg, rozbieg, belki) i sprawdzenie z normą.
3. **Użyj w edytorze →**: profil staje się skocznią w edytorze (id = nazwa w slug, `pk` z reguły skali, K/HS/P z generatora, start skoczka 10 jednostek za początkiem rozbiegu jak w SJ3 (klasyczny) albo na środkowej belce (FIS), wszystkie linie pomocnicze wpisane do SVG, przepis w polu `recipe`) i **od razu dostraja plsave / vxfinal** (`tuneHill`, idealny skok w K; dla K < 60 szuka vxfinal od 30).
4. Sekcja 8 „zapisz skocznię”: zapisuje `profiles/<id>.svg` i `public/hills/pack/<id>.json` (+ wpis w `index.json`). Gra: `index.html?gfx=pack&hill=pack-<id>`.
5. Ponowne otwarcie zapisanej skoczni: zakładka Generator sama wczytuje przepis i tryb (albo przycisk „wczytaj przepis otwartej skoczni”). Ponowne „użyj” z tą samą nazwą zachowuje plsave / vxfinal i warstwy PNG.

## 2. Wyjście

- **SVG** w formacie H1/H2 (`profilePack.ts`), 1 px płótna = 1 jednostka siatki = `metersPerUnitForK(K)` m (§6.1; atrybut `data-m-per-unit`): najazd `#0000FF` (od szczytu: platforma / przedłużenie / ucięcie, prosta γ, łuk E1–E2, stół — domyślnie poziome wypłaszczenie jak w SJ3, §5), czerwona pionowa kreska `#FF0000` w krawędzi progu (górny koniec = krawędź, długość s + 8 px), czarny zeskok i wybieg `#000000` od kolumny krawędź + 1 (fizyka bierze kolumnę uskoku jako krawędź + 1). Na końcu wybiegu linia biegnie poziomo do końca płótna. Marginesy płótna 40 px. Krawędź leży na całym pikselu.
- Grupa `gen-marks` (kolor `#B070FF`, nie jest ani niebieska, ani czerwona, ani czarna, więc import ją pomija; id `mark-*` nie mogą zawierać słów, po których import rozpoznaje linie, np. „outrun”, „edge”, „inrun”): kreski i podpisy P, K, HS; klasyczny: koniec buli, wypłaszczenie, wybieg, E1, E2, start; FIS: U, E1, E2, A (najwyższa belka), B (najniższa), wszystkie belki.
- Linie pomocnicze (`snow`, `snow-split`, `base-hill`, `base-ramp`, `bands`, `trees`, `stands`, `fence`, plus linie wariantów konstrukcji) liczone przez `guides.ts` z domyślnymi parametrami i wpisane przy „użyj”; dalej edytuje się je w zakładce Linie.
- **Przepis** w JSON skoczni: `"recipe": { "kind": "classic-profile" | "fis-profile", "version": 2, "params": { … } }` (`PackRecipe` w `src/vector/packLayers.ts`; gra go ignoruje). `params` to `ClassicParams` albo `FisParams`: wszystkie wartości w metrach i stopniach, `null` = auto. Ten sam przepis zawsze daje ten sam SVG (test).

## 3. Geometria i wzory

Układ: x w prawo, y w dół, początek w krawędzi progu T (jak `HillDefinition.profile`). Kąt nachylenia > 0 = w dół.

**Źródło:** FIS, *Jumping Hills – Construction Norm 2018. Implementing Provisions for Art. 411 of the ICR Ski Jumping*, H.-H. Gasser, wydanie listopad 2018 (PDF: `assets.fis-ski.com/f/252177/5ba64e29f2/construction-norm-2018-2.pdf`). Norma 2018 nie podaje już pełnych wyprowadzeń (są w płatnym programie JUMP-3.5): to, czego brakuje (symulacja lotu, kąt β z „równoważnej wysokości lądowania”, położenie L), zastąpiłem szacunkami opisanymi niżej. Wydania 2012 z pełnymi wzorami nie udało się pobrać (link FIS nie działa).

| Element | Wzór / zasada | Źródło |
|---|---|---|
| odległość punktu | w = 1,005 · \|T–X\| (cięciwa) | norma §6.4 |
| HS | HS = w / 0,9 (domyślnie wejście; uwaga, gdy różni się o > 1,5 m) | §6.4 |
| h/n | w/800 + 0,400 ≤ h/n ≤ w/1000 + 0,480; auto = środek pasma (dla w > 145 pasmo przy w = 145) | §4.2 (pasmo dla K 20–130) |
| K | n = (w/1,005)/√(1 + (h/n)²), h = (h/n)·n; albo h i n wprost z certyfikatu | §2, §6.4 |
| α (stół) | α = w/30 + 7,4, dopuszczalne ±0,5° (dla w > 145: wartość przy 145) | §4.1 |
| γ (rozbieg) | ≤ 37°, zalecane ≤ 35°; ≥ 30° dla w ≥ 90, ≥ 25° dla w < 90, ≤ 32° dla w < 30; auto 35° (30° dla w < 30) | §6.4 |
| βP | βP = β + 0,5·α − 2,5, najwyżej 37° | §6.4 |
| β0 | β0 = βP / 6 | §6.4 |
| bula T–P | parabola 3. stopnia od podstawy progu (0, s) z kątem β0 do P z kątem βP | §4.2 |
| zeskok P–L | łuk kołowy rL (pole rL) albo dwa łuki P–K (βP → β) i K–L (β → βL) jak w starszych certyfikatach (Ruka: rL „/”); l1, l2 dobierane tak, by odległość P i L = P i HS, albo podane wprost | §4.2 |
| łuk L–U | od βL do 0° w U, promień r2L przy L i r2 przy U (krzywizna liniowa w długości łuku — krzywa z dowolnymi promieniami na końcach, przybliżenie „paraboli” normy); r2L auto = rL (lub promień łuku K–L), a gdy zU > 88 m przy w < 166, r2L maleje, aż zU = 88 m | §4.2, §6.4 |
| wybieg | za U płaszczyzna pod kątem δ (> 0 w dół, < 0 pod górę), długość a od U; a auto wg kroków normy: 1 s z hamowaniem 0,003·v², potem 4,8 m/s² ± g·sin δ do 18 m/s, +20 m, a ≥ 45 m | §6.4 |
| rozbieg | prosta γ → łuk przejściowy E1–E2 z promieniem r1 w E2 („klotoidopodobny”) → stół. **Domyślnie stół poziomy SJ3** (łuk schodzi do 0°, potem „wypłaszczenie” m płasko do krawędzi, §5); opcja „stół FIS”: t m pod kątem α | §4.1 (stół FIS) |
| r1 auto | siła odśrodkowa w E2 ≤ 70% ciężaru ⇒ r1 ≥ v0²/(0,7 g); auto = 1,1 · v0²/(0,7 g) | §6.3 |
| belki | różnica wysokości dwóch belek ≤ 0,40 m; auto odstęp = 0,35 m / sin γ; liczba = ⌊es / odstęp⌋ + 1 | §4.1 |

**Łuk przejściowy E1–E2 (własny kształt):** krzywizna κ(u) = (1/r1)·(1 − u/Lc)^q, u liczone od E2 wstecz. q = 0 to okrąg (Lc = r1·(γ − α)), q = 1 to klotoida (krzywizna od 0 w E1, Lc = 2·r1·(γ − α)). Auto: największe q ∈ [0, 1] (co 0,05), przy którym najniższa belka B leży jeszcze na prostej (e − es ≥ t + Lc). Ruka (e 98,83, es 31,68, r1 103): q = 0,35.

**Wybieg pod górę (własny dodatek):** między U (0°) a płaszczyzną δ łuk o promieniu r2, żeby nie było załamania; jego długość wlicza się do a.

### Szacunki (nie z normy — do poprawy, gdy będą lepsze dane)

| Wartość | Szacunek | Skąd |
|---|---|---|
| v0 | 4,4 · w^0,36 m/s | Ruka 24,7 m/s przy w 120, Planica ≈ 29,4 m/s przy w 200 |
| β (przy K) | min(35,5°, 30° + w/25); mamuty (w ≥ 166) 33,5° | Ruka 36,9°, Planica 33,2°, małe skocznie ok. 31° |
| βL | z łuku K–L o promieniu 0,45 · v0² | Ruka: łuk K–L 274 m przy v0 24,7 |
| P | 0,75 · w | Ruka 90 / 120 |
| s | 0,03 · w, w granicach 1–3,5 m | Ruka 3,5 m; minimum 1 m, bo gra wykrywa próg tylko przy uskoku > 3 px (0,75 m) |
| t | 0,25 · v0 | docs/03 K5 (Ruka 6,75 m ≈ 0,27·v0) |
| e, es | e = max(0,65 · w + 21, (stół + r1·(γ − kąt stołu)) / 0,7 + 1), es = 0,3 · e — drugi wyraz pilnuje, by najniższa belka leżała na prostej | Ruka 98,83 / 31,68 |
| wypłaszczenie | 8,45 m (mediana 20 oryginałów SJ3) | pomiar, §5 |
| r2 | 0,22 · v0² | Ruka 135 m |
| prędkość w U (do a) | ≈ v0 | norma liczy ją symulacją |

## 4. Presety (`fisPresets.ts`)

| Preset | Źródło |
|---|---|
| **Ruka (Kuusamo) HS142** | Certyfikat FIS nr 61/FIN 1, 10.11.2022 (skan ze `skisprungschanzen.com`): HS 142, h/n 0,575, v0 24,70 m/s, e 98,83, es 31,68 (57 belek po 55–59 cm), t 6,75, γ 35°, α 10,8°, r1 103, h 59,25, n 103,05, s 3,50, l1 30, l2 22, a 80 „sloping up”, βP 38°, β 36,9°, βL 32,3°, rL „/”, r2 135, zU 92,19, P 90, K 120, L 142. **Szacunki:** r2L 130 m (dobrane, by zU = 92,19 m), kąt wybiegu −3°. Wynik generatora: zU 92,1 m, P 89,7, HS 141,5 m (wzór 1,005 × cięciwa vs zaokrąglone wartości certyfikatu). Ruka nie spełnia dzisiejszej normy (βP 38° > 37°, α 10,8° < 10,9°, zU > 88 m) — generator to pokazuje. |
| **Planica (Letalnica) HS240** | Wikipedia (sekcja parametrów, wg certyfikatu 2020; nie sprawdzone z oryginałem certyfikatu): K200, HS240, rozbieg 133,8 m, γ 35,1°, t 8 m, α 11,5°, s 2,93 m, kąt lądowania 33,2° (jako β). Reszta z normy i szacunków; h/n 0,55 (szacunek: przy środku pasma bula wychodzi niewypukła). Norma 2018 nie obejmuje mamutów (§1) — wartości auto są ekstrapolacją. |
| **K90 HS100** | Wszystko z normy i szacunków (skocznia normalna). |
| **K120 HS134 pod górę** | Przykład wybiegu pod górę (−6°, 70 m) jak Wisła czy Innsbruck; bez danych z certyfikatu. |
| **K30 HS33**, **K15 HS17** | Norma i szacunki; małe skocznie (γ 32° / 30°, s = 1 m). |

## 5. Stół: poziomy jak w SJ3 (domyślnie) albo FIS pod kątem α

**Decyzja użytkownika (2026-11-23):** w oryginalnych skoczniach FIS próg opada pod kątem 10–11°, a w SJ3 przed krawędzią jest **poziome wypłaszczenie** (krótkie jak w Chamonix, bardzo długie jak w Lillehammer). Ze względu na arkadowość gry **tak ma zostać** — inaczej gracze nie dadzą rady z wybiciem. Dlatego generator domyślnie (`tableFlat: true`) rysuje łuk r1 aż do 0°, a potem poziomy odcinek o długości `flatLen` do krawędzi. Stół FIS (t pod kątem α) jest opcją (`tableFlat: false`, w zakładce „stół: pod kątem α”), domyślnie wyłączoną. α z normy liczy się wtedy tylko do wzoru na βP. Fizyka Modern (krok F) ma działać na tych samych profilach, więc też zakłada stół poziomy.

**Pomiar w oryginałach** (`public/hills/*.json`, profil w metrach; długość odcinka z y = const tuż przed krawędzią; test w `fisProfile.test.ts` pilnuje liczb z `SJ3_FLAT_M`): Otepää 6,7 m · Garmisch 6,9 · Hakuba 7,0 · **Chamonix 7,2** · Innsbruck 7,4 · Holmenkollen 7,4 · Lahti 7,8 · Pine Mountain 7,8 · Sapporo 7,9 · Ramsau 8,1 · Falun 8,8 · Zakopane 8,9 · Planica 9,0 · Kuopio 9,1 · Bischofshofen 9,3 · Engelberg 9,4 · Harrachov 9,5 · Oberstdorf 9,8 · Vikersund 10,3 · **Lillehammer 11,9 m**. Mediana 8,45 m (= auto). W SJ3 rozbieg wchodzi w wypłaszczenie z ok. 7–15° ostrym załamaniem; generator robi to łukiem r1 (bez załamania). W siatce gry (pk = 1) 1 m = 4 kolumny, więc 7,2 m = 29 px, 11,9 m = 48 px (w oryginałach przy pk 0,87–0,90: 33 i 53 px).

Presety: Ruka 9,1 (jak Kuopio), Planica 9,0 (Planica SJ3), K90 7,2 (Chamonix), K120 pod górę 11,9 (Lillehammer), K30 i K15 6,7 (Otepää, najkrótsze w SJ3).

**Stół FIS (opcja) a fizyka Classic** — bez żadnej zmiany wzorów (docs/01 §1, §3):
- `slope()` (MakiKulma) jest wymuszone na 0 w kolumnach `KeulaX−14 … KeulaX`, więc ostatnie ~14 px stołu (3,5 m przy pk 1) liczy się jak poziome niezależnie od α; wcześniejsze kolumny stołu dają mały dodatni indeks (wpływa tylko na grafikę nart na rozbiegu);
- na rozbiegu `posY = ground(x)`, a prędkość rośnie `×1,016` do `maxSpeed` niezależnie od nachylenia — α nie zmienia prędkości;
- lot zaczyna się bez prędkości pionowej „od stołu” (tylko impuls wybicia), więc kierunek wyjścia z progu nie zależy od α;
- α zmienia więc geometrię (wysokość krawędzi względem buli i rozbiegu) oraz wygląd (narty rysowane płasko na ostatnich 14 px pochylonego stołu). Wykrywanie progu (uskok > 3 px) działa w obu wariantach.

## 6. Generator klasyczny (SJ3) — domyślny

### 6.1 Skala siatki z K (zmienia D1)
**m na jednostkę siatki = 0,25 dla K ≥ 120, a poniżej 0,25 · (K/120)^0,4**, `pk = 4 · m/jedn.` (reguła z 2026-11-26, `src/sim/hill/scale.ts`, pk zaokrąglone do 4 miejsc). K15 → 0,109 · K40 → 0,161 · K90 → 0,223 · K120/K185/K240 → 0,25 m/jedn. Poprzednia reguła (2026-11-24) to 0,2226·(K/120)^0,4 i pasowała do 20 oryginałów w 7%; nowa różni się od oryginałów nawet o 16% (Zakopane), więc test sprawdza już tylko 17%. Oba generatory zapisują profil w tej skali. Wyjątek: odtworzenia oryginałów mają skalę oryginału (`mPerUnit` w przepisie). **Skutek dla Classic:** na dużych skoczniach te same metry to mniej pikseli, więc strojenie wypada inaczej (K120 vxfinal 141,3 → 131,3), a liczby w §6.5–6.6 pochodzą sprzed zmiany. Test „z samego K” dla Pine Mountain dopuszcza teraz RMS 7 m (było 6,5). **Znany błąd (poza tym krokiem):** korekta `plsave` w `tuneHill` idzie w złą stronę, jeśli po bisekcji średnia mija K o > 0,5 m (K120 przy 10 ziarnach: 145 m). Przy 20 ziarnach, jak w edytorze, nie występuje.

### 6.2 Pomiar oryginałów (`classicMeasure.ts`, mediany 20 skoczni)
Profil w metrach z `public/hills/*.json`, nachylenie z cięciwy ±1,5 m (oryginały to schodki pikseli).

| Wielkość | Definicja | Mediana | Rozrzut | Jednostka w generatorze |
|---|---|---|---|---|
| kąt stoku | mediana nachylenia stromej części (≥ 90% maks.) | 36,0° | 33,0 (Pine Mountain) … 37,8° (Innsbruck) | stopnie |
| długość buli | x, gdzie nachylenie dochodzi do 90% kąta stoku | 0,52·K | 0,40 (Planica) … 0,61·K (Lillehammer) | ×K |
| wypłaszcza od | cięciwa końca stromej części | 1,09·K | 1,04 … 1,16·K | ×K |
| długość wypłaszczenia | od końca stromej części do nachylenia ≤ 1° | 0,42·K | 0,15 … 1,04·K (mamuty: urwane końcem mapy) | ×K |
| uskok | spadek na pierwszych 0,5 m za krawędzią | 7 jedn. | 4 (Falun) … 10 (Pine Mountain) | jednostki siatki |
| stół (płasko) | poziomy odcinek przed krawędzią | 36,5 jedn. | 32 … 53 (Lillehammer) | jednostki |
| rozbieg | długość w poziomie / wysokość | 268 / 104 jedn. | 232 … 293 / 85 … 106 | jednostki |
| łuk rozbiegu | promień z geometrii (prosta, łuk do 0°, stół) | 168 jedn. | 118 … 287 | jednostki |

Zeskok skaluje się z K (ten sam kształt od K15 do K240), a rozbieg, uskok i stół są w jednostkach siatki — jak w SJ3, gdzie każdy rozbieg ma ~270 jednostek, więc czas jazdy i okno wybicia są te same na każdej skoczni (arcade).

### 6.3 Kształt (`buildClassic`)
- **Zeskok:** pionowy uskok pod krawędzią, potem nachylenie θ(x) = kąt stoku × kształt: bula `0,91·t^1,3` (t = x / długość buli), stroma część `0,91 → 1 → 0,91` aż cięciwa osiągnie „wypłaszcza od”, wypłaszczenie `(1−t)^1,1` od 0,91·kąta do kąta wybiegu na „długości wypłaszczenia”, dalej prosty wybieg (płaski / pod górę / w dół) o „długości hamowni”. Kształty to dopasowanie median znormalizowanych krzywych oryginałów (bula w oryginałach ≈ t^1,6; **1,3 wybrane świadomie**, patrz 6.4).
- **Rozbieg (od krawędzi wstecz):** poziomy stół, łuk o promieniu 168 jedn. do kąta γ, prosta do startu. γ auto = kąt, przy którym rozbieg ma wysokość SJ3 (104 jedn.) przy danej długości. Nad startem: platforma / przedłużenie / ucięcie. Start skoczka 10 jednostek za początkiem rozbiegu (SJ3: kolumna 10), 30 belek (Classic: belka zmienia tylko prędkość).
- **Domyślne:** HS = round(1,2·K), P = 2/3·K (jak SJ3; tylko znaczniki), uskok **10 jednostek** (nie mediana 7, patrz 6.4), wybieg 0,3·K + 100 jedn.

### 6.4 Uwaga dla fizyki Classic: „gaśnięcie na buli”
W Classic lot zaczyna się bez prędkości pionowej ze stołu i przez pierwsze metry schodzi poniżej poziomu krawędzi. Przy małym uskoku i płaskim początku buli skoczek **zahacza o bulę tuż za progiem** i skok kończy się po kilkudziesięciu metrach. To samo widać w kilku oryginałach przy ich zapisanym vxfinal w skrypcie idealnym: Falun 72 m, Hakuba 59,5 m, Ramsau 62,6 m, Innsbruck 70 m. Średnia odległość w funkcji vxfinal ma wtedy „dziurę” (K185 z bulą t^1,6 i uskokiem 9: vxfinal 160 → 84 m, 165 → 175 m), a strojenie bisekcją potrafi ją przeskoczyć. Pomiar na profilu prawie identycznym z Kuopio: uskok 7 jedn. → 81 m, 8 jedn. → 127 m. Dlatego domyślnie uskok 10 jednostek i bula t^1,3 — krzywe średniej od vxfinal są wtedy ciągłe od K15 do K240. Edytor ostrzega przy uskoku < 8 jednostek.

### 6.5 Porównanie z oryginałami (`classicProfile.test.ts` + sonda)
„Z samego K” = generator z K oryginału, wszystko auto (skala z reguły); różnica wysokości zeskoku na odcinku 0 … min(1,3·K, koniec mapy), potem `tuneHill` (vxfinal, przy którym idealny skok ląduje w K). „Odtworzenie” = parametry zmierzone na oryginale (`classicParamsOf`), skala oryginału; idealny skok z **oryginalnymi** plsave / vxfinal (20 seedów).

| Skocznia | K | z samego K: RMS / max (m) | vxfinal po strojeniu (oryginał) | odtworzenie: RMS / max (m) | idealny skok: oryginał → odtworzenie |
|---|---|---|---|---|---|
| Otepää | 70 | 2,33 / 3,75 | 115,5 (122) | 1,85 / 6,23 | 76,5 → 79,8 m |
| Lahti | 90 | 2,87 / 4,24 | 127,4 (131) | 1,09 / 3,56 | 95,2 → 97,0 m |
| Chamonix | 95 | 1,05 / 1,86 | 129,3 (128) | 1,89 / 3,84 | 100,3 → 104,5 m |
| Innsbruck | 110 | 2,27 / 3,58 | 137,2 (140) | 3,35 / 5,18 | 70,2 (gaśnie) → 128,1 m |
| Falun | 115 | 2,50 / 3,39 | 139,2 (147) | 1,65 / 2,38 | 72,2 (gaśnie) → 126,5 m |
| Kuopio | 120 | 2,26 / 3,18 | 141,7 (148) | 1,75 / 2,34 | 127,3 → 133,0 m |
| Lillehammer | 120 | 5,57 / 8,00 | 141,6 (155) | 0,81 / 1,51 | 128,1 → 131,7 m |
| Pine Mountain | 120 | 6,37 / 9,85 | 141,7 (159) | 1,24 / 2,10 | 127,8 → 131,4 m |
| Vikersund | 175 | 2,81 / 4,36 | 162,2 (159) | 2,65 / 3,97 | 188,9 → 196,3 m |
| Harrachov | 180 | 2,19 / 3,44 | 164,4 (166) | 2,87 / 4,02 | 198,3 → 205,0 m |
| Planica | 185 | 3,09 / 4,57 | 165,6 (169) | 4,40 / 6,02 | 209,8 → 220,6 m |

Wszystkie 20: z samego K mediana RMS ok. 2,5 m (najgorzej Pine Mountain 6,4 m i Lillehammer 5,6 m — najłagodniejszy stok i najdłuższa bula), po strojeniu każda ląduje w K ±0,3 m. Odtworzenia trzymają kształt (RMS 0,8–4,4 m; mamuty gorzej, bo w oryginale wypłaszczenie urywa koniec mapy) i z oryginalnym vxfinal lecą 2–11 m dalej niż oryginał (krąglejsza bula = brak gaśnięcia). Presety-odtworzenia: Kuopio, Chamonix, Lillehammer, Otepää, Planica.

### 6.6 Skoki w grze (Classic)
Po „użyj” (strojenie, 20 seedów): **K15** vxfinal 61,1 → średnia 15,0 m; **K40** 92,0 → 40,0; **K90** 126,5 → 89,9; **K120** 141,3 → 120,1; **K185** 164,9 → 185,0; **K240** 180,2 → 239,8 m; upadki 0–5%. Test: na K15/K90/K120/K240 skok autopilota w `TrainingSession` po strojeniu ląduje w 0,85–1,2·K i dojeżdża do końca wybiegu. W przeglądarce: K15/K90/K120/K240 wygenerowane, dostrojone, zapisane i uruchomione w `?gfx=pack` (benchmark 400 klatek bez błędów; skok sterowany zdarzeniami klawiszy z JS przechodzi start → lot → lądowanie → wybieg bez błędów, ale w panelu w tle czas klawiszy jest nieprecyzyjny, więc odległości mierzą testy z TrainingSession).
Uwaga: HUD Classic liczy km/h jako `speedX · pk · 0,63`, więc na K15 (pk 0,39) pokaże ok. 15 km/h — to sprawa Classic; Modern pokaże prędkość realną. Na małych skoczniach strojenie potrzebuje vxfinal poniżej 80 (`tuneHill` ma teraz opcjonalne `vxMin` / `vxMax`, domyślnie 80 / 240 jak dotąd; edytor dla K < 60 szuka od 30).

### 6.7 API dla fizyki Modern (krok B / F)
- **Skala:** `pkForK(K)`, `metersPerUnitForK(K)` z `src/sim/hill/scale.ts` (eksport też przez `src/sim/hill/index.ts`). Modern liczy w metrach i nie potrzebuje skali do fizyki; do renderu: piksel siatki = `metersPerUnitForK(K)` m, a dla zapisanej skoczni po prostu `def.pk / 4` (pk jest w danych).
- **Profil z danych skoczni (zalecane):** jak dotąd `buildPackHill(cfg, svg)` → `HillDefinition` (`def.profile` w metrach, krawędź w (0,0), y w dół; `def.kr`, `def.hs`, `def.pk`). Działa tak samo dla skoczni rysowanych ręcznie i generowanych.
- **Profil wprost z przepisu (bez SVG, np. do kalibracji):** `buildClassic(params)` z `src/sim/hillgen/classicProfile.ts` (czyste, bez DOM): `res.inrun`, `res.landing` (punkty w metrach; landing zaczyna się jedną jednostkę za krawędzią, pod uskokiem), `res.pts` (T, knoll, flatten, flatEnd, end, inrunStart, E1, E2, P, K, HS), `res.r` (rozwiązane parametry, w tym `mPerUnit`). Presety: `CLASSIC_PRESETS` w `classicPresets.ts` (K15, K40, K90, K120, K120 pod górę, K185, K240 i odtworzenia Kuopio, Chamonix, Lillehammer, Otepää, Planica). Analogicznie `buildFis` / `FIS_PRESETS` dla FIS.
- **Stół jest poziomy** (0°) domyślnie w obu generatorach — kierunek wybicia brać z profilu, nie z α.
- **Strojenie Classic:** `tuneHill(def, { seeds, vxMin, vxMax })` w `src/sim/tune.ts`.

## 7. Sprawdzone / ograniczenia (FIS)

- Testy (`fisProfile.test.ts`, 18): stół poziomy domyślnie (ostatnie `flatLen` m przed T poziome, także w `groundY` po imporcie), opcja stołu FIS (kąt α, długość t), długości wypłaszczeń SJ3 zmierzone na danych oryginałów; wzory normy dla wartości auto, Ruka z certyfikatu (K = (103,05; 59,25), zU 92,19 ± 0,5, P i HS ± 0,6 m, 57 belek, e = 98,83 m), każdy preset: ciągły profil (bez skoków nachylenia > 1,5°), import bez ostrzeżeń (poza heurystykami Classic o kącie przy K/HS na małych skoczniach), krawędź wykryta regułą SJ3 `KeulaX` w kolumnie czerwonej kreski, K w tym samym miejscu po imporcie; deterministyczność; szczyt rozbiegu (ucięcie / przedłużenie / platforma); wybieg płaski / w dół / pod górę (kąt i długość a); skok autopilota w `TrainingSession` na trzech presetach (w tym pod górę) ląduje i dojeżdża do końca wybiegu.
- W przeglądarce: zakładka, presety, podgląd, „użyj”, „dostrój” (K120 HS134 pod górę: vxfinal 145 → 118,2, średnia 166 → 120 m, 0% upadków), zapis (SVG + JSON z `recipe`), gra `?gfx=pack&hill=pack-…` się wczytuje (bez grafiki — skocznia nie ma warstw PNG). Zapisany testowy plik usunięty po sprawdzeniu.
- `gates` w JSON jest ograniczone do 60 (pole edytora); Planica z domyślnym odstępem ma 66 belek.
- K w grze (Classic) to cięciwa (`distanceDm`), a w normie odległość = 1,005 × cięciwa: znacznik K edytora leży ok. 0,5% dalej niż K generatora (fioletowa kreska). Do rozstrzygnięcia przy fizyce Modern.

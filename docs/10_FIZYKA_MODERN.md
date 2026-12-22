# 10 — Fizyka Modern (ruleset obok Classic)

> Kod: `src/sim/modern/` (fizyka), `src/game/session.ts` (tryb w treningu), `tools/make-modern-hills.mjs` (skocznie).
> **Classic się nie zmienia:** [01](01_FIZYKA_SKOKU.md) i `src/sim/*.ts` poza `modern/` są bez zmian wzorów, a testy parytetu są nietknięte.
> **Wersja F3 (2026-11-26):** lot przestrojony na **kształt Classic** (§4), nowa skala siatki, Modern jako jedyny tryb dla gracza.
> **Wersja F2 (2026-11-24):** Modern gra na **klasycznych profilach SJ3 z generatora A** (A2, [09](09_GENERATOR_PROFILU.md) §6), w skali siatki zależnej od K. Profile FIS zostały odstawione: użytkownik ocenił je jako „okropne do gry” i zgłosił, że lot nad bulą jest za niski. Historia wersji F1 (profile FIS) jest na końcu.

## 1. Jak zagrać

- W tym worktree uruchom `Start gra.bat`. Otworzy się gra z `?gfx=pack`.
- Gra startuje w Modern (przycisku przełączania nie ma). Classic zostaje w kodzie i dla deweloperów: `?physics=classic`; linki `?gfx=svg`, `?gfx=classic`, `?replay=` i szkic z edytora, którego Modern nie obsłuży, też otwierają Classic.
- W trybie Modern lista skoczni ma skocznie z **klasycznego generatora** A (przepis `classic-profile`): **K15, K40, K90, K120, K185, K240** (HS = 1,2·K jak w SJ3), z grafiką z generatora C. Te same skocznie grają też w Classic.
- Sterowanie jak w SJ3:
  - → / Enter: start;
  - ↑ / Spacja: wybicie, ok. 16 ticków przed progiem;
  - →: pochylenie (×0,8);
  - ←: odchylenie (×1,25);
  - T: telemark, R: równonóż (≥ 18 ticków przed ziemią).
- Na HUD odległość jest w metrach, prędkość w km/h, a wiatr w m/s w konwencji FIS (+ pod narty).

## 2. Skocznie i skala

- **Tor fizyki** to `HillDefinition.profile` w metrach (`trackFromProfile`): punkty z x ≤ 0 tworzą rozbieg, kończący się w T = (0, 0), a punkty z x > 0 tworzą zeskok.
- **Skala:** metry = jednostki siatki × `metersPerUnitForK(K)` = 0,25 od K120, niżej 0,25·(K/120)^0,4 (reguła 2026-11-26, `src/sim/hill/scale.ts`), czyli `def.pk / 4`.
  - Gra rysuje w siatce jak Classic: skoczek ma stały rozmiar w pikselach, a K15 nie jest „maleństwem”.
  - Fizyka liczy w metrach; wrapper przelicza pozycję co tick (`classic.ts`).
- **Skocznie Modern** = skocznie paczki z `recipe.kind = 'classic-profile'` (`pack.ts` → `TrainingHill.modernDeg = 0`). Skocznie z generatora FIS grają tylko w Classic.
- **Wybicie:** stół klasyczny jest poziomy i skok wychodzi wzdłuż niego (poziomo), plus odbicie v⊥. W F1 na profilach FIS wylot szedł pod 0,8·α; ta stała (`takeoffAngleMul`) działa już tylko dla przepisów z kątem.

## 3. Rozbieg — model prędkości docelowej (2026-11-27)

Decyzja użytkownika: skoczek nie rozpędza się realnie po narysowanym torze. Ma osiągać prędkość typową dla danego K, a przestawienie startu na najeździe nie może jej zmieniać. Skocznia ma **dwie prędkości**:

- **Realna prędkość docelowa** (widzi ją gracz, HUD) to prędkość na progu z belki domyślnej 15.
  - Domyślnie pochodzi z tabeli typowych prędkości skoczni świata (`realSpeedKmh`, liniowo między punktami): K15 56 · K40 72 · K60 78 · K90 86 · K120 92 · K140 95 · K185 101 · K240 105 · K300 108 km/h.
  - Można ją wpisać w danych skoczni: `PackConfig.modernSpeedKmh` → `HillDefinition.modernSpeedKmh`.
  - Na prędkość realną działają belki, losowe odchylenie skoku i modyfikatory.
- **Prędkość fizyczna** = realna × `speedScale` skoczni. Na niej leci model lotu.
  - `speedScale` liczy się raz na skocznię (bisekcja, deterministyczna) tak, żeby gracz „good” lecący z realną prędkością docelową lądował w K bez wiatru.
  - Realna prędkość nigdy więc nie daje za dalekich lotów, a fizyka „dostraja się” do niej.

| | K15 | K40 | K90 | K120 | K185 | K240 |
|---|---|---|---|---|---|---|
| realna (km/h) | 56,0 | 72,0 | 86,0 | 92,0 | 101,0 | 105,0 |
| fizyczna (km/h) | 25,4 | 50,1 | 81,6 | 95,5 | 119,9 | 137,1 |
| `speedScale` | 0,453 | 0,695 | 0,949 | 1,038 | 1,187 | 1,305 |
| good / ideal (m) | 14,5 / 15,5 | 39,5 / 41,5 | 90,0 / 95,5 | 119,5 / 129,5 | 184,5 / 204,5 | 239,0 / 269,0 |

Współczynnik daleko od 1 (małe i mamucie skocznie) mówi, że kształt lotu z F3 potrzebuje innych prędkości niż prawdziwe. Do ewentualnego przestrojenia lotu później; gra działa i tak.

- **Belki:** v²(g) = v²docelowa + (g − 15)·2·g·Δh, gdzie Δh to odstęp belek z normy (`gateSpacing(K)` ≤ 0,40 m). Daje to ok. 0,3–0,55 km/h realnej prędkości na belkę (`gateSpeed`).
- **Odchylenie skoku:** suma trzech jednostajnych z ziarna skoku, we własnym strumieniu (wiatr i losowania upadku bez zmian). Typowo ±0,25 km/h, najwyżej ±0,75 km/h (`speedSpread`, `MODERN.speedSigmaKmh`).
- **Modyfikatory** (późniejszy etap: sprzęt, umiejętności, warunki): `ModernMods.speedMul` i `speedAdd` (m/s) działają na prędkość realną. Zastąpiły dawne `inrunDragMul`, `mu` i `surface`.
- **Ruch po rozbiegu** jest kinematyczny: po odepchnięciu (1,5 m/s po 13 tickach siedzenia, jak SJ3) v² rośnie liniowo z drogą aż do prędkości fizycznej dokładnie na progu. Długość najazdu i miejsce belki zmieniają tylko czas jazdy, a wiatr nie działa na rozbiegu. Dawne tarcie, opór i `inrunG` w prędkości zostały usunięte.
- **Belki na rysunku** (tylko grafika): odstęp z normy ÷ `max(1, inrunG)`, gdzie `inrunGForK(K) = 2,35·(K/120)^0,78` zostaje tylko po to, żeby 30 belek zmieściło się na najeździe.
  - Domyślnie belka 30 stoi tuż pod szczytem najazdu.
  - Ręcznie: `PackConfig.modernStartX` → `HillDefinition.modernStartColumn` stawia belkę 15 w danej kolumnie (`planGates(track, { defaultH })`).
- Kod: `track.ts` (`realSpeedKmh`, `gateSpeed`, `vTarget`, `speedScale`), `gates.ts` (`planGates`, `placeGates`, `speedFor`), `jump.ts` (`stepInrun`, `speedSpread`), HUD `modernKmh` (fizyczna ÷ `speedScale`). Testy: `src/game/modernStart.test.ts`, `modern.test.ts`.

## 4. Lot — kształt jak w Classic (F3)

```
r   = min(1, t_lotu / gravRamp)
a   = (0, g·(gravStart + (gravEnd − gravStart)·r)) + ρ|v|/(2m) · ( −D(b)·v + L(b)·setup·(1 + windLift·w/|v|)·(v_y, −v_x) )
```

- **Cel:** użytkownik: „chcę fizykę Modern bez dziwnych przejściówek, ale z trajektorią raczej jak w Classic”. Model zostaje SI w metrach (bez przeliczania na piksele Classic).
- **Mechanizm:** Classic dodaje co tick `t²·pl` do pozycji, więc zaraz za progiem „grawitacja” jest słaba i narasta w trakcie lotu: łuk ma wierzchołek późno (≈ 0,63 długości lotu) i stromy koniec. W Modern robi to narastająca grawitacja `gravStart → gravEnd` (0,6 → 1,2) w ciągu `gravRamp` = 2 s fizyki. Do tego słabsze wybicie (`vPerp` 3,75 m/s) i słabsza aerodynamika (Lopt 0,59, Dopt 0,39 m², to samo L/D 1,5).
- **Dobór stałych:** automatyczne przeszukiwanie po współrzędnych, 8 parametrów na 12 krzywych (6 skoczni × good/ideal). Obie fizyki skaczą **tę samą odległość** na tym samym profilu: Classic dostaje `vxfinal`, przy którym jego skok (te same boty, bez wiatru) ląduje tam, gdzie Modern.
- **Test** `trajectory.test.ts` (`MODERN_REPORT=1` drukuje tabelę): maks. wysokość 0,85–1,18 Classic, położenie wierzchołka ±0,12 lotu (wyjątek: krótki „good” na K15), w 40% lotu co najmniej 80% wysokości Classic.

| skocznia | skok | odległość M / C | maks. wysokość M / C | położenie M / C | h w 20/40/60/80% lotu M | h C |
|---|---|---|---|---|---|---|
| K15 | good | 14,5 / 14,5 m | 2,6 / 2,9 m (0,89) | 0,53 / 0,71 | 2,0 2,5 2,6 2,0 | 1,5 2,2 2,7 2,5 |
| K15 | ideal | 15,5 / 15,5 m | 3,1 / 3,4 m (0,91) | 0,57 / 0,63 | 2,2 2,9 3,0 2,3 | 1,7 2,4 3,3 2,9 |
| K40 | good | 39,5 / 39,5 m | 4,4 / 4,5 m (0,98) | 0,62 / 0,62 | 3,0 4,0 4,4 3,5 | 2,6 3,7 4,3 3,9 |
| K40 | ideal | 41,5 / 41,0 m | 4,9 / 5,3 m (0,93) | 0,62 / 0,63 | 3,3 4,4 4,9 3,9 | 2,9 4,2 5,2 4,6 |
| K90 | good | 90,0 / 89,5 m | 7,1 / 8,0 m (0,88) | 0,63 / 0,64 | 4,3 6,1 7,1 5,6 | 3,9 6,0 7,7 7,0 |
| K90 | ideal | 96,0 / 95,5 m | 8,5 / 9,6 m (0,89) | 0,62 / 0,63 | 4,9 7,1 8,5 6,5 | 4,5 7,1 9,1 8,0 |
| K120 | good | 120,5 / 120,5 m | 8,5 / 9,8 m (0,87) | 0,62 / 0,64 | 5,1 7,5 8,5 6,7 | 4,7 7,3 9,3 8,3 |
| K120 | ideal | 129,0 / 128,5 m | 10,2 / 11,8 m (0,87) | 0,62 / 0,65 | 5,8 8,8 10,2 7,7 | 5,3 8,5 11,3 9,8 |
| K185 | good | 186,0 / 185,0 m | 11,1 / 11,8 m (0,95) | 0,60 / 0,66 | 6,4 10,1 11,1 8,3 | 5,2 8,3 11,3 10,0 |
| K185 | ideal | 203,0 / 203,5 m | 13,9 / 14,5 m (0,96) | 0,59 / 0,64 | 7,6 12,2 13,8 9,8 | 6,0 10,0 14,0 11,5 |
| K240 | good | 241,0 / 240,5 m | 13,6 / 12,0 m (1,13) | 0,58 / 0,63 | 7,8 12,8 13,5 9,5 | 5,5 8,8 11,5 10,2 |
| K240 | ideal | 268,0 / 267,5 m | 17,2 / 16,0 m (1,07) | 0,56 / 0,64 | 9,5 15,8 17,0 11,2 | 6,6 11,1 15,3 13,2 |

- **Znane różnice:** na K185 i K240 Modern idzie w pierwszej połowie lotu wyżej niż Classic (w 20–40% lotu do 45% wyżej), a pod koniec opada trochę niżej. Przy dużych prędkościach aerodynamika waży więcej niż w łuku SJ3.
- **Wiatr** działa w nośności: L × (1 + `windLift`·w/|v|), `windLift` 1,5; opór liczy się z własnej prędkości skoczka. K90 ok. 2 m na 1 m/s, K120 ok. 3, K185 ok. 8, K240 ok. 14.
- Tempo `TIME_SCALE` 1,3 zostaje.

## 5. Lądowanie

- `h_eq = v⊥²/(2g)`. Ryzyko ‰ = `1 + 30·max(0, h_eq − 4,5)²`. Telemark ×3, nieprzygotowane lądowanie ×(1 + 2·(300 − b)/100). `hSafe` podniesione do 4,5 m, bo łuk jak w Classic opada stromiej i każde lądowanie jest twardsze.
- Przy K: < 1% upadków. Idealny skok z domyślnej belki (ok. 0,9 HS): w telemarku ok. 5–9% na K90–K240, w równonóż ok. 1–2%.
- Belka 18 (ok. 0,93 HS) to już 47–73% upadków w telemarku i 11–15% w równonóż (K90–K240); przy HS skok kończy się prawie zawsze upadkiem.
- Daleki skok (≥ HS albo `h_eq ≥ 4,5 m`) włącza przykuc z kroku D.

## 6. Stałe (`src/sim/modern/constants.ts`, jeden zestaw)

| grupa | stałe |
|---|---|
| tempo | TIME_SCALE 1,3 (s fizyki na tick = 1,3/70) |
| ciało / powietrze | m 68 kg, ρ 1,15 kg/m³ |
| rozbieg | μ lód tan 1°, śnieg tan 3°; CdA 0,15 / 0,40 m²; inrunGravity 2,35 · (K/120)^0,78 |
| wybicie | 16 ticków, okno 40, **v⊥ 3,75 m/s**, wcześnie −1/20 na tick, kara ustawienia 0,007/tick (min. 0,88), poza 158; takeoffAngleMul 0,8 (tylko przepisy z kątem) |
| lot | **gravStart 0,6 → gravEnd 1,2 w gravRamp 2 s**, **Lopt 0,59, Dopt 0,39** m², Dmax 1,0, optimum bd 5,5, szerokości 9,5 / 12, przerotowanie < 5,0: L × (1 − 0,3·Δ), min. 0,25, **windLift 1,5** |
| lądowanie | +9 / +14 na tick, przygotowane od 300, **hSafe 4,5 m**, riskK 30, telemark ×3 |
| wiatr (trening) | ze ziarna: średnia −1,5…+1,5 m/s, σ 0,2–0,7, podmuchy 0,3–1,2 /s |

## 7. Wyniki (belka 15, bez wiatru; `MODERN_REPORT=1 npx vitest run src/sim/modern/report.test.ts --reporter=verbose`)

| skocznia | v progu | ideal / good / average / weak | ideal/HS | maks. wys. nad zboczem, prostopadle (good / ideal) | h_eq good / ideal |
|---|---|---|---|---|---|
| K15 HS18 | 25,4 km/h | 15,5 / 14,5 / 14,5 / 12,5 m | 0,86 | 2,4 / 2,7 m | 1,66 / 2,30 m |
| K40 HS48 | 50,0 km/h | 41,5 / 39,5 / 37,0 / 33,5 m | 0,86 | 3,8 / 4,2 m | 2,89 / 3,51 m |
| K90 HS108 | 81,5 km/h | 95,5 / 89,5 / 82,0 / 70,0 m | 0,88 | 6,0 / 7,0 m | 3,70 / 5,06 m |
| K120 HS144 | 95,3 km/h | 128,0 / 120,0 / 105,0 / 88,0 m | 0,89 | 7,2 / 8,4 m | 3,83 / 5,30 m |
| K185 HS222 | 119,6 km/h | 201,5 / 184,5 / 150,0 / 115,0 m | 0,91 | 9,7 / 11,5 m | 3,61 / 5,16 m |
| K240 HS288 | 136,7 km/h | 266,5 / 239,5 / 184,5 / 132,0 m | 0,93 | 12,1 / 14,6 m | 3,24 / 5,38 m |

- Prędkości: na K90 i K120 blisko prawdziwych (ok. 85–95 km/h), na mamutach wyższe niż prawdziwe (K185 120, K240 137 km/h).
- Testy (`modern.test.ts`) pilnują: good w K ±1 m, ideal 0,86–1,0 HS, przedziałów prędkości, wysokości lotu, belki domyślnej, kierunku wiatru i ryzyka za HS; `trajectory.test.ts` pilnuje kształtu.
- Sekcje o F2 i F1 poniżej i w §2 opisują wcześniejsze wersje.

## 8. Gra (`src/game`)

- **Ruleset:**
  - `TrainingSession(hills, seed, store, { ruleset })`; skok Modern tworzy `createModernState`, a tick wykonuje `stepModernState`;
  - `ModernJumpState` to `JumpState` Classic z polem `modern`: pozycja w siatce (1 jedn. = pk/4 m), `bodyAngle` = poza, `takeoffTicks`, `wind.value` = −FIS·10, `touchdown` z odległością Modern;
  - animacje (SJ3 i HD z D), zjazd, noty Classic, rekordy i powtórki działają bez zmian.
- **HUD:** km/h = v·3,6, odległość w locie = cięciwa od T, wiatr FIS. **Rekordy Modern:** `sj2027.hr.modern.<id>`. **Powtórki:** pole `ruleset`.
- **Punkty:** na razie Classic (60 pkt w K). Punktacja Modern FIS jest w backlogu (MF1).

## 8a. Noty: co odejmują sędziowie (`src/sim/modern/style.ts`)
Start 19,5 (SJ3: tyylip[1]). Każdy sędzia odejmuje za:
- **lot:** średnie odejście sylwetki od pasma 45–75 (od 30. ticku): od 3 → 0,5, od 12 → 1, od 25 → 1,5;
- **telemark niedokończony:** sylwetka przy zetknięciu poniżej 285 → 0,5, poniżej 230 → 1; twarde lądowanie 0,5. Dwie nogi jak w SJ3;
- **technikę zawodnika:** do 1 za lot i do 2 za lądowanie (`styleAir`, `styleLand`): w karierze z umiejętności, u CPU z miejsca w stawce.

Trener (`src/game/coach.ts`) tylko czyta te liczby i powtarza skok botem `ideal` w tych samych warunkach, stąd „−3,5 m” przy błędzie.

## 9. Skocznie do zagrania (`tools/make-modern-hills.mjs`)

`node tools/make-modern-hills.mjs` dla K15, K40, K90, K120, K185, K240 (`MODERN_HILLS` w `src/sim/modern/fixtures.ts` = presety klasyczne A):
1. profil SVG dokładnie jak z edytora (`data-generator="classic-profile"`) + wszystkie linie pomocnicze;
2. grafika C (domyślny przepis, k = 3, ziarno z id, 4 warstwy PNG);
3. strojenie Classic zostaje z istniejącej paczki (K15/K90/K120/K240 z edytora A), a nowe (K40, K185) dostrajane `tuneHill` (vxMin 30 dla K < 60);
4. zapis `public/hills/pack/<id>.json`, `profiles/<id>.svg`, PNG i wpis w `index.json`.

## 10. Otwarte / następne kroki (backlog MF1–MF7)

- **MF1** punktacja Modern FIS · **MF2** modyfikatory · **MF3** CPU (zrobione: [17](17_KONKURS.md)) · **MF4** wahanie nart.
- **MF5:** decyzja o kierunku wybicia jest rozwiązana: na klasycznych profilach wylot jest poziomy. α zostaje tylko dla przepisów z kątem.
- **MF6** tor śnieżny · **MF7** strojenie po graniu:
  - `gravStart` / `gravEnd` / `gravRamp` / `vPerp` (wysokość i kształt łuku, `trajectory.test.ts`);
  - `inrunGravity` / `inrunExp` (miejsce belki, prędkości na progu);
  - `hSafe` / `riskK`;
  - `windLift`.
- Prędkości na mamutach są wyższe niż prawdziwe (K240 137 km/h). Jeśli to przeszkadza, trzeba przestroić `inrunExp` razem z kształtem łuku.

## Historia: F1 (2026-11-23, profile FIS)

Modern grał na profilach z generatora FIS (skala 0,25 m/jedn., Ruka HS142, Planica HS240 i normowe K15/K40/K90). Na stole poziomym skok wychodził pod 0,8·α skoczni, bo zeskoki normy są projektowane pod wylot pod kątem; poziomy wylot dawał lot 6–9 m nad zboczem i ~30% upadków w K. Realistyczne stałe: v⊥ 2,7 m/s, flightGravity 1, hSafe 2,0 m, riskK 60; prędkości 84 / 90 / 107 km/h na K90 / Ruce / Planicy.

# 21 — Generator skoczni (krok 3)

> Status: zrobione 2026-12-08, gałąź `claude/step3-hill-generator`. Wejście: [19_KALENDARZ_PS.md](19_KALENDARZ_PS.md). Styl scenerii: [20_STYL.md](20_STYL.md).

## 1. Jedno polecenie

```
npm run hills                                   # 18 skoczni z content/hills/world-cup.json: profil i plik skoczni
npm run hills -- --only zakopane,oslo           # tylko te
npm run hills -- --no-scene                     # same profile i pliki skoczni (zbudowana scena zostaje)
npm run hills -- --scene-only                   # same sceny
npm run hills -- --list content/hills/inna.json # inna lista
```

- **Co powstaje dla każdej skoczni:**
  - `profiles/<id>.svg` z liniami pomocniczymi;
  - `public/hills/pack/<id>.json`;
  - wpis w `public/hills/pack/index.json`: najpierw `default` listy (Zakopane, gra otwiera pierwszą skocznię indeksu), potem reszta w kolejności listy, a obce wpisy zostają;
  - plików sceny nie ma: skocznia z `build` rysowana jest z kodu (docs/25). Tylko skocznia bez `build` (styl warstwowy) dostaje warstwy w `public/assets/svg/hills/<id>-*.svg` i wymaga Chrome albo Edge.
- **Czas:** całość ok. 40 s.
- **Kod wyjścia 1:** gdy któryś profil łamie normę („BŁĄD” w raporcie) albo scena się nie zbudowała.
- **Determinizm:** wszystko wynika z listy (seed), więc ponowne uruchomienie daje te same pliki.

## 2. Lista skoczni (`content/hills/world-cup.json`, `content/hills/career.json`)

Dwie listy: 18 skoczni Pucharu Świata i 17 mniejszych na niższe ligi kariery (od Chochołowa K30 do Whistler K110). Każda ma styl scenerii i `build`, czyli jak jest zbudowana (docs/25).

```json
{ "id": "zakopane", "name": "Zakopane", "k": 125, "hs": 140, "style": "tatra", "seed": 1110,
  "character": { "takeoff": "strong", "flight": "high", "outrun": "bowl" } }
```

Nazwy to same miejscowości, bez oficjalnych nazw obiektów (docs/14). Charakter to wskazówka, a nie kopia prawdziwej skoczni.

| Słowo | Działanie (względem wartości automatycznych generatora klasycznego) |
|---|---|
| `inrun`: `long` / `very-long` / `short` | długość najazdu ×1,2 / ×1,35 / ×0,85 |
| `inrunAngle`: `gentle` / `steep` | kąt najazdu 31,5° / 36,5° |
| `takeoff`: `strong` / `short` | krótszy stół (×0,85 / ×0,8) |
| `flight`: `low` / `high` | stok 34,5° i dłuższa bula / stok 37° i krótsza bula |
| `knoll`: `pronounced` | bula ×1,12 |
| `landing`: `steep`, `gentle`, `long`, `very-long`, `quick-flatten` | stok +1,2° / −1°; wypłaszczenie dłuższe ×1,2 / ×1,35; szybkie wypłaszczenie od 0,96·HS |
| `outrun`: `long` / `short` / `bowl` | wybieg ×1,3 / ×0,8 / pod górę 4° (niecka) |
| `tower`: `tall` | najazd przedłużony ponad start (wieża) |
| `noInrunSupports` | najazd bez podpór (tylko grafika, `vector.inrunSupports`) |
| `speed` | km/h ponad typową prędkość dla K, pokazywaną graczowi (`modernSpeedKmh`) |

- **Seed** przesuwa długości o kilka procent (bula ±3%, wypłaszczenie ±5%, wybieg ±6%, najazd i stół ±3%) i stok o ±0,3°. Punkty K i HS zostają na miejscu.
- **Wypłaszczenie** (początek łuku przejściowego) zaczyna się w 0,985·HS, tak jak w normie FIS, gdzie strefa lądowania kończy się w HS.

## 3. Kod

- `src/sim/hillgen/hillGen.ts` (czysty, bez DOM):
  - `paramsOf(spec)` przelicza charakter i seed na `ClassicParams`;
  - `generateProfile(spec)` buduje profil generatorem klasycznym (`classicProfile.ts`, kształt SJ3) i sprawdza normę (`fisCheck`).
  - Testy: `hillGen.test.ts` (determinizm, seed, słowa charakteru, wszystkie 18 skoczni przechodzi kontrolę).
- `tools/build-hills.mjs`: profil, plik skoczni, symulacja, indeks i scena (`tools/lib/scene-build.mjs`, docs/20 §3).
- Plik skoczni zapamiętuje swoje wejście w `recipe.hill` (seed, styl, charakter).

## 4. Kontrola normy FIS (uproszczona)

| Co | Zakres |
|---|---|
| HS/K | 1,05–1,20 (loty: 1,15–1,25), ostrzeżenie |
| kąt najazdu | 30–37°. Automatyczny kąt SJ3 (stała wysokość najazdu 104 jednostek) jest przycinany do tych granic, wtedy rośnie albo maleje wysokość |
| stok w K | 32–38,5° |
| HS | leży na profilu, przed końcem wypłaszczenia; stok w HS ≥ 24° (ostrzeżenie) |
| uskok pod progiem, K na profilu | uwagi generatora klasycznego |

- **Stół pozostaje poziomy (0°), jak w SJ3.** To znana różnica wobec FIS (docs/10 §2), dlatego kąta stołu kontrola nie sprawdza.
- **Wysokości najazdu są „arkadowe”, jak w SJ3,** około 25–41 m.

## 5. Symulacja: skoki przy K i HS

Narzędzie liczy tor tak jak gra (`session.ts modernTrack`, bez ręcznej belki) i skacze wzorcowymi graczami Modern z belki domyślnej. Fizyka bez zmian.

- **Belka domyślna 15:** belki wiszą od szczytu najazdu, wszystkie 30 mieszczą się na każdej skoczni.
- **Prędkość pokazywana graczowi:** typowa dla K (docs/10 §3) plus `speed` z charakteru, zapisana jako `modernSpeedKmh`.
- **Kalibracja:** model Modern sam dobiera prędkość fizyczną tak, żeby „good” lądował w K. Profil nie zmienia więc odległości przy belce 15. Kształt zeskoku i HS decydują o tym, czy dobry skok mieści się przed HS.
- **Ostrzeżenia narzędzia:**
  - „good” dalej niż 3 m od K;
  - „ideal” za HS + 1 m;
  - „weak” krótszy niż 0,55·K.

| skocznia | K / HS | najazd ° | wys. najazdu m | stok w K ° | stok w HS ° | km/h | ideal / good / average / weak m (belka 15) | ideal z belki 30 |
|---|---|---|---|---|---|---|---|---|
| lillehammer | 123 / 140 | 30 | 33,9 | 33,7 | 29,7 | 92,5 | 133 / 122,5 / 111 / 87,5 | 160 |
| ruka | 120 / 142 | 30 | 27,3 | 37,2 | 32,5 | 92,0 | 130,5 / 119,5 / 109,5 / 86 | 158 |
| wisla | 120 / 134 | 30 | 27,3 | 35,9 | 29,2 | 92,0 | 128,5 / 119,5 / 107 / 86,5 | 149,5 |
| titisee | 125 / 142 | 30,1 | 26 | 34,2 | 30,1 | 92,8 | 134,5 / 124,5 / 111 / 88,5 | 162 |
| engelberg | 125 / 140 | 30 | 26,7 | 37,2 | 32,6 | 92,8 | 136 / 124,5 / 108,5 / 79,5 | 163 |
| oberstdorf | 120 / 137 | 30 | 26,7 | 38,3 | 33,5 | 92,0 | 129,5 / 119,5 / 108 / 86 | 155 |
| garmisch | 125 / 142 | 30,3 | 26 | 33,7 | 29,5 | 92,8 | 134 / 125 / 111 / 90,5 | 161,5 |
| innsbruck | 120 / 128 | 36 | 26 | 33,4 | 28,8 | 92,0 | 127,5 / 120 / 107,5 / 87 | 147,5 |
| bischofshofen | 125 / 142 | 31,5 | 41,2 | 34,4 | 30,4 | 93,8 | 134,5 / 124,5 / 111 / 89 | 161,5 |
| zakopane | 125 / 140 | 30 | 28,6 | 36,7 | 32,3 | 92,8 | 134 / 124,5 / 110,5 / 89,5 | 159,5 |
| sapporo | 123 / 137 | 30 | 28,6 | 36,7 | 32,5 | 92,5 | 132,5 / 122 / 112 / 88,5 | 156,5 |
| willingen | 130 / 147 | 30,3 | 26 | 34,8 | 30,6 | 95,5 | 140,5 / 129,5 / 116 / 91 | 167 |
| lake-placid | 115 / 128 | 30 | 27,6 | 36,1 | 31,6 | 91,0 | 124 / 114,5 / 102,5 / 78,5 | 148 |
| lahti | 116 / 130 | 37 | 25 | 34,4 | 30 | 91,2 | 125,5 / 115,5 / 106,5 / 83,5 | 149 |
| lahti-nh | 90 / 100 | 36,2 | 23,2 | 35,6 | 31,5 | 86,0 | 95,5 / 89,5 / 83,5 / 69,5 | 113,5 |
| vikersund | 200 / 240 | 30 | 26,3 | 34,2 | 30 | 102,1 | 223,5 / 199,5 / 169,5 / 121 | 265,5 |
| oslo | 120 / 134 | 30 | 27,6 | 35,9 | 31,6 | 92,0 | 129,5 / 119 / 108,5 / 85 | 153 |
| planica | 200 / 240 | 30 | 26,8 | 38,2 | 33,3 | 102,1 | 229 / 199,5 / 165,5 / 112,5 | 269,5 |

**Wnioski:**
- **Dobry skok z belki 15 ląduje w K ±1 m, a idealny ok. 1,07·K.** Idealny mieści się przed HS na wszystkich skoczniach, na Innsbrucku (HS = K + 8) zaledwie o 0,5 m.
- **Z belki 30 idealny skok leci daleko za HS** (+20–30 m). Obniżanie belki w konkursie to krok 4b (uwaga 4 z docs/19).
- **CPU na mamucie w konkursie ląduje krótko.** Zauważone w przeglądarce: słabszy zawodnik z wiatrem w plecy 86 m na Planicy. To trudność CPU, czyli krok 4b (uwaga 3 z docs/19, docs/19_PUCHAR_SWIATA §10).

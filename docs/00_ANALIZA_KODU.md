# 00 — Analiza kodu oryginalnego SJ3 (v3.13, port SDL2 „SP5”)

> Faza 0 · źródło: źródła SJ3 (<https://github.com/suomipelit/skijump3-sdl>, nie ma ich w tym repo) (Free Pascal, tryb `-Mtp`, ~15 300 linii `.PAS`)
> Licencja źródeł: **GNU GPL v3**.

## 1. Inwentarz

| Plik | Linie | Moduł (FI → EN) | Odpowiedzialność |
|---|---:|---|---|
| `SJ3.PAS` | 5 928 | program główny | Pętla gry, **`hyppy` = cały skok (rozbieg → wybicie → lot → lądowanie → noty)**, tryby: Puchar Świata, 4 Skocznie, Custom Cup, drużynówka, KOTH, trening; zapis/odczyt CONFIG/HISCORE, menu ustawień |
| `SJ3UNIT.PAS` | 3 242 | `sj3unit` — „utils/core” | Typy (`Hill_type`, `Stat_type`, `Hiscore`), ładowanie skoczni, menu (`MakeMenu`), edytor skoczni (`HillMaker`, `.SJH`), cele (`GOALS.SKI`), kontuzje, klawisze, „Coach Corner”, szyfrowanie rekordów, tabele punktowe PŚ |
| `SJ3INFO.PAS` | 2 523 | `sj3info` — profile i info | Profile graczy (`PLAYERS.SKI`), listy nazwisk (`NAMES*.SKI`), custom cupy (`.SJC`), ekrany rekordów, ekran powitalny/wybór języka |
| `SJ3REPL.PAS` | 680 | `sj3repl` — powtórki | Odtwarzacz `.SJR` (przód/tył/pauza/prędkość), lista powtórek, intro |
| `SDLPORT.PAS` | 591 | warstwa platformy | SDL2: okno 320×200, paleta 8-bit, **zegar 70 klatek/s**, klawiatura |
| `SJ3GRAPH.PAS` | 579 | grafika | Bufor 320×200, sprite'y z `ANIM.SKI`, font bitmapowy, ramki/okna |
| `SJ3LIST.PAS` | 458 | listy wyników | Paginowane tabele wyników |
| `SJ3PCX.PAS` | 428 | PCX + paleta | Dekoder PCX RLE, manipulacje paletą (kolory kombinezonów/nart, przyciemnianie tła, „żółta koszulka” lidera) |
| `SJ3HELP.PAS` | 402 | helpery | `round`, `nsqrt` (bezpieczny sqrt), formatowanie liczb (`txtp` = x.y), stringi, beep |
| `SJ3TABLE.PAS` | 301 | tabele animacji | Mapowanie kątów → klatki animacji, **tabela ryzyka upadku**, próg lądowania CPU |
| `MAKI.PAS` | 219 | `maki` = skocznia (hill) | Bitmapa skoczni 1024×512, **wyliczanie profilu terenu z pikseli**, wykrywanie progu (`KeulaX`), linie K/HS, blit z paralaksą |
| `SJ3LANG.PAS` | 181 | i18n | 599 stringów × 15 języków z `LANGBASE.SKI` |
| `TUULI.PAS` | 142 | `tuuli` = wiatr | Model wiatru (kąt dryfujący, siła), wskaźnik wiatru |
| `LUMI.PAS` | 134 | `lumi` = śnieg | Cząsteczki śniegu/deszczu ze śniegiem (max 256), fixed-point |
| `REGSTAT/REGFREE.PAS` | 3 | flagi | `{$DEFINE REG}` — wersja rejestrowana (shareware) |

### Dane i assety

| Plik | Format | Zawartość |
|---|---|---|
| `FRONT1..20.PCX` | PCX 8-bit 1024×512 | Pierwszy plan skoczni = **jednocześnie geometria kolizji** (profil liczony z niezerowych pikseli) |
| `BACK0..4.PCX` | PCX 8-bit 1024×400 | 5 teł (paralaksa 0.5×, opcjonalne lustro, regulowana jasność) |
| `MAIN.PCX`, `LOAD.PCX` | PCX 320×200 | Menu główne, ekran ładowania |
| `ANIM.SKI` | binarny | ~178 sprite'ów: `[w][h]` + piksele + `[pivotX][pivotY]`; terminator `255,255`; narty 72–83 odwracane w locie (84–95) |
| `HILLBASE.SKI` | tekst | 20 skoczni PŚ (nazwa, K, front, back, jasność, lustro, `vxfinal`, `pk×100`, `plsave×10000`, autor, 2 sumy kontrolne) |
| `MOREHILL.SKI`, `*.SJH` | tekst | Dodatkowe skocznie (do 1000) |
| `*.SJC` | tekst | Własne kalendarze pucharów |
| `NAMES0..2.SKI` | tekst | 75 nazwisk zawodników (**prawdziwi skoczkowie** — Małysz, Ahonen…) + drużyny |
| `PLAYERS.SKI` | tekst | Do 20 profili ludzi (kolor kombinezonu/nart, statystyki, styl trenera) |
| `HISCORE.SKI` | tekst + „crypt” | Top-listy (61 slotów) + rekordy skoczni, sumy kontrolne anty-edycja |
| `CONFIG.SKI` | tekst | Ustawienia, klawisze, skład KOTH |
| `GOALS.SKI` | tekst | 20 odległości-celów (dm) na skocznie PŚ |
| `LANGBASE.SKI` | tekst | 15 języków (EN, FI, SV, DE, **PL**, NO, SL, ET, CS, FR, „Savo”, IT, SR, HR, SK) |
| `INTRO.SJR` | replay | Powtórka demo z menu |

## 2. Architektura oryginału (stan faktyczny)

```
SJ3.PAS (program)
 ├─ alku → ładowanie danych → MainMenu
 │    ├─ JumpMenu → cup(0|1|2) / teamcup / newkingofthehill / training
 │    │                 └─ hyppy(index, pel, team)   ← CAŁA SYMULACJA SKOKU (≈2000 linii)
 │    ├─ profiles / setupmenu / showtops / replays
 └─ loppu
```

Cechy kluczowe dla portu:

1. **Monolit z globalnym stanem.** `hyppy` miesza symulację, wejście, AI, rendering, HUD, zapis powtórki i statystyk w jednej pętli. Trzeba to rozdzielić na: `JumpSimulation` (czysta), `JumperController` (gracz/CPU), `JumpRenderer`, `JumpHud`.
2. **Fizyka zależna od klatki — stały krok 70 Hz.** Każda stała (`1.016`, `0.21`, `/1875`…) jest skalibrowana na tick 1/70 s. Port **musi** mieć fixed timestep 70 Hz (render może być dowolny, z interpolacją).
3. **Geometria = piksele.** Profil terenu `ProfiiliY[x]` to pierwszy niepusty piksel kolumny bitmapy `FRONT*.PCX`; próg (`KeulaX`) to miejsce, gdzie profil skacze o >3 px. Nowa grafika wymaga więc **oddzielenia geometrii od obrazu** (profil jako dane wektorowe/tablica, grafika rysowana pod niego).
4. **Jednostki świata = piksele oryginału.** 1 px ≈ (`pk`/2)·… m — długość skoku liczona euklidesowo od progu i skalowana `pk`. Zachowujemy te jednostki w symulacji, a nowy render skaluje je (np. ×2).
5. **Losowość wszędzie** (`Random`): wiatr, podmuchy, AI, noty sędziów, kontuzje, śnieg. Port: jeden seedowany PRNG na skok → deterministyczne powtórki i weryfikacja online.
6. **8-bitowa paleta jako mechanika.** Kolory kombinezonów, „koszulka lidera”, przyciemnianie tła i śnieg (cząstki rysowane tylko na kolorach tła 64–214) działają przez podmianę palety. W nowej wersji: tinty/shadery/warianty sprite'ów.
7. **Anty-cheat przez „crypt” i sumy kontrolne plików** — do wyrzucenia; zastąpić walidacją po stronie serwera (re-symulacja).

## 3. Mapa modułów: oryginał → nowa architektura

| Oryginał | Nowy moduł (TS) | Uwagi |
|---|---|---|
| `hyppy` (część fizyczna), `MakiKulma` | `sim/jump/JumpSimulation.ts` | czysta funkcja `step(state, input, rng)` |
| `hyppy` (AI CPU), `skill`/`reflex` | `sim/ai/CpuJumper.ts` | generuje `JumpInput` jak gracz |
| `hyppy` (noty, punkty, upadki) | `sim/scoring/Judging.ts`, `DistancePoints.ts`, `FallModel.ts` | z przełącznikiem „Classic SJ3” / „Modern FIS” |
| `TUULI.PAS` | `sim/env/Wind.ts` | deterministyczny cos (LUT) |
| `MAKI.PAS` (`LaskeLinjat`, `Profiili`) | `sim/hill/HillProfile.ts` + `tools/hill-extract` | profil jako dane, nie piksele |
| `HILLBASE.SKI`, `Hill_type` | `data/hills/*.json` + `HillDefinition` | JSON Schema |
| `SJ3TABLE.PAS` | `game/anim/JumperPoseTable.ts` (+ `sim/scoring/riskTable.ts`) | |
| `cup`, `teamcup`, `startkoth`, `training` | `sim/competition/*` (formaty jako dane) | `WorldCup`, `FourHills(KO)`, `TeamCup`, `KingOfTheHill`, `Training` |
| `SJ3INFO` (profile) | `game/profile/ProfileStore.ts` (IndexedDB) | |
| `SJ3REPL`, `writereplay` | `sim/replay/Replay.ts` | input-log + seed zamiast delt pozycji |
| `LUMI.PAS` | `game/fx/SnowSystem.ts` | |
| `SJ3LANG` + `LANGBASE.SKI` | `game/i18n` (ICU/JSON) | migracja tekstów; PL+EN na start |
| `SDLPORT`, `SJ3GRAPH`, `SJ3PCX` | `engine/*` (PixiJS) | |
| `HillMaker`, `edithill` | `tools/hill-editor` (web) | |
| `DoCoachCorner` | `game/coach/CoachFeedback.ts` | świetny element do trybu kariery |

## 4. Słownik fińsko-angielski (identyfikatory)

| Fiński (kod) | Znaczenie | Nazwa w nowym kodzie |
|---|---|---|
| `hyppy` | skok | `jump` |
| `maki` / `mäki` | skocznia | `hill` |
| `profiili`, `ProfiiliY` | profil terenu | `hillProfile.groundY(x)` |
| `keula`, `KeulaX/Y` | próg („dziób”) | `takeoffEdgeX/Y` |
| `parru` | belka startowa | `startBar` |
| `ponnistus` | wybicie (licznik ticków) | `takeoffTicks` |
| `ponnphase` | faza animacji wybicia | `takeoffAnimPhase` |
| `lento` | lot | `flight` |
| `lasku` | zjazd / lądowanie / odjazd | `landing` / `outrun` |
| `suksi`, `sukset` | narta, narty | `ski`, `skis` |
| `kulma1` | kąt sylwetki (0–900 ≈ 0–90°) | `bodyAngle` |
| `kulmas` | kąt nart (wychylenie) | `skiPitch` |
| `ssuunta` | kierunek „pływania” nart | `skiWobbleMode` |
| `kulmalaskuri` | min. kąt w locie / licznik animacji na belce | `minBodyAngle` / `barIdleTimer` |
| `matka` | dystans poziomy względem progu | `distX` |
| `kor` (`korkeus`) | wysokość Y (rośnie w dół) | `posY` |
| `height` | wysokość nad terenem | `heightAboveGround` |
| `px` | prędkość pozioma (×0.01 px/tick) | `speedX` |
| `py` | impuls pionowy wybicia | `takeoffImpulse` |
| `pxk` | mnożnik przyspieszenia na rozbiegu | `inrunAccel` |
| `pl`, `plsave` | współczynnik opadania („grawitacja−nośność”) | `fallFactor`, `hill.baseFallFactor` |
| `vxfinal`, `maxspeed` | prędkość maksymalna rozbiegu | `hill.inrunMaxSpeed` |
| `pk` | skala długości | `hill.lengthScale` |
| `kr` | punkt K (m) | `hill.kPoint` |
| `hp` (`hyppypituus`) | długość skoku w dm (krok 5 = 0,5 m) | `distanceDm` |
| `t` | czas lotu | `flightTime` |
| `tuuli`, `voim(a)`, `windy` | wiatr, siła, porywistość | `wind.value`, `wind.strength`, `wind.gustiness` |
| `puuska` | podmuch | `gust` |
| `lumi`, `räntä` | śnieg, deszcz ze śniegiem | `snow`, `sleet` |
| `tyylip` | noty za styl (×10) | `styleScores` |
| `pisteet` | punkty | `points` |
| `kupat` | upadek (0 brak, 1 brak lądowania, 2 złe lądowanie, 3 ryzyko) | `fall` (`FallReason`) |
| `riski` | ryzyko upadku (‰) | `fallRisk` |
| `landing` / `clanding` | sposób lądowania (1 telemark, 2 równonóż) | `landingStyle` |
| `inj`, `injured` | kontuzja (liczba konkursów pauzy) | `injury` |
| `kierros` | seria (−10 trening, −n treningi, 0 kwalifikacje, 1, 2) | `round` |
| `osakilpailu` | konkurs w kalendarzu | `eventIndex` |
| `qual` | status kwalifikacji | `qualification` |
| `sija` | miejsce | `rank` |
| `luett`, `mcluett` | lista startowa / kolejność PŚ | `startList`, `standings` |
| `jarjestys`, `jarjesta5` | sortowanie | `sortBy` |
| `mcpisteet` | punkty Pucharu Świata | `worldCupPoints` |
| `fourpts` | punkty TCS (łączne) | `aggregatePoints` |
| `mcliivi` | koszulka lidera | `leaderBib` |
| `jcup`, `jnimet` | drużynówka, nazwy drużyn | `teamCup`, `teamNames` |
| `koth` | King of the Hill | `kingOfTheHill` |
| `treeni`, `startgate` | trening, belka | `training`, `gate` |
| `nimet`, `haalarit` | nazwiska, kombinezony | `names`, `suits` |
| `paletti`, `tausta`, `etu` | paleta, tło, pierwszy plan | `palette`, `background`, `foreground` |
| `Alusta / Lopeta / Hae / Siirrä / Piirrä / Tulosta / Lataa / Tallenna` | init / end / sample / move / draw / blit / load / save | |
| `tavoite` (goals) | cel odległości | `goal` |
| `mäkiennätys` (HR) | rekord skoczni | `hillRecord` |

## 5. Funkcjonalność do odtworzenia (lista kontrolna parytetu)

- [ ] Skok: belka (animacje „nudzenia się”, plucie!) → zielone światło (700 ticków na start, inaczej DSQ) → rozbieg → wybicie z oknem czasowym → lot ze sterowaniem kątem → telemark/równonóż → odjazd z animacją emocji (zależną od odległości) / upadek.
- [ ] Wiatr zmienny w trakcie skoku + losowe podmuchy (wpływ na narty, sylwetkę, notę).
- [ ] Opady: śnieg (41–190 płatków) / deszcz ze śniegiem (+przyciemnienie śniegu), 50% szans na pogodę bez opadów.
- [ ] Noty: 5 sędziów, odrzucanie skrajnych, odliczenia (krótki skok, równonóż, upadek, podmuch).
- [ ] Punkty za odległość (klasyczne SJ3: 60 pkt w K, 180/K pkt/m).
- [ ] AI 75 zawodników z rozkładem umiejętności zależnym od pozycji na liście, „flop jump”.
- [ ] Puchar Świata: 20 konkursów, kwalifikacje (top-10 PŚ z automatu, 50 do konkursu), seria 1 (50) → seria 2 (30), punkty 100-80-60-50…1, kontuzje.
- [ ] Turniej 4 Skoczni: konkursy 9–12, system KO (25 par + 5 lucky losers), klasyfikacja łączna.
- [ ] Custom Cup (`.SJC`), drużynówka (15×4, 2 serie, 6 konkursów), KOTH (6 wyzwań + własne), trening (belka 1–30, reset wiatru F5).
- [ ] Rekordy skoczni, cele, top-listy, profile (do 20, 10 aktywnych), statystyki.
- [ ] Powtórki (zapis/odczyt, przewijanie, auto-zapis rekordu), intro-replay w menu.
- [ ] Coach Corner — tekstowe podpowiedzi po skoku (wybicie, kąt lotu, lądowanie).
- [ ] Edytor skoczni / dodatkowe skocznie (do 1000), 15 języków, redefinicja klawiszy.

## 6. Zauważone dziwactwa i błędy oryginału

| # | Obserwacja | Decyzja dla portu |
|---|---|---|
| Q1 | Fizyka zależna od FPS (70 Hz) | fixed step 70 Hz |
| Q2 | `grade := round(hp/kr)*10` — zaokrąglenie przed mnożeniem, kroki co 10 | tryb Classic: zachować; Modern: `round(hp*10/kr)` |
| Q3 | Sędzia 1 zawsze daje notę bazową, 2–5: +5/0/−5/−10 (skrzywienie w dół) | Classic zachować; Modern: symetryczny rozrzut |
| Q4 | Punkty: 60 w K dla każdej skoczni (także mamucich); wariant FIS zakomentowany (`lengthpoint`) | dwa zestawy reguł |
| Q5 | Brak rekompensaty za belkę/wiatr (FIS od 2009) | opcja „Modern rules” |
| Q6 | `sqrt(4*wiatr+245)` — ujemne dla wiatru < −61 (chronione `nsqrt`) | clamp |
| Q7 | Powtórka max 1001 klatek, delty pozycji w bajtach | input-log |
| Q8 | `Profiili(x)` zwraca 0 poza [1,1299] | clamp do krawędzi |
| Q9 | „Kumpualastulovarmistus”: CPU wymusza równonóż przy niskim locie | zachować |
| Q10 | Anty-tamper przez sumy kontrolne bitmap i plików | usunąć; serwer weryfikuje |
| Q11 | Kamera skacze o całe piksele, ograniczenia w px (160/864, 100/412) | płynna kamera z look-ahead, ale te same strefy jako baza |

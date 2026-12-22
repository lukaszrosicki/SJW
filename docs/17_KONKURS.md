# 17 — Pojedynczy konkurs z rywalami CPU (Modern)

> Kod: `src/sim/competition/` (czysty, deterministyczny), `src/game/competitionGame.ts`, `src/game/results.ts`, `src/ui/results.ts` + `results.css`.
> Wejście: przycisk **Konkurs** na górnym pasku albo `?mode=comp`. Tylko Modern, na wybranej skoczni. Wzory fizyki bez zmian.

## 1. Format
- Stawka 75: gracz i 74 CPU (SJ3 `NumPl`).
- Kwalifikacje → **50**, na mamucie (**HS ≥ 185**) **40** → seria 1 → **30** → seria 2. Remisy na granicy przechodzą (SJ3 `sija < 51`).
- Kwalifikacje: od najsłabszego do najmocniejszego, gracz ma numer 31–60 z seeda (w SJ3 przy zerowym PŚ skakałby pierwszy). Kolejne serie w odwrotnej kolejności wyników.
- Wynik końcowy = seria 1 + seria 2; finaliści zawsze przed resztą.
- Belka jury: dobierana do skoczni (§6). Wiatr: średnia dnia −1…+1 m/s z seeda, na skok ±0,5 (razem −1,5…+1,5), σ 0,2, podmuchy 0,4/s.
- Bez kontuzji, serii treningowych i zapisu konkursu.

## 2. CPU
Model SJ3 (docs/01 §9, `cpu.ts`): p = pozycja na liście (1 = najlepszy) → `skill`, `reflex`, flop; wybicie `skill` ticków przed progiem; co `reflex` ticków korekta pozy do 50–61; lądowanie według `findLanding(slope)`, losowanie telemark / równonóż, zabezpieczenie przy 4 px. CPU wysyła te same klawisze co gracz (najwyżej jeden na tick), więc skok oglądany i symulowany są identyczne.

**Odchylenia w Modern** (łuk pod koniec jest inny niż w Classic, a przygotowanie lądowania trwa 18–27 ticków):
- próg SJ3 w px jest czytany jako czas: start lądowania, gdy do ziemi ≤ `próg × 2,5` ticków;
- przygotowanie najwyżej 50 przewidywanych ticków przed ziemią (`LAND_TICKS_MAX`, realnie ok. 35): dłuższe szybowanie w pozycji wyprostowanej stromi tor i utwardza lądowanie;
- żadnego lądowania przed 20. tickiem lotu (niski łuk tuż za progiem uruchamiał zabezpieczenie 4 px).

**Dopasowanie do skoczni** (`hillTuning` w `jury.ts`, mierzone raz na tor samymi skoczkami CPU, z cache, ok. 35 ms, najwyżej ok. 60 ms). Te same ticki błędu kosztują 0,2 K na K60, a 0,45 K na K200, więc:
- `ease` (0–1): jaka część błędów SJ3 zostaje na tej skoczni: wybicie `16 − (16 − skill) × ease`, reflex `7 + (reflex − 7) × ease`. Dobrane tak, że miejsca 65–74 lądują średnio na 0,78 K. Małe skocznie 0,9–1 (1 = czysty model SJ3), K120 ok. 0,8, mamuty 0,5–0,7. `skill`, `reflex` i flop losowane są jak w SJ3.
- `safe`: odległość, od której czysty skok ląduje twardo (wysokość równoważna > 5 m), najwyżej HS. Skoczek, który widzi, że leci dalej, ląduje na dwie nogi (ryzyko 3× mniejsze).
- Skracanie skoku wcześniejszym lądowaniem sprawdzone i odrzucone: w fizyce Modern stromi tor i daje więcej upadków.

Nazwiska (`names.ts`): 15 krajów, imię + sylaba + końcówka typowa dla języka, unikalne, najwyżej 9 z kraju; z seeda.

### 2a. Noty CPU i inne formaty
Słabsi CPU tracą na technice do 1 pkt za lot i 2 pkt za lądowanie u sędziego (`cpuStyle`).
Formaty (`createCompetition`): zwykły, KO, **Król skoczni** (co rundę odpada najsłabszy, `king.ts`), **drużynowy** (4 osoby, 8 drużyn w serii 2, `teams.ts`), loty z 4 seriami. Kalendarze: `content/calendars/{ski-flying,team-cup}.json`.

## 3. Trudność (tryb deweloperski)
- Poziom: `wc` p+0 (domyślny) · `coc` p+40 · `fis` p+70 · `jun` p+100 (kariera, docs/23).
- Siła 40–200%: opóźnienie wybicia `16 − skill`, `reflex` i szansa flopa × `100/siła`. Presety: łatwy 70 · średni 100 · trudny 140.
- `?level=wc|coc|fis&diff=easy|medium|hard&strength=85&compseed=1`, panel F1 → Ogólne. Działa od następnego konkursu.

## 4. Obsługa
Ekran startowy: wybór, które skoki CPU oglądać (wszystkie / ostatnia dziesiątka / tylko moje). W skoku CPU: `Enter` pomija, `N` symuluje do mojego skoku. Przed swoim skokiem `+/−` zmienia belkę (tylko belki, które skocznia ma). W swoim skoku zablokowane: Esc, F5, zmiana skoczni, wymuszony wiatr. Odpadnięty może dosymulować resztę (`N` na tabeli). `V` pokazuje powtórkę ostatniego skoku.

## 5. Przeliczniki za wiatr i belkę
Punkty skoku = noty + odległość (SJ3) + wiatr + belka, nie mniej niż 0. Metr = `180/K` pkt (mamut 1,2).
- Wiatr: średni wiatr z ticków lotu × metry na 1 m/s (osobno pod narty i w plecy); pod narty odejmuje, w plecy dodaje.
- Belka: `(belka − belka jury)` × metry na belkę; wyżej odejmuje.
- **Własna belka (krok 4b, przepis FIS):** obniżenie belki przez gracza daje punkty tylko przy skoku na co najmniej 95% HS (`ownGateMinDm`, `ownGatePoints` w `compensation.ts`). Krótszy skok dostaje 0 pkt za belkę. Podwyższenie belki zawsze odejmuje punkty. HUD pokazuje „pkt belka … od X m”.
- **Noty za styl pod K:** jak w SJ3, −0,5 pkt od każdego sędziego za każde pełne 6 m poniżej K+5% (test w `rules4b.test.ts`).
- **Belki według miejsca:** pierwsza (najsłabsza) tercja serii startuje z belki wyższej o ok. 5% K, środkowa o 2,5% K, najlepsza z belki jury (`startGate`, `gateLift`). Ta różnica zawsze się liczy, więc lepsi zyskują punkty. Para KO ma tę samą belkę; drużynowy i Król skoczni: jedna belka.
- **Mamuty (K ≥ 165):** 120 pkt za K i 1,2 pkt za metr, jak w FIS.
- Metry są mierzone raz na skocznię skoczkami CPU z belki jury (wiatr stały ±1,2 m/s, belka +3); wcześniejszy pomiar zaniżał wiatr o 10% na K120 i do 40% na mamutach. Ręcznie: w pliku paczki `"modernComp": { "headwind": 5, "tailwind": 6, "gate": 2 }`.

| skocznia | K15 | K40 | K90 | K120 | K185 | K240 |
|---|---|---|---|---|---|---|
| m na 1 m/s pod narty | 0,05 | 0,73 | 3,02 | 5,05 | 12,40 | 20,63 |
| m na 1 m/s w plecy | 0 | 0,68 | 2,81 | 5,00 | 10,94 | 17,71 |
| m na belkę | 0,17 | 0,40 | 1,67 | 2,15 | 3,94 | 5,06 |

Trening punktuje po staremu. Punktacja Modern FIS (MF1) nadal w backlogu.

## 6. Kalibracja
Średnie odległości (× K) i upadki, poziom `wc` 100%, belka jury, wiatr średni ±1 m/s; 28 skoczni paczki i 44 losowe z generatora (K20–225, HS/K 1,05–1,25), po 1000 skoków na grupę. W nawiasie rozrzut między skoczniami.

| miejsca | przedtem | teraz | upadki przedtem (maks.) | upadki teraz (maks.) |
|---|---|---|---|---|
| 1–10 | 1,00 (0,99–1,01) | 1,01 (0,96–1,04) | 3,0% (28%) | 0,5% (2,3%) |
| 31–40 | 0,85 (0,78–0,89) | 0,89 (0,87–0,91) | 0,3% | 0,3% (0,6%) |
| 65–74 | 0,68 (0,52–0,79) | 0,78 (0,77–0,80) | 0,2% | 0,2% (0,8%) |

Niższe poziomy na skoczniach paczki (miejsca 1–10 / 31–40 / 65–74):

| poziom | przedtem | teraz |
|---|---|---|
| `coc` | 0,87 / 0,73 / 0,57 | 0,90 / 0,81 / 0,69 |
| `fis` | 0,76 / 0,61 / 0,49 | 0,82 / 0,72 / 0,61 |
| `jun` | 0,63 / 0,52 / 0,44 | 0,74 / 0,64 / 0,54 |

**Belka jury** (`juryGateFor`): belka, przy której średnia CPU z miejsc 1–10 (40 prób, wiatr −1,5…+1,5 m/s) wypada najbliżej celu, ale tylko dopóki ich średnie ryzyko upadku nie przekracza 1,6%.
- Cel to K, jak w SJ3 (czołówka Classic ląduje na 0,96–1,07 K). Gdy HS jest daleko (HS/K > 1,11), cel to 0,9 HS, najwyżej 1,03 K.
- Gdy HS jest blisko K, belka schodzi niżej, najdalej do średniej ok. 0,95 K. Dotyczy to skoczni z HS/K do ok. 1,09 i K od 130 w górę (średnia 0,95–0,98 K). W paczce tylko Innsbruck (K120 HS128): 0,97 K, upadki 1,4% zamiast ok. 10%.
- Skocznia może podać belkę ręcznie (`CompetitionHill.juryGate`).

Test: `src/sim/competition/bands.test.ts` (przekrój: K20–K225, paczka i generator, ciasne HS/K). Tabela na belce domyślnej bez wiatru: `COMP_REPORT=1 npx vitest run src/sim/competition/report.test.ts --disableConsoleIntercept`.

## 7. Menu startowe i wygląd
- Gra otwiera się menu pełnoekranowym (`src/ui/menu.ts`, `menuArt.ts`, `menu.css`, krok 4b): Trening, Konkurs, Puchar Świata, Turniej 4 Skoczni, Kontynuuj, Klasyfikacje, Profile skoczków, wygląd. ↑/↓, ←/→ (zmiana wartości), Enter, Esc albo mysz. Trening i konkurs mają wybór skoczni. Nazwa „SKI JUMP 2027” jest robocza (docs/14).
- **Linie na skoczni (krok 4b, `src/game/hillLines.ts`):** pomarańczowa „do prowadzenia”, zielona „do awansu” (kwalifikacje i 1. seria, bez zwolnionych), niebieska „do wygrania pary” (KO, 1. seria) i czerwony proporczyk rekordu skoczni (wektorowy, `recordFlag.ts`). Te same kolory mają wiersze HUD. Linie znikają po pobiciu rekordu i gdy skoczek nie siedzi na belce.
- **Strój w konkursie:** człowiek skacze w stroju ze swojego profilu, CPU w klasycznym stroju SJ3 (`CPU_LOOK`). Nowe profile dostają inne stroje niż CPU.
- **Release:** `npm run build` daje grę bez panelu deweloperskiego (F1), bez edytora i bez parametrów URL (`src/devMode.ts`, `DEV_TOOLS`). Build z narzędziami: `npm run build:dev` (`--mode devtools`).
- Powrót: Esc na belce w treningu, Esc na tabeli w konkursie, przycisk „Menu” na górnym pasku.
- Linki deweloperskie (`?mode=`, `?hill=`, `?draft=1`) omijają menu.
- HUD i tabele: domyślnie skórka **smooth**. Retro (pikselowa) tylko po przełączeniu w menu (zapamiętane, `sj2027.hud`) albo `?hud=pixel`.

## 8. Turniej 4 Skoczni
> Od kroku 4 turniej działa na silniku sezonu (kalendarz `content/calendars/four-hills.json`, hot-seat, zapis `sj2027.fourhills`). Pełny opis w [docs/19](19_PUCHAR_SWIATA.md). Niżej pierwotny opis formatu; KO bez zmian, poza tym, że od 2. konkursu top 10 PŚ ma pewny awans do serii 1.
- Cztery konkursy (format z §1): Oberstdorf, Garmisch-Partenkirchen, Innsbruck, Bischofshofen. Ci sami zawodnicy; numer gracza, wiatr i skoki są losowane osobno na każdej skoczni z seeda turnieju. Trudność zapisana przy starcie.
- **Klasyfikacja turnieju:** suma punktów z 1. i 2. serii (bez kwalifikacji; kto nie wszedł do serii 2, ma jedną serię).
- **System KO** (SJ3: `dokosystem`), tylko w turnieju: dokładnie 50 z kwalifikacji, pary 25–26, 24–27 … 1–50 w tej kolejności, w parze najpierw gorszy z kwalifikacji. Dalej 25 zwycięzców (przy remisie lepszy z kwalifikacji) i 5 „lucky losers” (LL w tabeli). Seria 2 w odwrotnej kolejności wyników. Po kwalifikacjach tabela par; w 1. serii HUD pokazuje rywala, a po jego skoku odległość i punkty.
- **Puchar Świata** z tych czterech konkursów: SJ3 (docs/01 §10) 100, 80, 60, 50, 45, 40, 36, 32, 29, 26, 24, 22, 20, 18, 16, 15…1 dla uczestników finału (top 30).
- Po konkursie: wyniki końcowe → klasyfikacja turnieju → Puchar Świata → następna skocznia. Odpadnięcie z konkursu nie kończy turnieju. Wszyscy skaczą kwalifikacje.
- Zapis po każdym zakończonym konkursie (`localStorage`, `sj2027.tournament`); przerwany konkurs zaczyna się od nowa z tym samym seedem.
- Kod: `src/sim/competition/tournament.ts` (czyste dane), `src/game/tournamentGame.ts`.

## 9. Skocznie turnieju
Paczka `public/hills/pack/`, generowane przez `npm run hills` (generator skoczni z kroku 3, [21_GENERATOR_SKOCZNI.md](21_GENERATOR_SKOCZNI.md)). To profile „w stylu”, nie kopie obiektów.

| skocznia | K / HS | różnica | metry na 1 m/s pod narty / w plecy | na belkę |
|---|---|---|---|---|
| Oberstdorf | 115 / 138 | profil standardowy | 4,42 / 4,17 | 2,06 |
| Garmisch-Partenkirchen | 115 / 138 | stromszy, krótszy najazd | 4,25 / 4,08 | 2,25 |
| Innsbruck | 110 / 132 | wybieg pod górę | 4,08 / 4,08 | 2,06 |
| Bischofshofen | 120 / 144 | długi, płaski najazd | 4,58 / 4,42 | 2,19 |

Pomiar CPU (poziom wc 100%, seed 5, kwalifikacje): najdłuższe skoki ≈ HS−20 m, mediana ≈ K−21 m, upadki 0–1 na 75.

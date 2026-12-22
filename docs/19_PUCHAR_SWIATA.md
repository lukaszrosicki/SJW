# 19 — Puchar Świata (sezon), Turniej Czterech Skoczni i loty

> Krok 4 planu release'u (docs/18). Kod: `src/sim/competition/season.ts` (czysty, deterministyczny), `src/sim/competition/competition.ts` (hot-seat, zwolnienia), `src/game/seasonGame.ts`, `src/game/calendars.ts`, `src/game/results.ts` (tabele), `src/main.ts` (menu). Kalendarze: `content/calendars/*.json`.
> Tylko Modern. Wzory fizyki bez zmian. Format pojedynczego konkursu: docs/17.

## 1. Sezon
- Kalendarz to lista konkursów na skoczniach z paczki. Każdy konkurs ma format z docs/17 §1: kwalifikacje → 50 (mamut: 40) → 30.
- W całym sezonie startują ci sami zawodnicy CPU (nazwiska z seeda sezonu). Wiatr, skoki i numery startowe są losowane osobno dla każdego konkursu (`eventSeed`). Trudność jest zapisana przy starcie sezonu.
- **Klasyfikacja generalna PŚ:** punkty SJ3 (docs/01 §10) za miejsca 1–30 finału: 100, 80, 60, 50, 45, 40, 36, 32, 29, 26, 24, 22, 20, 18, 16, 15…1. Kolumna „zw.” liczy zwycięstwa.
- **Remisy:** wspólne miejsce, jak SJ3 `sija`, w każdej klasyfikacji. Remisujących porządkuje numer zawodnika.

## 2. Zwolnienie z kwalifikacji (SJ3: `qual=2`, SJ3.PAS ok. 5315–5400)
- **Zasada do wyboru (krok 4b):** przy starcie Pucharu Świata menu „Gracze” ma pozycję „Kwalifikacje” (←/→). Wybór jest zapamiętany w `sj2027.qualiRule` i zapisany w sezonie (`SeasonState.qualiRule`). Warianty:
  - **FIS — wszyscy** (`fis`, domyślny): nikt nie jest zwolniony, także w TCS;
  - **bez czołowej 10** (`top10`, jak SJ3) i **bez czołowej 15** (`top15`): zwolnienie w każdym konkursie;
  - **bez czołowej 10/15 tylko w TCS** (`top10-tcs`, `top15-tcs`): zwolnienie tylko w turnieju KO, w pozostałych konkursach kwalifikują się wszyscy.
  Samodzielny Turniej 4 Skoczni i stare zapisy bez pola mają `top10`. Podtytuł kalendarza pokazuje zasadę sezonu.
- Obowiązuje od 2. konkursu: top N PŚ z punktami (N = 10 albo 15). Remis na N-tym miejscu też się liczy, wtedy zwolnionych jest więcej.
- **Konkurs bez KO:**
  - zwolnieni nie skaczą kwalifikacji;
  - z kwalifikacji awansuje `50 − zwolnieni` (mamut: `40 − zwolnieni`), remis na ostatnim miejscu przechodzi;
  - w tabeli kwalifikacji zwolnieni są dopisani pod listą z oznaczeniem **PŚ**.
- **Odchylenie od SJ3:** w SJ3 zwolnione CPU skakały kwalifikacje bez znaczenia dla wyniku, a człowiek mógł je pominąć (`skipquali`). Tu nikt zwolniony nie skacze kwalifikacji, poza konkursami KO.
- **Kolejność kwalifikacji od 2. konkursu** (SJ3 `mcluett`, pętla `downto`): najpierw zawodnicy bez punktów PŚ, od najsłabszego na liście siły (ludzie w środku), potem według PŚ od końca. Lider skacze ostatni.
- **Seria 1 bez KO:** najpierw kwalifikanci w odwrotnej kolejności wyników kwalifikacji, potem zwolnieni w odwrotnej kolejności PŚ.

## 3. Cykle w kalendarzu (Turniej Czterech Skoczni)
- Cykl to kolejne konkursy kalendarza z tym samym `tour`. Walidacja odrzuca cykl przerwany innym konkursem.
- **Turniej Czterech Skoczni** (`ko: true`) ma system KO z docs/17 §8:
  - wszyscy, także zwolnieni, skaczą kwalifikacje;
  - do serii 1 wchodzi dokładnie 50: zwolnieni plus najlepsi pozostali z kwalifikacji;
  - pary 25–26 … 1–50 według kolejności tych 50 w kwalifikacjach (SJ3 `dokosystem`);
  - dalej 25 zwycięzców par i 5 „lucky losers”.
- **Klasyfikacja cyklu:** suma punktów 1. i 2. serii z jego konkursów. Kwalifikacje się nie liczą, a kto nie wszedł do 2. serii, ma jedną serię. Punkty PŚ zbierane są równolegle.
- **Samodzielny „Turniej 4 Skoczni”** z menu to kalendarz `four-hills.json` na tym samym silniku. Ma osobny slot zapisu.

## 4. Loty
- Konkurs na skoczni z HS ≥ 185 (`FLYING_HS`) jest konkursem lotów. Z kwalifikacji awansuje 40 (docs/17 §1).
- **Klasyfikacja lotów:** punkty PŚ zdobyte w konkursach lotów. Nazwa tabeli to „Klasyfikacja lotów”, bez nazwy trofeum (docs/14).

## 5. Format kalendarza
```json
{
  "version": 1,
  "id": "world-cup",
  "name": "Puchar Świata 2026/27",
  "note": "opis w menu",
  "tours": {
    "four-hills": { "name": "Turniej Czterech Skoczni", "ko": true },
    "planica": { "name": "Planica", "sharedQuali": true }
  },
  "events": [ { "hill": "pack-oberstdorf", "tour": "four-hills" }, { "hill": "pack-planica", "tour": "planica" } ]
}
```
- `hill` to id definicji skoczni w grze, czyli `pack-<id paczki>`. `tour` to klucz z `tours`.
- Menu pokazuje tylko kalendarze, których wszystkie skocznie gra zna w Modern.
- Przy starcie sezonu kalendarz jest „rozwiązywany” do zapisu (nazwa, K, HS, cykl, loty). Zmiana pliku nie psuje więc zapisanego sezonu.
- `time` (krok 4b): pora dnia konkursu, `day`, `dusk` albo `night`. Bez niej pora wynika z seeda sezonu (ok. 45% dzień, 20% zmierzch, 35% wieczór, `timeFromSeed` w `src/sim/competition/timeOfDay.ts`). Pojedynczy konkurs bierze porę z seeda konkursu. Gra oświetla skocznię stylem tej pory w porze roku skoczni (zima/lato). W treningu wraca własne światło skoczni. Jawny `?light=` wygrywa. Kalendarz ma kolumnę „pora”. Stare zapisy bez pory: dzień.
- `sharedQuali` (krok 4b): kolejne konkursy cyklu mają jedne kwalifikacje (Planica). Pierwszy konkurs je rozgrywa, następne biorą ten sam wynik (`SharedQuali` w `Competition`, `SeasonState.quali`). Tabela: „WYNIKI KWALIFIKACJI (WSPÓLNE)”.
- **Kalendarze (krok 4b, id skoczni z docs/19_KALENDARZ_PS):**
  - `world-cup.json`: 30 konkursów na 18 skoczniach, po dwa na skoczni, TCS po jednym (KO), Lahti 1 NH + 1 LH, loty w Vikersund i Planicy (Planica ze wspólnymi kwalifikacjami i własną klasyfikacją);
  - `four-hills.json`: samodzielny turniej na Oberstdorf, Garmisch, Innsbruck, Bischofshofen.
  Skocznie `pack-<id>` buduje krok 3 (`npm run hills`, [21_GENERATOR_SKOCZNI.md](21_GENERATOR_SKOCZNI.md)); skocznie zastępcze `k120` i `test-k95/130/185` są usunięte. `short-test.json` usunięty; testy używają skoczni z `src/sim/modern/fixtures`.

## 6. Hot-seat
- Od 1 do 4 ludzi w jednym sezonie. Mają id 0, −1, −2, −3, a CPU 1…75−n: odpadają najsłabsi, więc stawka zawsze liczy 75.
- Każdy człowiek dostaje z seeda numer startowy 31–60 w pierwszej liście startowej.
- Gracze skaczą na zmianę na tej samej klawiaturze. HUD pokazuje nazwisko i miejsce tego, kto jest na belce.
- `N` symuluje skoki CPU do następnego człowieka. Gdy wszyscy ludzie odpadli, `N` na tabeli symuluje resztę konkursu.
- Oglądanie „tylko moje” znaczy: tylko skoki ludzi.
- Tabele wyróżniają wszystkich ludzi. W podpisach są miejsca każdego z nich, np. „ŁUKASZ 2. · BRAT 6.”.
- **Profile skoczków (krok 4b, `src/game/profiles.ts`):** imię, nazwisko (do 14 znaków), kraj (3 litery) i strój z garderoby (zestaw, kombinezon, narty, kask, rękawice). Zapis w `sj2027.profiles` (`version: 1`). Menu „Profile skoczków” dodaje, edytuje i usuwa profile.
- Menu „Gracze”: dla każdego gracza wybór profilu (←/→), „Dodaj gracza”, „Profile skoczków…” i „Start” (w pojedynczym konkursie: „Wybór skoczni”). Ostatni skład jest zapamiętany (`sj2027.hotseat`). Stary klucz `sj2027.players` nie jest czytany.

## 7. Zapis i wznowienie
- Sezon PŚ jest zapisywany pod kluczem `sj2027.season`, samodzielny turniej pod `sj2027.fourhills` (`localStorage`). Format ma `version: 1`.
- Zapis następuje po każdym zakończonym konkursie. Przerwany konkurs zaczyna się od nowa z tym samym seedem.
- Zapisu nie da się wczytać, gdy:
  - jest uszkodzony;
  - ma inną wersję;
  - sezon jest zakończony.
  W menu nie ma wtedy „Graj dalej”.
- Menu „Graj dalej: Puchar Świata” pokazuje konkurs x z y i graczy. Wznowienie zaczyna się od kalendarza i klasyfikacji.
- Stary zapis turnieju (`sj2027.tournament`, przed krokiem 4) nie jest już czytany.

- **Kopia zapisów:** Ustawienia → „Kopia zapisów…” zapisuje wszystkie klucze `sj2027.*` (kariery, sezon, turniej, skoczkowie, rekordy, ustawienia; bez szkiców edytorów) do jednego pliku JSON i wczytuje go z pytaniem przed zastąpieniem (`src/game/backup.ts`).

## 8. Ekrany
- **Start lub wznowienie sezonu:** kalendarz → PŚ (od 2. konkursu) → klasyfikacja cyklu (w trakcie cyklu) → lista startowa.
- **Po konkursie:** wyniki końcowe → PŚ → klasyfikacja cyklu (po konkursie cyklu) → klasyfikacja lotów (po mamucie) → kalendarz.
- **Kalendarz** pokazuje dla każdego konkursu: nr, skocznię, K i HS, cykl lub „loty”, zwycięzcę i miejsca ludzi. Następny konkurs jest wyróżniony.
- **Koniec cyklu (krok 4b):** tabela TCS i lotów po ostatnim konkursie cyklu ma dopisek „· WYNIK KOŃCOWY”, a PŚ po sezonie „KLASYFIKACJA KOŃCOWA”. Po sezonie pokazywane są wszystkie klasyfikacje (`allClassifications`).
- **Menu „Klasyfikacje”:** przegląd PŚ, każdego rozpoczętego cyklu, lotów i kalendarza z zapisanego sezonu (także zakończonego, `loadAnySeason`). Enter: dalej, Esc: powrót.
- **KO:** zwolnieni z kwalifikacji mają w tabeli kwalifikacji znak „PŚ”. Lucky loserzy mają „LL” w tabeli 1. serii, w wynikach końcowych i w HUD.
- **Wyniki poszczególnych konkursów (1.0, jak w Skokach 2002):** klasyfikacja PŚ i cyklu ma kolumnę na każdy konkurs (skrót skoczni): w PŚ punkty, w cyklu nota. Podium ma złote, srebrne lub brązowe tło, brak startu to „–”. Lp., nazwisko i suma stoją przy przewijaniu w bok (←/→).
- **Statystyki sezonu:** zwycięstwa, podia, „dziesiątki”, najlepsze i średnie miejsce, seria zwycięstw i najdłuższy skok każdego zawodnika oraz Puchar Narodów (`src/game/stats.ts`). Najdłuższy skok stoi w zapisie jako `EventEntry.best` (nieobowiązkowe pole, stare zapisy czytają się bez zmian).
- **Menu:** „Graj dalej” wznawia zapisany sezon lub turniej, „Wyniki i statystyki” to przegląd bez grania.
- Wszystkie tabele to zwykłe `ResultsView` w istniejącym oknie wyników.
- Dev: `?autojump=1` oddaje skoki ludzi mózgowi CPU (pozycja 37 na liście siły), a `Enter` je pomija. Służy do szybkiego przejścia sezonu.

## 9. Testy
- `src/sim/competition/season.test.ts`:
  - punkty;
  - zwolnienia, w tym remis na 10. miejscu, limity 50/40 i KO z dokładnie 50;
  - klasyfikacje cyklu i lotów;
  - remisy;
  - walidacja kalendarza;
  - hot-seat i determinizm całego sezonu;
  - zapis.
- `src/game/season.test.ts`:
  - kalendarze z `content/` na skoczniach paczki;
  - skrócony sezon z dwoma ludźmi przez zapis;
  - kolejność tabel;
  - pary KO.
- `src/game/competition.test.ts`: `N` zatrzymuje się przy każdym człowieku, tabele przed listą startową, autojump.

## 10. Znane ograniczenia
- Rekord skoczni to najdłuższy ustany skok kogokolwiek: gracza i CPU, także z symulacji w tle (`Competition.onJump` → `TrainingSession.noteRecord`).
- CPU na mamucie K185 lądują krócej niż na K120: mediana ok. 141 m, najdłuższe ok. 188 m przy HS 222. To ta sama kalibracja co na testowym K185 z generatora (docs/17 §6 nie obejmuje mamutów). Do sprawdzenia razem z docelowymi skoczniami kroku 3.
- Brak kontuzji, serii treningowych i koszulki lidera (SJ3).

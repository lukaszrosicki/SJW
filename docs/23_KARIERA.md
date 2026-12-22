# 23 — Tryb kariery (projekt)

> Status: **zaakceptowane 2026-12-10** (decyzje 1–11 z §13). Wartości w tabelach to domyślne — zmień je tu, a kolejne kroki (K1–K10 z docs/22 §C) wezmą je z tego pliku.
> Bazuje na: sezon PŚ [docs/19_PUCHAR_SWIATA.md](19_PUCHAR_SWIATA.md) (`season.ts`, kalendarze JSON, zapis `version: 2`; migracja z 1 scala dawne typy sprzętu i zwraca pieniądze za model kupiony dwa razy), konkurs [docs/17_KONKURS.md](17_KONKURS.md) (poziomy trudności `wc`/`coc`/`fis`). Wzory fizyki bez zmian; umiejętności i sprzęt wchodzą jako modyfikatory (`ModernMods`, [docs/10](10_FIZYKA_MODERN.md) §3, §6).

## 1. Idea w 5 zdaniach
Gracz zaczyna jako junior i gra sezon po sezonie. Na końcu każdego sezonu miejsce w klasyfikacji generalnej decyduje o awansie, utrzymaniu albo spadku. Na szczycie jest Puchar Świata, a w nim co roku wydarzenia specjalne (IO, MŚ, MŚ w lotach). Każdy sezon to istniejący silnik sezonu (`season.ts`) z innym kalendarzem i poziomem CPU. Gracz rozwija zawodnika treningiem pod okiem trenerów i kupuje coraz lepszy sprzęt. Kariera trwa, dopóki gracz jej nie zakończy lub zawodnik nie skończy 40 lat (z trenerem-długowiecznością do 45).

## 2. Poziomy

| Poziom | id | Skocznie (K) | Konkursów w sezonie | Poziom CPU (docs/17 §3) | Stawka |
|---|---|---|---|---|---|
| Juniorzy | `jun` | K30–K80 (skocznie rosną w trakcie sezonu) | 8 (8 skoczni × 1) | **nowy:** p+75 | 75 |
| Puchar Międzynarodowy | `fis` | K85–K105 | 12 (8 skoczni, 4 dwa razy) | p+50 | 75 |
| Puchar Kontynentalny | `coc` | K90–K125 | 14 (7 × 2) | p+25 | 75 |
| Puchar Świata | `wc` | K90–K130 + mamuty | 30 (`world-cup.json`, w tym TCS i loty) | p+0 | 75 |

- Format konkursu na każdym poziomie jak docs/17 (kwalifikacje → 50 → 30). Na juniorach i Puchar Międzynarodowy bez zwolnień z kwalifikacji (`qualiRule: fis`), w COC i PŚ wybór jak w docs/19 §2 (domyślnie `top10`).
- Siła CPU (40–200%) wybierana raz na starcie kariery: łatwy 70 · średni 100 (domyślny) · trudny 140. Poziom (`jun`/`fis`/`coc`/`wc`) dodaje przesunięcie p. Wymaga dopisania `jun` do kodu (K1/K3).
- Juniorzy: `qualiRule` bez TCS, bez lotów, bez KO. Puchar Międzynarodowy i COC: bez lotów i bez KO.
- Stawka CPU każdego sezonu jest losowana z seeda sezonu (jak dziś). **Bez symulacji karier CPU.** Opcja na później: 10 „rywali” z imienia przechodzi z graczem przez poziomy (ciągłość nazwisk).

## 3. Awans i spadek (koniec sezonu)
Decyduje miejsce w **klasyfikacji generalnej sezonu** poziomu (punkty jak docs/19 §1, remis = wspólne miejsce).

| Z poziomu | Awans | Utrzymanie | Spadek |
|---|---|---|---|
| Juniorzy | miejsca 1–10 → Puchar Międzynarodowy | 11–75: kolejny sezon juniorski | brak |
| Puchar Międzynarodowy | 1–8 → COC | 9–75 | brak (najniższy poziom „dorosły”) |
| COC | 1–5 → PŚ | 6–60 | 61–75 → Puchar Międzynarodowy |
| Puchar Świata | — | 1–50 | 51–75 → COC |

Dodatkowe reguły:
- **Wiek juniora:** start w wieku 16 lat, juniorem można być maks. 3 sezony. Po trzecim sezonie awans do Puchar Międzynarodowy z urzędu, niezależnie od miejsca.
- **Nie można awansować dwa razy w sezonie** i nie ma awansu w trakcie sezonu (opcja do rozważenia: zaproszenie do 1 konkursu PŚ dla lidera COC po ⅔ sezonu).
- Po spadku z PŚ gracz może wrócić tym samym progiem (COC miejsca 1–5).
- Awans/spadek zawsze pokazywany na ekranie podsumowania sezonu (§9) z progiem, np. „do awansu zabrakło 3 miejsc”.

## 4. Kalendarz roku i wydarzenia specjalne
Sezon ma numer = rok jego końca (sezon 2026/27 → 2027).

| Wydarzenie | Kiedy | Kto startuje | Skocznie / format |
|---|---|---|---|
| **MŚ** (mistrzostwa świata) | lata nieparzyste | tylko poziom PŚ, po kwalifikacji krajowej (§4.1) | skocznia normalna (K ≈ 90–100) + duża (K ≈ 120–130), 2 osobne konkursy indywidualne, format docs/17 (kwalifikacje → 50 → 30 → 2. seria) |
| **IO** (igrzyska) | lata 2030, 2034… (co 4) | jak MŚ | normalna + duża, jak MŚ; w tym roku **nie ma** MŚ |
| **MŚ w lotach** | lata parzyste (także w roku IO) | jak MŚ | mamut HS ≥ 185, kwalifikacje → 40 → **4 serie** (po 2 seriach cięcie do 30) |

- Wydarzenia są **wstawką w kalendarzu PŚ** (po konkursie nr N z kalendarza), nie osobnym trybem. Domyślnie: MŚ po konkursie 22, IO po 20, loty po 26 (przed finałem w Planicy). Do zmiany w pliku kalendarza.
- **Punkty PŚ za nie dostaje się żadne** (wydarzenia nie liczą się do klasyfikacji generalnej). Wynik to **medal / miejsce** zapisane w historii i w „Hall of fame”.
- Skocznie wydarzeń: z paczki, rotacyjnie (normalna: `lahti-nh`, potem inne K ≥ 90; duża: rotacja po skoczniach PŚ; loty: `vikersund` ↔ `planica`). Nie dorabiamy nowych skoczni ani grafiki.

**MŚ juniorów** (co rok po 5. konkursie, ligi juniorów i FIS, wiek do 20 lat): skocznia normalna i drużynówka. MŚ i IO kończy konkurs drużynowy na dużej skoczni.

### 4.1 Kwalifikacja do IO/MŚ/lotów
- Limit krajowy: **4 zawodników z kraju**. Gracz ma kraj z profilu (docs/19 §6).
- Gracz startuje, jeśli w momencie wydarzenia jest w **czołowej czwórce swojego kraju** w klasyfikacji PŚ (CPU mają kraje z `names.ts`). Gdy gracz jest na poziomie PŚ, ale poza czwórką: konkurs pomija (opcja „symuluj i obejrzyj wynik”).
- Poniżej PŚ: brak startu („dzika karta” — pkt 11 w §13, nie w pierwszej wersji).
- Pozostałe miejsca w stawce (do 75) zajmują CPU, stawka z seeda wydarzenia, poziom `wc`.

## 5. Umiejętności i trening
**Zasada:** statystyki zawodnika realnie zmieniają jego skoki, a nie tylko „formę”. Perfekcyjnie wykonany skok juniora ze statami juniora ma w PŚ lądować w dolnej ćwiartce stawki (cel testowy K2: bot `ideal` ze statami startowymi w konkursie `wc` kończy na miejscach ≥ 55 z 75). Ręczna precyzja gracza jest mnożnikiem, ale sufitem jest poziom statystyk. Poziomy CPU (§2) bez zmian.

### 5.1 Umiejętności (0–100)
| Umiejętność | Wpływ na skok (przez `ModernMods`, współczynniki, nie wzory) |
|---|---|
| **Rozbieg** | prędkość na progu (`speedMul`/`speedAdd`) |
| **Wybicie** | siła wybicia (`vPerp`) i szerokość okna dobrego wybicia |
| **Lot** | nośność i opór w locie (L/D), stabilność pozy |
| **Lądowanie** | okno telemarku, szansa upadku, noty za styl |
| **Kondycja** | spadek formy w serii 2 i w kolejnych konkursach, tempo regeneracji |

- Start kariery ok. 25–35 na umiejętność, „sufit” PŚ ok. 85–95. Rozstaw ligi: typowy zawodnik juniorów ≈ 40, Puchar Międzynarodowy ≈ 55, COC ≈ 70, PŚ ≈ 85. Stąd zasada „zjadany na śniadanie” — kalibruje K2 na botach (tabela jak docs/17 §6).
- Mapowanie statystyk na parametry i kalibracja: K2. Fizyka (wzory) bez zmian; skala wpływu dobrana tak, by najlepsze statystyki dawały ok. +45% odległości względem początkowych.

### 5.2 Trening
- Waluta: **punkty treningowe (PT)** za konkurs (według miejsca i poziomu) oraz pula na przerwę między sezonami. Gracz rozdziela PT na umiejętności (plan treningu na sezon: 1 główny i 1 poboczny cel).
- Przyrost = PT × **mnożnik trenera** × **krzywa wieku** × malejące przyrosty (im wyższa statystyka, tym drożej).
- **Co jeszcze wpływa na rozwój** (do wyboru, domyślnie pierwsze 3):
  1. trener i jego cechy (§7),
  2. wiek — szczyt 24–30; po 31 spadek (start i kondycja szybciej, technika i lot wolniej),
  3. forma — seria dobrych wyników daje krótki bonus do PT (maks. ×1,2),
  4. doświadczenie na typie skoczni (małe, mamut) — opcja, mały bonus, tylko jeśli nie skomplikuje UI,
  5. budżet (kasa) — decyduje, kogo stać na trenera, ale nie daje statystyk wprost.
- Brak kontuzji (jak w docs/17).

## 6. Sprzęt (jak Skoki 2002, bez woskowania)
Cztery sloty: **narty, kombinezon, kask, buty**. Sprzęt kupuje się za kasę (§8), kilka sztuk w magazynie, zakłada się przed konkursem.

| Slot | Główny wpływ | Koszt-wymiana (żeby nie było jednego zwycięzcy) |
|---|---|---|
| Narty | Rozbieg (ślizg), Lot (nośność), Lądowanie | |
| Kombinezon | Lot (L/D) | |
| Kask | Lot (mniejszy opór) | |
| Buty | Wybicie, Lądowanie | |

- Jeden rodzaj sprzętu na kategorię, 8 modeli (T1–T8) o własnych nazwach, każdy w 8 kolorach (bez typów narty długie/zwrotne itp.). Premia modelu = T/8.
- Ceny T1–T8: 600 · 1200 · 2500 · 4500 · 8000 · 14 000 · 24 000 · 40 000.
- Wygląd: T1–T2 gładkie jednokolorowe (T1 stonowane), T3–T4 żywe lub z prostym akcentem, wzory od T5, gradienty i złoto od T6. Najlepszy kombinezon domyślnie nie jest złoty.
- **Licencja ligi:** na juniorach dostępne T1–T3, Puchar Międzynarodowy T1–T5, COC T1–T6, PŚ T1–T8. Wyższe poziomy otwiera sam awans.
- Efekt sprzętu na skoku: do ok. 35% łącznego możliwego wzrostu (reszta to umiejętności). Sprzęt nie zastąpi statystyk.
- **Zużycie:** brak (prostota). Ceny rosną wykładniczo, T8 to ok. 1 sezon nagród z PŚ.
- Sprzęt wpływa tylko na wyniki w karierze (trening i konkurs poza karierą bez zmian).
- **Komplet** (zajęte wszystkie 4 sloty): poziom kompletu to najniższe T z noszonych; rzeczy z tego poziomu liczą się o pół T lepiej (maks. 1 na umiejętność, przy T8 bez zysku), a zmęczenie po konkursie rośnie o 20% mniej (`SET_FATIGUE`). Lepsza pojedyncza rzecz nigdy nie psuje kompletu. Zapis bez zmian.
- **Belka w niższych ligach:** jury liczy belkę dla czołówki PŚ, więc w karierze dodaje do niej 8 (juniorzy), 6 (FIS) lub 5 (COC) pozycji (`CAREER_GATE_LIFT`). Dobry skok początkującego sięga wtedy ok. 0,85 K zamiast 0,75 K; rywale ruszają z tej samej belki.
- W sklepie zysk w metrach: skok wzorcowego bota `good` z domyślnej belki, bez wiatru, zmęczenia i innowacji (`src/game/gearPreview.ts`).

## 7. Trenerzy (sztab)
- **Sztab: 1 trener główny + 1 asystent.** Trener ma poziom 1–5 (mnożnik PT, §5.2), pensję na sezon i kontrakt 1–3 sezony. Lepsi pojawiają się na rynku dopiero na wyższych poziomach i dopiero po osiągnięciu reputacji (wyniki).
- Każdy trener ma **cechę**; dobrane tak, żeby nie było jednej wygrywającej taktyki:

| Cecha | Efekt | Cena / wada |
|---|---|---|
| **Mentor młodych** | PT ×1,5 do 24. roku życia | po 25. roku bez bonusu |
| **Technik** | PT ×1,3 w Wybiciu i Lądowaniu, mniejsze ryzyko kontroli sprzętu (−30%) | wolniejszy Rozbieg/Kondycja |
| **Fizjolog** | PT ×1,3 w Rozbiegu i Kondycji, wolniejszy spadek po 31 | drogi |
| **Innowator** (tylko PŚ, top) | **innowacje sprzętowe** (§7.1) | ryzyko dyskwalifikacji, wysoka pensja |
| **Szkoła długowieczności** (np. trener z Azji) | po ≥ 3 sezonach współpracy opóźnia spadek o 3 lata i podnosi limit wieku kariery do 45 | brak bonusu wzrostu dla młodych (×0,9) |
- Asystent daje połowę efektu cechy.

### 7.1 Innowacje (trener-innowator, tylko Puchar Świata)
- Co kilka konkursów trener proponuje **innowację**: tymczasowy modyfikator sprzętu na **3–5 konkursów** (np. „nowy krój kombinezonu”: Lot +, ryzyko +; „nowa geometria nart”: Rozbieg +). Zysk: ok. +1,5–3% odległości.
- **Ryzyko dyskwalifikacji (kontrola sprzętu):** w każdym konkursie z aktywną innowacją szansa DQ 6–15% (zależnie od innowacji), ×2 na IO/MŚ (ostre kontrole), −30% przy trenerze-technicku. DQ = 0 punktów w tym konkursie. Druga DQ w sezonie = konkurs zawieszenia (symulowany jako nieobecność).
- Gracz **widzi ryzyko przed konkursem i może innowację wyłączyć** (taktyka: ryzykować w zwykłych PŚ, na IO wyłączyć). Innowacja wygasa po limicie konkursów, a ryzyko po wygaśnięciu znika.
- Bez trenera-innowatora innowacji nie ma, ale też nie ma ryzyka.
- Kryterium balansu (K10): trzy style gry — (a) mentor + długi trening, (b) innowator i ryzyko, (c) długowieczność — dają zbliżony dorobek medali (±15%) na botach o równym poziomie.

## 8. Kasa
- Źródła: **nagrody za miejsca** (rosną z ligą, PŚ dużo więcej) i **sponsor sezonu** (zależny od miejsca w poprzednim sezonie).
- Wydatki: **pensja trenerów**, **sprzęt**. Brak długu (nie można kupić, gdy brak środków).
- Domyślne rzędy wielkości (do kalibracji K2): sezon juniorów ≈ koszt jednego sprzętu T3, sezon PŚ ≈ T8 + pensja trenera top.

## 9. Pętla gry i ekrany
**Stan 1.0:** stałe zakładki 1–5 (Przegląd, Trening, Sklep, Trenerzy, Statystyki), kasa zawsze w prawym górnym rogu, cel sezonu i imprezy na Przeglądzie, w pierwszym sezonie „Pierwsze kroki” z trenerem (klucz `sj2027.guide`). Nowa kariera: imię, kraj i jednolity strój klubu (`club` w zapisie, bez wzorów z profili).

1. **Nowa kariera:** profil (docs/19 §6), siła CPU, seed sezonu, zapis do wolnego slotu.
2. **Sztab i trening / Sklep sprzętu** (przed sezonem i między konkursami): wybór planu PT, trenerów, sprzętu.
2b. **Ekran sezonu:** poziom, rok, wiek, miejsce w klasyfikacji, następny konkurs, kalendarz (ten sam ekran co PŚ + nagłówek kariery).
3. **Konkurs** — dotychczasowy silnik (kwalifikacje, serie, tabele). Po konkursie zapis.
4. **Podsumowanie sezonu:** miejsce, punkty, najlepsze wyniki, zmiana poziomu (awans/utrzymanie/spadek z uzasadnieniem), medale z wydarzeń, wzrost umiejętności, kasa, kontrakty trenerów.
5. **Przejście do następnego sezonu** (wiek +1, nowy seed, nowy kalendarz).
6. **Menu:** Kariera → Kontynuuj / Nowa / Hall of fame (rekordy, medale, liczba zwycięstw). Rekordy skoczni osobno od treningu (docs PROGRESS: rekord zapisuje się dziś także z treningu).

## 10. Zapis (`sj2027.career.<slot>`, `version: 3`)
- Migracje krok po kroku: 1→2 scala dawne typy sprzętu i zwraca pieniądze za model kupiony dwa razy (po dawnych cenach); 2→3 przenosi 5 poziomów na 8 (T1→2, T2→3, T3→5, T4→6, T5→8), bez utraty rzeczy i kasy, kolory zostają (brakujące w nowym modelu: najbliższy).
- 3 sloty. Format jak sezon (docs/19 §7): wersja, walidacja, odmowa wczytania przy złej wersji, **migracja** w górę wersji (K1).
- Pola: `profile` (id/dane), `seed`, `strength`, `age`, `level`, `seasonYear`, `skills`, `equipment` (magazyn i założone), `staff` (trenerzy, kontrakty, cechy), `innovations` (aktywne, pozostałe konkursy), `money`, `dqCount`, `season` (zagnieżdżony `SeasonState` bieżącego poziomu), `history[]` (sezon: poziom, miejsce, punkty, wynik: awans/utrzymanie/spadek), `events[]` (IO/MŚ/loty: rok, miejsce), `records` (zwycięstwa, podia, rekordy), `retired`.
- Zapis po każdym konkursie. Przerwany konkurs zaczyna się od nowa z tym samym seedem (jak sezon).
- Kalendarze poziomów: `content/calendars/career-jun.json`, `career-fis.json`, `career-coc.json`; PŚ używa `world-cup.json` z wstawkami wydarzeń (`"event": "worlds"`, `"after": 22`), walidacja jak docs/19 §5.

## 11. Skocznie dla niższych lig (wejście do K3/K4)
Do wygenerowania w `npm run hills`, wyłącznie z istniejących stylów scenerii (bez nowej grafiki). Nazwy i K to propozycja, nie wierne odwzorowanie:

| Poziom | Skocznie (K) w kolejności kalendarza |
|---|---|
| jun (8 konkursów, K30→K80) | Chochołów K30, Goleszów K40, Harrachov K50, Szczyrk K60, Hinterzarten K65, Murzasichle K70, Seefeld K75, Kuopio K80 |
| fis (12 konkursów) | Kranj K85, Villach K90, Falun K90, Calgary K89, Rovaniemi K95, Predazzo K98, Frenštát K100, Zaō K105, potem jeszcze raz Kranj, Falun, Predazzo, Frenštát |
| coc | bez zmian: K90–K125, mieszanka |

- Dane: `content/hills/career.json`, `content/calendars/career-*.json`.
- Skocznie PŚ z `world-cup.json` mogą być **powtórnie używane** w COC (mniejsze K), by nie mnożyć SVG (budżet 688 plików/26 MB, docs/22 §A pkt 8).

## 11a. Statystyki kariery
- Koniec sezonu zapisuje w `history[]` (pola opcjonalne, starsze zapisy bez nich): `starts`, `podiums`, `top10`, `bestPlace`, `avgPlace`, `bestJump` (dm). Tylko konkursy sezonu, bez mistrzostw.
- `src/game/careerStats.ts`: sezony (z bieżącym), sumy (starty, zwycięstwa i podia z mistrzostwami; top 10; tytuły = zakończone sezony wygrane; awanse; najdłuższy skok; medale) i forma (miejsca w bieżącym sezonie).

## 12. Zakres kroków implementacji
- **K1:** model (czysty, `src/sim/career/`), zapis, migracja, `jun` w poziomach CPU, testy.
- **K2:** umiejętności, trening, mapowanie na `ModernMods` i kalibracja na botach (§5). **K2a:** sprzęt i sklep (§6, §8). **K2b:** trenerzy, innowacje i DQ (§7).
- **K3–K4:** kalendarze i skocznie §11.
- **K5–K6:** menu, ekran sezonu, sztab i sklep, podsumowania, reguły §3.
- **K7:** wpięcie PŚ jako poziomu 4.
- **K8–K9:** wydarzenia §4 (4 serie lotów wymagają rozszerzenia `competition.ts`).
- **K10:** Hall of fame, balans progów §3 i strategii §7.1.

## 13. Decyzje do potwierdzenia (domyślne w nawiasach)
1. Progi awansu/spadku z §3 (10/8/5 awans, 61+/51+ spadek).
2. Tylko poziom PŚ jedzie na IO/MŚ/loty (tak), próg: top 4 kraju w PŚ.
3. Wydarzenia bez punktów do PŚ (tak).
4. Umiejętności realnie zmieniają skoki; skala ok. +45% odległości (zmienione 2026-12-16, wcześniej +12–15%). Sprzęt do ok. 35% tego wzrostu.
5. Czynniki rozwoju: trener, wiek, forma (tak); doświadczenie na skoczni (nie).
6. Sztab 1+1, cechy z §7, innowacje tylko dla trenera-innowatora w PŚ (tak).
7. DQ 6–15% na konkurs z innowacją, ×2 na IO/MŚ, gracz może wyłączyć (tak).
8. Długowieczność: +3 lata spadku, limit 45 (tak).
9. Kariera do 40. roku życia, bez przymusowego końca wcześniej (tak).
10. Długość sezonów 8/12/14/30 — za długi PŚ w karierze? (opcja „skrócony PŚ”: 20 konkursów).
11. „Dzika karta” do PŚ/wydarzeń dla zwycięzcy COC: nie w pierwszej wersji.

## 5.3 Wdrożenie umiejętności (K2)
Kod: `src/sim/career/skills.ts`, `training.ts`. Neutralne (`ModernMods`, gra poza karierą) = najlepsze umiejętności w najlepszym sprzęcie; wszystko niżej to deficyt `d = 1 − 0,65·umiejętność/100 − 0,35·sprzęt`.

| mod | przy d = 1 | umiejętność |
|---|---|---|
| speedMul | −6,5% | Rozbieg |
| pushMul / perfectBand | −25% / okno do 0 | Wybicie |
| liftMul / dragMul / gustPoseMul | −17% / +17% / +60% | Lot |
| riskMul / hSafeAdd | ×3 / −0,6 m | Lądowanie |

Kondycja: seria 2 do −5% umiejętności, zmęczenie do −8%.

Pomiar (bot `ideal`, K120, miejsce w stawce PŚ, średnio z 3 ziaren, 2026-12-22): 30 bez sprzętu 69., 50 + ½ sprzętu 34., 70 + ¾ sprzętu 7., 85 + T8 1. Umiejętności 30 w niższych ligach: juniorzy 3., FIS 9., COC 34.

**Skala (decyzja 4, wariant A, zatwierdzony 2026-12-16):** rozpiętość to ok. +45% odległości (nie +12–15%), bo przy +15% idealny skok juniora dawałby ok. 10. miejsce w PŚ, wbrew celowi z §5.

Noty za styl nie zależą od umiejętności (liczy je SJ3).

## 14. Stan wdrożenia (2026-12-10)
- Kod: `src/sim/career/` (czysta logika), `src/game/careerGame.ts`, `careerStore.ts`, `src/ui/careerMenu.ts` (ekrany), `careerView.ts` (strona z panelem, kartami i opisem), `careerArt.ts` (rysunki), `career.css`; menu główne → **Kariera**.
- Skocznie niższych lig: `content/hills/career.json` (§11; `npm run hills -- --list content/hills/career.json`). COC używa też skoczni PŚ.
- Kalendarze: `content/calendars/career-*.json`; wstawki mistrzostw: pole `championships` w kalendarzu PŚ.
- Wygląd skoczka = sprzęt (`src/game/careerLook.ts`): strój klubowy na start, każdy model w 8 kolorach, `equipment.colors` w zapisie. Rękawice i plastron stałe.
- Loty: `CompetitionOptions.series = 4` (cięcie do 30 po 2 seriach).
- Uproszczenia: plan treningu wydaje PT sam (50/30/20); noty za styl bez wpływu umiejętności; w COC i PŚ zasada kwalifikacji `top10` bez wyboru.
- Nie zrobione: balans trzech stylów gry z §7.1 (±15% medali), rekordy skoczni osobne od treningu.

## Start kariery, poziom i przegląd sezonu (1.0)
- **Liga na start** (`CAREER_START`): juniorzy 16 lat / średnia 30 / 1000 zł · FIS 18 / 42 / 10 000 · COC 20 / 54 / 18 000 · PŚ 22 / 66 / 32 000 (kasa na komplet T3/T4/T5).
- **Rozdział umiejętności:** każda = średnia ligi − 10, do tego 50 punktów po 5, maks. 25 na jedną (`skillsFrom`); nierozdane idą po równo.
- Pomiar (dwa ziarna, miejsce z 75 po odległości, bot `good` / `ideal`): juniorzy 5 / 1, FIS z T3 5 / 1, COC z T4 39 / 6, PŚ z T5 67 / 32.
- **Blokada poziomu:** w karierze stały od początku. Poza nią poziom ma profil skoczka (`Profile.level`); po pierwszym konkursie zostaje na stałe (`locked`), a przy jednej klawiaturze grają tylko zawodnicy tego samego poziomu.
- **Puchar Letni** przed PŚ (`career-summer`, 4 konkursy, osobna klasyfikacja) można wyłączyć przy tworzeniu kariery.
- **Zakładka „Sezon”** i „Przegląd sezonu” w pucharach: `src/ui/seasonPlan.ts`.

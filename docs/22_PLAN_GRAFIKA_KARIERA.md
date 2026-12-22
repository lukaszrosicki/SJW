# 22 — Plan: grafika warstwa po warstwie i tryb kariery

> Status: propozycja 2026-12-10, do akceptacji. Zasada: **jeden krok = jedna sesja (Sonnet)**, plan/zrzuty do akceptacji, potem kod. Reguły pracy: CLAUDE.md.

## A. Zasady jakości grafiki (skrót)
1. **Styl = zestaw ręcznie dopracowany**, skocznia = drobne odchylenia (przesunięcie gór, gęstość lasu, dodane/usunięte elementy). Docelowo 3–4 zatwierdzone warianty gór na styl zamiast wolnego ziarna.
2. **Najpierw sylwetka**, potem tony, potem detale. Jeśli sylwetka w jednym kolorze nie jest ładna, detale tego nie uratują.
3. **Głębia:** dalej = jaśniej, mniej kontrastu, bliżej koloru powietrza (`fog` stylu). Każdy plan ma wyraźnie inną wartość (jasność) niż sąsiedni.
4. **Jedno światło**, 3–4 tony na bryłę. Low poly: ściany wynikają z grani, śnieg leży na ścianach zwróconych do światła.
5. **Nieregularność kontrolowana:** skupiska po 3–5, wariacja skali ±20%, brak równych odstępów; ważne rzeczy (skoczek, zeszyt skoczni) mają spokojne tło, detal skupiony na krawędziach kadru.
6. **Szwy:** warstwy nachodzą na siebie, między nimi mgła; żadna twarda pozioma krawędź.
7. **Oceniaj na zrzutach**, 3 ujęcia (start, K, wybieg) × dzień/zmierzch, zawsze ten sam zestaw. Zrzut „przed/po” w każdym kroku.
8. **Budżet:** mało plików na skocznię (dziś 688 SVG / 26 MB). Preferuj współdzielone sprite'y stylu zamiast kopii na skocznię.

## B. Grafika — kroki
| # | Krok | Wynik / kryterium |
|---|---|---|
| G0 | **Narzędzie zrzutów:** `npm run shot -- --hill id --cam start\|k\|outrun --time day\|dusk --season winter\|summer` (headless Chrome, jak `build-hills`), plus arkusz kontaktowy 3×2 do oceny | PNG w `shots/` (w .gitignore); działa dla Zakopane |
| G1 | **Audyt:** zrzuty 8 stylów (po 1 skoczni), lista 5 największych braków na styl w `docs/22` §D; styl wzorcowy: `tatra`/Zakopane (zdecydowane) | lista braków |
| G2 | **Niebo i chmury** stylu wzorcowego (gradient, chmury płaskie, 2 tony, kształty chmur ręcznie dopracowane) | zatwierdzone zrzuty |
| G3 | **mtn-far:** nowy generator sylwetki (grzbiet z 2–3 oktaw, grań dzieli światło/cień, śnieg na ścianach), 3–4 szablony wariantów w stylu | wzorzec |
| G4 | **mtn-mid + hills:** niższe góry/pagórki, mgła między planami, kontrola głębi (wartości) | wzorzec |
| G5 | **forest:** pasy lasu, skupiska, jedna paleta sprite'ów drzew, mgła u podstaw | wzorzec |
| G6 | **ground + front:** zbocze z przodu (fałdy, zaspy, kamienie skupiskami, rim light), choinki frontowe | wzorzec |
| G7 | **hill (skocznia):** wieża startowa, najazd, podpory, bandy, trybuny (docs/16 §6 pkt 1–3) | wzorzec |
| G8 | **Strefa za skocznią:** arena, domki, maszty, jezioro/miasteczko jako opcjonalne elementy per skocznia | wzorzec |
| G9 | **Pory dnia i lato** wzorcowego stylu (zmierzch, noc, mgła, zielone zbocza) | zrzuty 3 pór |
| G10–G16 | **Przeniesienie wzorca na kolejne style**, po jednym: alpine, beskids, finnish, scandinavian-hills, scandinavian-fjord, japanese, calgary. Dodajemy tylko to, co styl ma inne (paleta, kształt gór, gatunek drzew) | zatwierdzone |
| G17 | **Warianty per skocznia:** `character.scenery` w `world-cup.json` (przesunięcie gór, gęstość lasu, elementy opcjonalne); przebudowa 18 skoczni; sprzątanie nieużywanych SVG | 18 skoczni, rozmiar `public/assets/svg/hills` spada |

Kolejność G3–G9 można zmienić po G1. Każdy krok kończy się: zrzuty przed/po, `npm run check`, wpis w PROGRESS.

## C. Tryb kariery — kroki
Struktura: **junior → Puchar Międzynarodowy → Puchar Kontynentalny → Puchar Świata**, w sezonie także **IO** (co 4 lata), **MŚ** (co 2 lata, lata nieparzyste) i **MŚ w lotach** (co 2 lata, lata parzyste). Nic z tego nie rusza fizyki.

| # | Krok | Wynik |
|---|---|---|
| K0 | **Projekt (doc):** `docs/23_KARIERA.md`: poziomy i zasady awansu/spadku, długość sezonu, progi trudności, kalendarze, format zapisu. Do akceptacji | decyzje użytkownika |
| K1 | **Model kariery (czysty, `src/sim`):** stan zawodnika (poziom, sezon, rok, ranking, statystyki), zapis z wersją i migracją, testy | testy zielone, bez UI |
| K2 | **Progresja skoczka** (docs/23 §5): umiejętności, trening, mapowanie na `ModernMods`, kalibracja na botach (bez zmiany wzorów fizyki) | testy |
| K2a | **Sprzęt i kasa** (docs/23 §6, §8): sloty, poziomy T1–T5, licencje lig, sklep, nagrody i sponsor | testy |
| K2b | **Trenerzy i innowacje** (docs/23 §7): sztab 1+1, cechy, kontrakty, innowacje i DQ | testy |
| K3 | **Kalendarze poziomów:** `content/calendars/` dla junior, Puchar Międzynarodowy, COC (małe i średnie skocznie, K60–K125) | pliki + walidacja |
| K4 | **Skocznie niższych lig:** dopisanie K60–K100 do `world-cup.json`/osobnej listy, generator + style (bez nowej grafiki ponad istniejące style) | skocznie w paczce |
| K5 | **Menu i pętla kariery:** nowa kariera, ekran sezonu, następny konkurs, koniec sezonu, zapis w przeglądarce | grywalny junior |
| K6 | **Awans i spadek:** reguły z K0, ekran podsumowania sezonu, zaproszenia (np. top COC → PŚ) | pełna ścieżka do PŚ |
| K7 | **Puchar Świata w karierze:** wpięcie istniejącego sezonu PŚ (docs/19) jako poziom 4 z progresją | PŚ w karierze |
| K8 | **IO i MŚ:** kwalifikacja narodowa, konkurs indywidualny (normal/duża), jednorazowe wydarzenia w kalendarzu | wydarzenia |
| K9 | **MŚ w lotach:** mamut (HS ≥ 185), kwalifikacja, 4 serie | wydarzenie |
| K10 | **Polish:** statystyki kariery, rekordy, ekran „Hall of fame”, balans trudności | balans |

Równolegle: K0–K2 nie zależą od grafiki; G-kroki i K-kroki można przeplatać. Proponowana kolejność: G0, G1, K0, G2–G4, K1, K2, K2a, K2b, K3, G5–G6, K4–K5, G7–G9, K6–K7, G10…, K8–K10, G17.

## D. Do uzupełnienia w G1
- Lista braków na styl (po audycie zrzutów).
- Styl wzorcowy: **`tatra`** (Zakopane), decyzja użytkownika 2026-12-10. Do uzupełnienia: zatwierdzone warianty.

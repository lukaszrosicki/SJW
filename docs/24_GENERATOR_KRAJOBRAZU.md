# 24 — Generator krajobrazu (plan zaakceptowany 2026-12-10)

Pełna wersja: https://claude.ai/artifact/RyTBzrYcQebXFGg7aP1ttr. Zastępuje wstrzymane kroki G* z docs/22. Jedna sesja = jeden etap.

**Styl** = nazwa, paleta, warstwy w kolejności, zatwierdzone warianty warstw, warianty kolorów i faktur skoczni, sprite'y, mgły.
**Skocznia** = styl; warianty wybrane z zatwierdzonych albo wylosowane (deterministycznie z seeda skoczni).

Ustalenia:
- Edytor stylów: osobna strona `style-editor.html` (dev), zbudowana wokół bazy sprite'ów; podgląd całej skoczni i kadru gry,
  3 skocznie testowe (mała, Zakopane, mamut), zima/lato, pory dnia, galeria wszystkich wariantów.
- Dowolna kolejność i liczba warstw jednego typu; przed skoczkiem tylko to, co może go zasłaniać.
- W generatorze warstwy: seed, poprawki, „Zatwierdź”. Wariant zamraża seed, ustawienia i poprawki.
- Palety: osobne pliki, ok. 100 kolorów (rampy 6–8 tonów + drugi las, druga skała, beton, stal, igelit); test pilnuje kolorów.
  Bliskie warstwy do 5–6 tonów na bryłę, dalekie 3–4.
- Edytor mgieł: welon na plan, pasma mgły jako warstwy, osobno dla pór dnia.
- Faktury skoczni: beton, deski, blacha, kratownica, kamień (kafle poziome).
- Warstwy opisane względem profilu (start, próg, K, wybieg); obecne skocznie zmieniają się tylko po przebudowie.

Etapy:
1. [x] Format stylu v2 i budowa skoczni z niego (docs/20 §6).
2. [x] Rozszerzone palety i test kolorów (docs/20 §7). `tatra`: 93 kolory.
3. [x] Edytor stylów z bazą sprite'ów.
4. [x] Warstwy: kolejność, generatory, zatwierdzanie seedów, podgląd i galeria.
5. [x] Edytor mgieł.
6. [x] Faktury i kolory skoczni.
7. [x] Przypisanie stylu do skoczni, wybór lub losowanie.
8. [ ] Dopracowanie `tatra` warstwa po warstwie, potem pozostałe style.

Znane ograniczenia po etapach 3–7 (do dopracowania razem z etapem 8):
- „Test zamrożenia” wariantu to ostrzeżenie w edytorze stylów (hash plików na skoczni, na której zatwierdzono), nie test w `npm test`.
- Galeria pokazuje miniatury wariantów; kombinacje ogląda się po jednej przyciskiem „Losuj kombinację”.
- Wariant z ręcznie rysowanymi liniami jest rozciągany na inną skocznię proporcjonalnie (zbocza); jeziora mogą wymagać poprawki.
- Poprawki z localStorage edytora skoczni nie przechodzą same do stylu (żadnej nie wskazano).

## Runda 2 (po uwagach z 2026-12-10)
Zrobione: widok palety, piętra gór, wieczny śnieg, płaskie szczyty, pędzel sprite'ów, prostszy panel gór, paralaksa w stylu,
jeden szeroki plan zamiast wariantów na rozmiary. Dalej, po uwagach: to samo podejście dla kolejnych warstw.

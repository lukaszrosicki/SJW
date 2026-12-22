# 27 · Wyzwania przez link

Menu główne → **Wyzwanie**: wybierasz skocznię i warunki, skaczesz, kopiujesz link. Kto go otworzy, skacze z tej samej belki, przy tym samym wietrze, widzi porównanie, może obejrzeć skok rywala i odesłać swój. Bez serwera.

- **Link:** `…/graj/#w=<nagłówek>.<klawisze>`, ok. 200–250 znaków (`src/game/challenge.ts`). Nagłówek: wersja, skocznia, ziarno, belka, pora roku i dnia, opad, imię, kraj, strój, odległość, nota, numer próby. Część po `#` nie trafia do serwera.
- **Te same warunki:** ziarno wyznacza wiatr i noty sędziów. W wyzwaniu wiatr stoi do chwili startu (`TrainingSession.stillBar`), bo inaczej zależałby od tego, jak długo ktoś siedzi na belce. Sprzęt i umiejętności się nie liczą, jak w treningu.
- **Zaufanie:** gra przelicza skok rywala u siebie. Jeśli wychodzi inaczej (inna wersja skoczni lub przeglądarka liczy `Math.*` minimalnie inaczej), mówi, że wyniku nie da się potwierdzić. Każde pole z linku jest sprawdzane.
- **Zmiana profilu skoczni albo fizyki** unieważnia stare linki w ten sam sposób. Zmiana formatu ⇒ nowy `CHALLENGE_VERSION`.
- Przebieg na skoczni: `src/app/duel.ts`.

# Ski Jump World (SJW) — remake Ski Jump International 3 z nowoczesną grafiką SVG
Open source (GPL-3.0-or-later), hobby, jeden developer. Tryb Modern. TypeScript + Vite, bez backendu.
Rozmowa i dokumentacja po polsku, krótko (bez elaboratów); kod, nazwy i commity po angielsku.
Nie commituj ani nie merguj bez prośby. Kroki z docs/22 robisz pojedynczo: tylko ten podany na starcie sesji.

## Gdzie co jest
- PROGRESS.md — stan projektu. Przeczytaj na starcie, dopisz wpis na końcu (2–5 linii).
- docs/22_PLAN_GRAFIKA_KARIERA.md — **aktualny plan** (kroki G* grafika, K* kariera). Docs/18 to historia release'u 0.1.
- Fizyka: docs/01 (klasyczna, lot) i docs/10 (Modern). Jedyne źródło prawdy, nie wymyślaj stałych.
- Grafika: docs/16 (warstwy, wypiek), docs/20 (format stylu), docs/21 (generator skoczni), docs/scenery/EDITOR.md, generatory_pasm/README-poly.md.
- Konkurs/sezon: docs/17, docs/19_PUCHAR_SWIATA.md, docs/19_KALENDARZ_PS.md. Architektura: docs/02.
- Oryginału SJ3 nie ma w repo: https://github.com/suomipelit/skijump3-sdl (CP850).
- Komentarze w kodzie wskazują czasem nieistniejące docs (03, 06) — historia.

## Reguły ogólne
1. src/sim: bez DOM, bez Math.random, bez Date. Seed + wejścia ⇒ ten sam wynik.
2. Fizyka: 1 step() = 1 tick 1/70 s; roundHalfAway/nsqrt/cosDeg z src/sim/core. Zmiana fizyki ⇒ aktualizacja docs/01 lub docs/10.
3. Nie ruszaj plików spoza zakresu kroku. Nowe zależności npm tylko z uzasadnieniem w PROGRESS.md.
4. Przed końcem: `npm run check` przechodzi. Logika z SJ3 ⇒ komentarz `// SJ3: nazwa`.
5. Zapisy gry (kariera, sezon) mają numer wersji i migrację; nie psuj istniejących zapisów.

## Grafika: praca warstwa po warstwie
Jedna sesja = **jedna warstwa (lub jeden zestaw sprite'ów) w jednym stylu**. Nie przebudowuj całej sceny.
Kolejność warstw (od tyłu): sky → clouds → mtn-far → mtn-mid → hills → forest → ground → hill → front. Zaczynaj od tylnych; nie ruszaj już zatwierdzonych.

**Pętla pracy (obowiązkowa):**
1. Zrób zrzut referencyjny „przed” (`npm run shot -- --hill <id> --tag przed`; opcje `--cam --time --season`, wynik i arkusz 3×2 w `shots/`).
2. Zmień generator/styl. Najpierw sylwetka (jednolity kolor, czy kształt jest czytelny), potem tony, na końcu detale.
3. Zrób zrzut „po” z tego samego miejsca i **obejrzyj go** (Read na PNG). Nie deklaruj „wygląda dobrze” bez obejrzenia. Oceń: sylwetka, głębia (dalej = jaśniej i mniej kontrastu), światło z jednego kierunku, brak szwów między warstwami, czytelność skoczka.
4. Sprawdź min. 3 ujęcia (start, K, wybieg) × dzień/zmierzch, oraz zima/lato, jeśli warstwa je zmienia.
5. Pokaż użytkownikowi zrzuty przed/po i wypisz, co celowo niedopracowane. Zatwierdza użytkownik, nie ty.

**Styl wzorcowy: `tatra`** (skocznia Zakopane). Najpierw dopracowujemy jego, potem przenosimy wzorzec na pozostałe style.

**Zasady stylu (smooth retro SVG / low poly SVG):**
- Kolory **tylko z palety stylu** (`public/palettes/<id>.json` albo wpisanej w `public/styles/<id>.json`), rampy cień→światło. Żadnych kolorów „z głowy” w generatorach; potrzebny nowy ⇒ dopisz do palety stylu.
- Dalekie warstwy maks. 3–4 tony na bryłę (cień, środek, światło, ew. refleks), bliskie do 5–6; góry dzielą się na piętra, każde z własną długą rampą (docs/20 §12). Jeden kierunek światła w całej scenie.
- Perspektywa atmosferyczna przez `fog` stylu (welon + mgła u podstawy), nie przez ręczne przyciemnianie.
- Low poly: ściany wynikają z grani (podział światło/cień wzdłuż grzbietu), nie z losowych trójkątów. Smooth: gładkie krzywe, bez schodków i zębów bez powodu.
- Elementy powtarzalne (choinki, kamienie) rozmieszczaj nierównomiernie (Poisson/skupiska po 3, 5), z wariacją skali i koloru; nigdy rząd co stałą odległość.
- **Styl = ręcznie dopracowany zestaw** (kształty gór, sprite'y, paleta). **Skocznia = drobne odchylenia** w obrębie stylu: przesunięcie/skala gór, gęstość lasu, dodany lub usunięty element (domki, jezioro, maszty). Nie dokładaj nowych „losowych wyglądów” — mało ziaren, ale dobre. Zatwierdzone ziarna/warianty stylu zapisuj w pliku stylu.
- Wydajność: nie zwiększaj liczby kształtów bez pomiaru (docs/16 §4); wypiek ≤ ~1 s na K240. `cameraFloor` pilnuje kamery (docs/16 §3).
- Determinizm: ten sam styl+ziarno ⇒ te same pliki. Zmiana wyglądu ⇒ świadome odświeżenie złotych hashy (`sceneHash`) i jedno zdanie w PROGRESS.md.
- Skocznie gry rysowane są z kodu (`src/vector/scenery`, docs/25), bez plików scen. `public/assets/svg/hills/` (w repo go nie ma) jest tylko na własne warstwy SVG z edytora. `npm run hills` generuje profile i pliki skoczni; przebudowuj tylko skocznie z kroku (`-- --only id`).

## Komendy
npm run dev · npm run check · npm test · npm run build · npm run hills [-- --only id] · npm run shot [-- --hill id] · npm run zip
Edytor: http://localhost:5173/hill-editor.html (`?hill=<id>`), gra: http://localhost:5173/

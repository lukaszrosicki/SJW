# 02 — Architektura

TypeScript (strict) + Vite, jedna aplikacja, bez zależności w czasie działania. Render w Canvas 2D, dźwięk w Web Audio,
zapis w `localStorage`, testy w Vitest.

## Struktura

```
├─ index.html                 # gra (src/main.ts: tylko spina części z src/app)
├─ hill-editor.html           # edytor skoczni (src/editor/main.ts)
├─ generatory_pasm/           # generatory low poly: strony w ramkach edytora i wspólne skrypty poly-*.js
├─ src/
│  ├─ sim/                    # ★ czysta logika: 0 DOM, 0 Math.random, 0 Date
│  │  ├─ core/                #   Rng, roundHalfAway, nsqrt, cosDeg
│  │  ├─ hill/                #   profil, nachylenie, odległość, HillDefinition
│  │  ├─ jump.ts, wind.ts, scoring.ts   # fizyka klasyczna (docs/01)
│  │  ├─ modern/              #   fizyka Modern (docs/10)
│  │  ├─ hillgen/             #   generatory profilu skoczni (klasyczny SJ3, z parametrów kalendarza)
│  │  └─ competition/         #   CPU, konkurs, sezon
│  ├─ app/                    # strona gry: menu i stan sezonu / kariery / hot-seat (menus), konkurs i powtórka (play),
│  │                          #   klawisze (keys), panel F1 (devPack), haki window.sj* (testHooks), dźwięk, strój, ekran
│  ├─ game/                   # pętla 70 Hz, wejście, sesja, powtórki, konkurs i sezon
│  │  └─ render/              #   pack/ (jedyny renderer), jumper/
│  ├─ ui/                     # HUD, menu, tabele wyników, panel deweloperski
│  ├─ vector/                 # scena wektorowa skoczni i tła (docs/16); guides.ts: linie pomocnicze do SVG profilu
│  ├─ audio/                  # dźwięki syntezowane w kodzie
│  ├─ editor/                 # edytor skoczni i generator profilu
│  ├─ formats/                # pcx.ts (palety), animSki.ts (sprite'y skoczka)
│  └─ testdata/               # dane testów
├─ public/                    # hills/pack (skocznie, rysowane z kodu: docs/25), assets/svg, styles, sounds, palettes, fonts
├─ profiles/                  # profile SVG skoczni
├─ content/                   # kalendarze i lista skoczni do generatora
└─ tools/                     # launch, release-zip, build-hills, jumper-art (podgląd klatek)
```

## Zasady

1. `src/sim` nie importuje niczego z `game`. Wszystko, co wpływa na wynik, jest w `sim` i jest deterministyczne:
   seed + wejścia ⇒ ten sam wynik.
2. Dane przed kodem: skocznie, style i kalendarze to JSON i SVG.
3. Zapisywanie z edytora działa tylko na serwerze deweloperskim (adresy `/__pack/*` w `vite.config.ts`).
4. `npm run build` buduje samą grę; tryb deweloperski i edytor są w `npm run build:dev` (`src/devMode.ts`).

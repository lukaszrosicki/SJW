# Ski Jump World — skoki narciarskie w przeglądarce

Fanowska, niekomercyjna gra o skokach narciarskich (TypeScript + Vite). Najazd liczy fizyka Modern, lot — fizyka klasyczna
przeniesiona z SJ3. Tryby: trening, konkurs z CPU, Turniej Czterech Skoczni, Puchar Świata, hot-seat. Do tego edytor skoczni
z generatorami scenerii.

## Uruchomienie

Potrzebny jest [Node.js](https://nodejs.org). Przy pierwszym uruchomieniu:

```powershell
npm install
```

Gra i edytor (serwer deweloperski):

```powershell
npm run dev
```

- gra: <http://localhost:5173/>
- edytor skoczni: <http://localhost:5173/hill-editor.html> (zapisuje pliki do `public/` i `profiles/`)

Na Windows można też kliknąć `Start gra.bat`, `Start edytor.bat` albo `Start strona.bat` (cała strona z grą, tak jak w internecie).

## Sprawdzenie i budowa

| Polecenie | Co robi |
|---|---|
| `npm run check` | typy (`tsc`) i testy (`vitest`) |
| `npm run build` | gra do `dist/` (bez trybu deweloperskiego) |
| `npm run build:dev` | jak wyżej, z trybem deweloperskim i stroną edytora (bez generatorów low poly, te działają w `npm run dev`) |
| `npm run zip` | `release/SkiJumpWorld.zip`: gra z `Graj.bat`, bez instalowania czegokolwiek |
| `npm run hills` | buduje skocznie (profil i plik skoczni) z `content/hills/world-cup.json` |

## Dokumentacja

Spis: [docs/README.md](docs/README.md). Stan projektu: [PROGRESS.md](PROGRESS.md). Zasady pracy: [CLAUDE.md](CLAUDE.md).

## Licencja i autorstwo

GPL-3.0-or-later, pełny tekst w [LICENSE](LICENSE). Projekt wywodzi się z **Ski Jump International v3** autorstwa
**Ville Könönena**, udostępnionego na GPL-3.0 ([port SDL2](https://github.com/suomipelit/skijump3-sdl)). Stamtąd pochodzą
fizyka lotu, część nazw w kodzie i sprite'y w `public/assets/svg/anim/` oraz `src/testdata/ANIM.SKI`. Font Silkscreen ma
własną licencję (`public/fonts/OFL.txt`).

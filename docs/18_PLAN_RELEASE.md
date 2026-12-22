# 18 — Plan do pierwszego release'u (0.1)

> Status: **zaakceptowany 2026-12-08**. Cel: w kilku sesjach dojść do grywalnej podstawy (bez kariery) i postawić ją na VPS.
> Zasada: jeden krok = jedna sesja agenta, najpierw plan do akceptacji, potem kod. Merge do master tylko na „merguj” użytkownika.

## Założenie

- Silnik (fizyka Modern-only, CPU, HUD, konkurs) uznajemy za „silnik 1.0”. Od teraz gra rośnie głównie przez **dane**: style, skocznie i kalendarze. Do tego dochodzą tryby gry.
- **Release:** tag w gicie, `CHANGELOG.md` i statyczny build Vite na VPS (Caddy lub nginx, bez backendu).
- **Patche:** każda poprawka to nowy tag i ponowne wdrożenie.
- **Wersje danych:** skocznie i zapisy mają numer wersji, a rekordy pozostają ważne po każdej poprawce.

## Kroki

| Krok | Model | Zakres | Zależy od |
|---|---|---|---|
| **0. Sprzątanie** ✅ | Sonnet | Tag kopii zapasowej, potem usunięcie skoczni i assetów z warstw starszych generatorów. Lista plików do akceptacji przed usunięciem. Zostaje jedna skocznia testowa. | — |
| **1. Poprawki gry** ✅ | Sonnet | Animacja nieudanego wybicia, jak w SJ3. Jasna skórka HUD-u. | — |
| **2a. System stylu** ✅ (etap B dokończony w kroku 3) | Opus | Jeden plik stylu dla wszystkich generatorów (niebo, góry, zbocza, sprite'y). Zawiera: ograniczoną paletę (24–32 kolory), śnieg w górach także latem, orkiestrację mgieł, korekcję kolorów (mniej niebieskiego). Do tego strona podglądu. Style wzorcowe: alpejski i skandynawskie pagórki. | 0 |
| **2b. Pozostałe style** ✅ (8 stylów w 2a) | Opus | Tatrzański, japoński, Calgary (Góry Skaliste), skandynawski fiord, skandynawskie jezioro. | 2a |
| **3. Generator skoczni** ✅ ([21](21_GENERATOR_SKOCZNI.md)) | Sonnet | Wejście: nazwa, K, HS, styl. Generator profilu klasycznego kształtu i warstwy ze stylu, deterministycznie z seeda. Cały kalendarz budowany jednym poleceniem. | 2b, lista skoczni od użytkownika |
| **4. Puchar Świata** ✅ | Sonnet | Kalendarz i sezon, klasyfikacja generalna, TCS jako klasyfikacja wbudowana (KO), klasyfikacja lotów. Zapis w przeglądarce, hot-seat. | 0 (równolegle z 2–3) |
| **4b. Tryb gry, poprawki** | Sonnet | 11 uwag z [19_KALENDARZ_PS.md](19_KALENDARZ_PS.md): odpadanie z serii, LL, kalibracja trudności, belka 95% HS, sprite belki, linie na skoczni, noty poniżej K, menu główne, profil skoczka, bez trybu deweloperskiego, tabele cykli. Kalendarz 2026/27. | 4, 3 (kalendarz) |
| **5. Release 0.1** | Sonnet | Wersja w grze, ekran „O grze” (kredyty SJ3, GPL), `CHANGELOG`. Konfiguracja Caddy lub nginx i skrypt wdrożenia. Test e2e. | wszystkie |

**Kolejność:** 0 → (1 ∥ 2a ∥ 4) → 2b → 3 → 4b → 5. Krok 3 kończy też etap B kroku 2a (budowa sceny ze stylu w edytorze i w grze).

## Otwarte decyzje

- Merge gałęzi `wide-fov` (szerszy FOV) i `poly-sky` (niebo + arena) przed krokiem 2a.
- Lista skoczni: gotowa, [19_KALENDARZ_PS.md](19_KALENDARZ_PS.md).

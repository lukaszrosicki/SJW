# 26 · Gra i strona w internecie

Gra i strona to zwykłe pliki, bez serwera i bazy. Zapisy graczy są w ich przeglądarkach. Całość ma ok. 5 MB i 370 plików.

## Na swoim komputerze
Raz na początku (w katalogu projektu): `npm install`, potem `cd site`, `npm install`.
- **Strona z grą, dokładnie jak na GitHub Pages:** kliknij `Start strona.bat`. Buduje całość, otwiera http://localhost:5310/SJW/ i działa, dopóki nie zamkniesz okna. Gra w stronie: `/graj/` (po angielsku `/en/play/`), z przyciskiem pełnego ekranu; sama gra: `/play/`.
- **Strona w trakcie zmian:** w `site/`: `npm run dev`. Gra pod `/play/` jest z ostatniego `build:all` (albo `npm run game`).
- **Sama gra w trakcie zmian:** w katalogu głównym: `npm run dev`, http://localhost:5173/.

## Przed wysłaniem
1. `site/astro.config.mjs`: `site` = prawdziwy adres. `site/src/site.config.ts`: linki, data premiery, kontakt (puste = „wkrótce”).
2. W `site/`: `npm run build:all`. Do internetu idzie katalog **`site/dist`**.

## Gdzie
| Miejsce | Jak | Uwagi |
|---|---|---|
| **Cloudflare Pages** (polecane) | konto → Workers & Pages → Pages → wgranie katalogu `site/dist` | strona i gra pod jednym adresem, własna domena; przeciąganie do 1000 plików po maks. 25 MiB |
| **itch.io** | nowy projekt, typ HTML, plik `release/SkiJumpWorld.zip` z `npm run zip`, zaznacz grę w przeglądarce | sama gra, od razu z miejscem na komentarze i wpłaty; do 1000 plików i 500 MB |
| Inny hosting | zawartość `site/dist` do katalogu głównego domeny (FTP) | wystarczy zwykły hosting plików |

Katalog pod adresem ustawia `SITE_BASE` (domyślnie `/`), a adres `SITE_URL`. Sama gra działa w dowolnym katalogu.

## GitHub Pages
1. Wyślij repozytorium na GitHuba (publiczne; w planie darmowym Pages działa tylko dla publicznych).
2. Settings → Pages → Source: **GitHub Actions**.
3. Actions → **Strona** → Run workflow (`.github/workflows/pages.yml`). Sprawdza testy, buduje i publikuje pod `https://<konto>.github.io/<repozytorium>/`; adres i katalog bierze sam. Nic nie publikuje się przy zwykłym pushu.

Przycisk „Run workflow” pojawia się, gdy plik jest w gałęzi domyślnej.

- **Własna domena:** najpierw rekordy DNS u sprzedawcy domeny, potem Settings → Pages → Custom domain, na końcu nowy przebieg. Strona jest budowana pod adres ustawiony w chwili przebiegu, więc **po każdej zmianie domeny uruchom „Strona” jeszcze raz**. Dopóki DNS nie działa, zostaw pole puste: GitHub przekierowuje na domenę także adres github.io.
- **Padło tylko zadanie `deploy`:** otwórz przebieg → Re-run failed jobs. Po zmianie w kodzie: nowy Run workflow, bo „Re-run” bierze stary commit.

Aktualizacja = zbuduj ponownie i wgraj ten sam katalog. Zapisy graczy zostają, dopóki nie zmieni się adres (przeglądarka trzyma je osobno dla każdej domeny; kopia: Ustawienia → Kopia zapisów).

Po wgraniu sprawdź: start gry, jeden skok, dźwięk, odświeżenie strony w trakcie kariery.

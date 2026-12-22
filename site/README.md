# Strona Ski Jump World (Astro)

Statyczna strona gry: PL (`/`) i EN (`/en/`), gra pod `/play/`.

```powershell
cd site
npm install
npm run dev          # podgląd strony
npm run game         # kopiuje ../dist do public/play (gra musi być zbudowana)
npm run build:all    # buduje grę, kopiuje ją i buduje stronę do site/dist
```

Wynik `site/dist` wrzucasz na Cloudflare Pages, Netlify albo GitHub Pages.

Do uzupełnienia w `src/site.config.ts`: kontakt i data wydania (repo i Discord już są). Puste pola pokazują „wkrótce”. Teksty są w `src/i18n/pl.ts` i `en.ts`. Adres strony wpisz też w `astro.config.mjs` (`site`).


Dodatki od graczy: plik w `public/dodatki/`, wpis w `addons.items` w obu językach. Przycisk „Wczytaj do gry” zapisuje paczkę w pamięci przeglądarki, więc działa tylko, gdy gra i strona mają ten sam adres.

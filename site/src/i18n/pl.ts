import type { Section, PageKey } from './index';

export const pl = {
  htmlLang: 'pl',
  slugs: { about: 'o-grze', tribute: 'hold-sj3', author: 'autor', changelog: 'changelog', addons: 'dodatki', community: 'spolecznosc', privacy: 'prywatnosc', license: 'licencja', press: 'press' } as Record<PageKey, string>,
  nav: { about: 'O grze', tribute: 'Hołd dla SJ3', changelog: 'Zmiany', addons: 'Dodatki', community: 'Społeczność', author: 'Autor', play: 'Graj' } as Record<string, string>,
  footer: { privacy: 'Prywatność', license: 'Licencja', press: 'Press kit', note: 'Fanowska, niekomercyjna gra o skokach narciarskich. Open source na licencji GPL-3.0.' },
  titles: { about: 'O grze', tribute: 'Hołd dla Ski Jump International 3', author: 'Autor', changelog: 'Historia zmian', addons: 'Dodatki od graczy', community: 'Społeczność', privacy: 'Polityka prywatności', license: 'Licencja i kod źródłowy', press: 'Press kit' } as Record<PageKey, string>,
  soon: 'wkrótce',
  playPage: { title: 'Graj', full: 'Pełny ekran', keys: 'Enter: start · ↑ lub spacja: wybicie · ← →: lot · T: telemark · Esc: przerwa · F: pełny ekran', description: 'Zagraj w Ski Jump World w przeglądarce, bez instalowania i bez konta.' },
  skip: 'Przejdź do treści',
  addons: {
    packsH: 'Paczki zawodników',
    unofficial: 'nieoficjalna',
    load: 'Wczytaj do gry',
    download: 'Pobierz plik',
    loaded: 'Gotowe. Paczka działa od następnego konkursu lub sezonu. Jeśli gra jest otwarta w innej karcie, odśwież ją.',
    failed: 'Nie udało się wczytać. Pobierz plik i wczytaj go w grze.',
    back: 'Pobrany plik wczytasz w grze: „Ustawienia → Rywale z pliku…”. Tam też wrócisz do zmyślonych nazwisk.',
    items: [{ file: '/dodatki/skoczkowie-2026-27.json', name: 'Skoczkowie 2026/27', desc: '104 prawdziwych nazwisk: skoczkowie z punktami Pucharu Świata w sezonach 2025/26 i 2026/27 oraz czołówka Pucharu Kontynentalnego. Najmocniejsi skaczą w czołówce, w niższych ligach kariery zostają nazwiska zmyślone.' }],
  },
  home: {
    tagline: 'Klasyczne skoki narciarskie, nowa oprawa.',
    logoSub: 'skoki narciarskie',
    lead: 'Skoki jak w Ski Jump International 3, narysowane od nowa. Za darmo, w przeglądarce, bez instalowania i bez konta.',
    play: 'Graj teraz',
    source: 'Kod źródłowy',
    heroAlt: 'Mała skocznia o zmierzchu: skoczek w locie, oświetlona chata, choinka i bałwan',
    jump: {
      h: 'Skok',
      p: [
        'Ruszasz z belki, łapiesz próg, a w locie pilnujesz nart i wiatru. Na końcu telemark albo dwie nogi i czekanie na noty.',
        'Model lotu pochodzi z SJ3, więc skok czuje się znajomo. Najazd jest nowy, współczesny. Konkursy odbywają się w dzień, o zmierzchu i w nocy.',
      ],
    },
    career: {
      h: 'Kariera',
      beta: 'Kariera jest w wersji beta: wymaga jeszcze testów i balansu.',
      p: [
        'Zaczynasz jako junior na małej skoczni K30. Jeśli dobrze pójdzie, kończysz w Pucharze Świata i na mistrzostwach.',
        'Po drodze kupujesz narty, kombinezon, kask i buty, zatrudniasz trenerów i układasz plan treningu. Statystyki pamiętają, jak Ci szło w każdym sezonie.',
      ],
    },
    cup: {
      h: 'Puchar Świata i Turniej',
      p: [
        'Cały sezon z Turniejem Czterech Skoczni i lotami, sam Turniej z parami KO albo jeden konkurs na wybranej skoczni.',
        'W tabelach widać wynik każdego konkursu, jak w Skokach 2002. Przy jednym komputerze może grać od 1 do 4 osób, skacząc na zmianę.',
      ],
    },
    hills: {
      h: '38 skoczni i 17 scenerii',
      p: ['Od małej K30 po mamuty K200, od Tatr po Hokkaido. Przewiń i wybierz, gdzie dziś skaczesz.'],
      stripLabel: 'Wybrane skocznie, lista przewijana w poziomie',
      alt: 'Skocznia',
      list: [['zakopane', 'Zakopane', 125], ['planica', 'Planica', 200], ['oslo', 'Oslo', 120], ['chocholow', 'Chochołów', 30], ['sapporo', 'Sapporo', 123], ['rovaniemi', 'Rovaniemi', 95], ['innsbruck', 'Innsbruck', 120], ['kuopio', 'Kuopio', 80], ['predazzo', 'Predazzo', 98], ['wisla', 'Wisła', 120], ['vikersund', 'Vikersund', 200], ['calgary', 'Calgary', 89], ['kranj', 'Kranj', 85], ['ruka', 'Ruka', 120], ['lillehammer', 'Lillehammer', 123], ['willingen', 'Willingen', 130]] as [string, string, number][],
    },
    seasons: {
      h: 'Zima i lato',
      p: ['Śnieg i pełne trybuny, a latem zielone zbocza. Ta sama skocznia wygląda inaczej o każdej porze.'],
    },
    own: {
      h: 'Po swojemu',
      p: [
        'Masz własną listę zawodników? Wczytasz ją w menu „Ustawienia → Rywale z pliku…”. Swoim skoczkom nadasz imię, kraj i strój.',
        'Edytory skoczni i scenerii są w kodzie źródłowym. Uruchomisz je z repozytorium.',
      ],
    },
    alt: {
      lot: 'Skoczek w locie nad zeskokiem',
      zmierzch: 'Skocznia o zmierzchu przy światłach reflektorów',
      kariera: 'Ekran kariery w grze',
      sklep: 'Sklep ze sprzętem w trybie kariery',
      statystyki: 'Statystyki kariery',
      wyniki: 'Tabela z wynikami konkursów w sezonie',
      konkurs: 'Konkurs na skoczni z tablicą wyników skoku',
      lato: 'Skocznia latem',
      menu: 'Menu główne gry',
    },
    controlsH: 'Sterowanie',
    controls: [
      [['Enter'], 'ruszasz z belki, potem dalej'],
      [['↑', 'Spacja'], 'wybicie na progu'],
      [['→'], 'pochylenie w locie'],
      [['←'], 'odchylenie w locie'],
      [['T'], 'lądowanie telemarkiem'],
      [['R'], 'lądowanie na równe nogi'],
      [['V'], 'powtórka skoku'],
      [['+', '−'], 'belka startowa'],
      [['P'], 'pauza'],
      [['Esc'], 'przerwanie skoku; na belce: menu'],
    ] as [string[], string][],
    controlsNote: 'Na telefonie i tablecie gra się dotykiem (wersja mobilna jest testowana).',
    homage: 'Ski Jump World to fanowski, niekomercyjny hołd dla Ski Jump International 3 z lat 90.',
    homageLink: 'Przeczytaj, skąd się wziął.',
  },
  pages: {
    about: [
      { h: 'Czym jest Ski Jump World', p: ['Fanowska gra o skokach narciarskich w przeglądarce. Powstała jako hołd dla Ski Jump International 3 i rozwija jego pomysły: ten sam model lotu, współczesny najazd, nowa grafika i więcej trybów.'] },
      { h: 'Tryby gry', ul: ['Kariera (beta, wymaga jeszcze testów i balansu): od juniora na skoczni K30 do Pucharu Świata, ze sklepem, trenerami i statystykami.', 'Trening: skacz bez presji i ucz się skoczni.', 'Konkurs z komputerem: dwie serie, noty za styl i odległość.', 'Turniej Czterech Skoczni.', 'Puchar Świata.', 'Hot-seat: od 1 do 4 graczy na jednym komputerze.'] },
      { h: 'Plan wydań', ul: ['1.0: kariera (beta), mistrzostwa, Puchar Świata, Turniej Czterech Skoczni, konkurs i trening, 38 skoczni, 17 scenerii.', 'Własne paczki zawodników: już w grze, gotowa czeka w „Dodatkach”.'] },
      { h: 'Własne paczki zawodników', p: ['W samej grze nazwiska są zmyślone. Nieoficjalną paczkę z prawdziwymi znajdziesz na stronie „Dodatki”, a własną wczytasz w menu „Ustawienia → Rywale z pliku…” (plik JSON). Paczki robisz i udostępniasz na własną odpowiedzialność.'] },
      { h: 'FAQ', p: ['**Czy gra jest darmowa?** Tak, zawsze, i jest open source.', '**Czy potrzebuję konta?** Nie. Zapisy są lokalne, w przeglądarce.', '**Gdzie są moje zapisy?** W pamięci przeglądarki (localStorage/IndexedDB). Wyczyszczenie danych strony je usunie, dlatego warto zapisać kopię: „Ustawienia → Kopia zapisów…”.', '**Czy to oficjalna gra?** Nie, to projekt fanowski i niekomercyjny, niezwiązany z żadną federacją ani zawodnikami.', '**Czy będzie wersja na komputer (exe)?** Możliwe później, z tego samego kodu.'] },
    ],
    tribute: [
      { h: 'Skąd się to wzięło', p: ['Ski Jump International 3 (SJ3) Ville Könönena to jedna z tych małych gier, które zostają w głowie na lata: prosta, szybka i zaskakująco głęboka. Wiele osób, w tym autor tej strony, spędziło przy niej niezliczone godziny.', 'Ski Jump World to hołd dla tej gry. Model lotu pochodzi z SJ3, a reszta jest nowa: najazd, grafika, skocznie, tryby i edytory.'] },
      { h: 'Podziękowania', p: ['Dziękujemy Ville Könönenowi za stworzenie SJ3 i udostępnienie jej na licencji GPL-3.0. Dziękujemy też autorom portu SDL2, dzięki któremu kod oryginału da się czytać i uczyć się z niego.'], ul: ['Autor oryginału: Ville Könönen', 'Port SDL2 (GPL-3.0): github.com/suomipelit/skijump3-sdl', 'Font Silkscreen: licencja OFL'] },
      { h: 'Co jest, a czego nie ma', p: ['Z oryginału zostały: model fizyki lotu, część nazw w kodzie i sprite’y animacji (na tej samej licencji). Nie ma cudzych grafik ani znaków towarowych: nazwy sprzętu są własne.'] },
    ],
    author: [
      { h: 'Cześć, jestem Łukasz', p: ['Robię tę grę po godzinach, bo zawsze chciałem zobaczyć SJ3 z nowoczesną grafiką. Pomagają mi w tym narzędzia AI, a decyzje o wyglądzie i zasadach gry są moje.', 'Pomysły, błędy i uwagi są mile widziane: zgłoś je w repozytorium albo na społeczności.'] },
    ],
    addons: [
      { h: 'Co tu jest', p: ['Pliki, które zmieniają grę po Twojemu. Bez nich gra działa tak samo dobrze.', '**Dodatki są nieoficjalne.** Nie stoją za nimi zawodnicy, związki ani organizatorzy zawodów. Paczka to tylko lista nazwisk i krajów z publicznych wyników: bez zdjęć, sponsorów i danych prywatnych.'] },
      { h: 'Dodaj swoją', p: ['Masz własną paczkę zawodników, skocznię albo styl? Wrzuć plik na Discorda, a najlepsze trafią na tę stronę. Wzór paczki pobierzesz w grze: „Ustawienia → Rywale z pliku…”.'] },
    ],
    community: [
      { h: 'Dołącz do rozmowy', p: ['Pytania, pomysły i wasze skocznie: najlepiej pod ręką, bez własnego forum do utrzymania. Dlatego społeczność mieszka na Discordzie.'] },
      { h: 'Zgłaszanie błędów', p: ['Opisz, co się stało, w jakiej przeglądarce i na jakim urządzeniu. Zrzut ekranu bardzo pomaga.'] },
    ],
    privacy: [
      { h: 'Krótko', p: ['Gra i ta strona nie wymagają konta i nie zbierają danych osobowych. Nie używamy reklam ani śledzących ciasteczek.'] },
      { h: 'Zapisy gry', p: ['Postęp, ustawienia i wyniki są zapisywane tylko w Twojej przeglądarce (localStorage/IndexedDB). Nie wysyłamy ich na żaden serwer. Możesz je usunąć, czyszcząc dane strony.'] },
      { h: 'Serwer', p: ['Strona jest hostowana statycznie. Dostawca hostingu może zapisywać standardowe logi (adres IP, czas żądania). Jeśli dodamy statystyki, to bez ciasteczek i z informacją tutaj.'] },
      { h: 'Linki zewnętrzne', p: ['Strony takie jak GitHub i Discord mają własne zasady prywatności.'] },
    ],
    license: [
      { h: 'Kod', p: ['Kod gry jest na licencji GNU GPL v3 lub nowszej, bo wywodzi się z Ski Jump International 3, wydanego na tej licencji. Oznacza to, że możesz go używać, zmieniać i rozpowszechniać, pod warunkiem że pochodne wersje też zostaną otwarte na GPL.'] },
      { h: 'Grafiki i dźwięki', p: ['Sprite’y pochodzące z SJ3 są na GPL-3.0. Pozostałe grafiki i dźwięki w grze: licencja do ustalenia przed wydaniem (np. CC BY 4.0 dla nowych grafik).'] },
      { h: 'Czcionka', p: ['Silkscreen: SIL Open Font License.'] },
      { h: 'Znaki towarowe', p: ['Projekt jest niezależny i nie ma związku z żadną federacją, organizatorem ani zawodnikami. Nazwy sprzętu i zawodnicy w grze są wymyśleni, a skocznie noszą nazwy miejscowości.'] },
    ],
    press: [
      { h: 'W skrócie', p: ['**Ski Jump World** to darmowa, open source’owa gra o skokach narciarskich w przeglądarce, fanowski remake Ski Jump International 3 z nową, rysowaną od zera grafiką SVG.'] },
      { h: 'Fakty', ul: ['Platforma: przeglądarka (komputer, telefon), bez instalacji.', 'Cena: za darmo.', 'Licencja: GPL-3.0-or-later.', 'Autor: Łukasz.', 'Technologia: TypeScript, Vite, grafika SVG.'] },
      { h: 'Materiały', p: ['Zrzuty ekranu są na stronie głównej. Możesz ich używać do artykułów i recenzji, z podaniem źródła.'] },
    ],
  } as Record<PageKey, Section[]>,
  changelog: {
    pending: 'w przygotowaniu',
    intro: 'Historia zmian zaczyna się od pierwszej publicznej wersji.',
    entries: [
      { version: '1.0', items: ['Pierwsze wydanie publiczne.', 'Kariera (beta) od juniora na skoczni K30 do Pucharu Świata: mistrzostwa, sklep ze sprzętem, trenerzy, statystyki.', 'Puchar Świata, Turniej Czterech Skoczni, konkurs, trening, hot-seat dla 1–4 graczy.', 'Wyniki każdego konkursu w tabelach sezonu.', 'Dodatki od graczy, na początek nieoficjalna paczka z prawdziwymi nazwiskami.', 'Wyzwania: wyślij znajomym link i skaczcie w tych samych warunkach.', '38 skoczni i 17 scenerii; dzień, zmierzch i noc, zima i lato.', 'Model lotu z SJ3, współczesny najazd. Zapisy lokalne z eksportem do pliku.'] },
    ],
  },
  links: { repo: 'Repozytorium (GitHub)', discord: 'Discord', issues: 'Zgłoś błąd (GitHub)', contact: 'Kontakt e-mail', open: 'Otwórz' },
  switchTo: 'English',
};

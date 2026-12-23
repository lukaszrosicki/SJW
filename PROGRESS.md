# PROGRESS

## Stan (2026-12-22, gałąź `sjw-1.0`, niescalona)
- Gra: kariera (od K30 do Pucharu Świata), Puchar Świata, Turniej Czterech Skoczni, konkurs, trening, hot-seat 1–4, statystyki, kopia zapisów w pliku.
- 35 skoczni (18 PŚ, 17 na niższe ligi), 17 stylów scenerii rysowanych z kodu (docs/25), pory dnia, zima i lato.
- Strona w `site/` (Astro) w stylu gry. Wydanie: `npm run zip` → `release/SkiJumpWorld.zip`.

## Nie sprawdzone
- Gra ręką z klawiatury po ostatnich zmianach (sprawdzane automatem), Firefox, telefon, 4K, słabszy sprzęt.
- Brzmienie dźwięków na tle nowych scen.

## Uwagi otwarte
- Edytory działają tylko z kodu (`npm run dev`), nie ma ich w wydaniu. Nowa skocznia z generatora nie wybiera jeszcze sama stylu z docs/25.
- W karierze jury daje w niższych ligach wyższą belkę (jun +8, Puchar Międzynarodowy +6, PK +5): zmiana balansu do oceny w grze.
- Strona: brak adresu kontaktowego i daty wydania (`site/src/site.config.ts`). Licencja nowych grafik i dźwięków do ustalenia (strona „Licencja”).

## Dziennik (najnowsze na górze)
### 2026-12-24 · Zawieszanie po przełączeniu i „beta” kariery (gałąź `claude/fix-1-0-stability-795d08`)
- Przyczyna: po utracie fokusu lub schowaniu karty pętla pauzowała bez panelu (`loop.ts`), pomagało tylko Esc i „Graj dalej”. Teraz trwający skok pokazuje panel „Przerwa”, a menu i tabele działają dalej; wyjątek w klatce nie zatrzymuje pętli.
- Sprawdzone w headless Chrome na zbudowanej stronie (karta, klik poza ramką, pełny ekran; wszystkie tryby). Nie: Firefox, telefon, ręczny Alt+Tab.
- Kariera oznaczona jako beta w menu, na jej ekranach i na stronie. Balans i zapisy bez zmian.
### 2026-12-22 · Porządek przed 1.0
- Pasek deweloperski (skocznia, belka, wiatr, konkurs) zniknął z gry. W wydaniu nie ma też haków `window.sj*`, `sw.js` ani klawiszy zmiany skoczni, śniegu i skali.
- Usunięte generatory low poly (`generatory_pasm/`), edytor stylów, style warstwowe i ich pliki: gra rysuje krajobraz z kodu (docs/25). Edytor skoczni został (tylko z kodu).
- Karta „Dźwięk” jest teraz w edytorze skoczni.
### 2026-12-22 · Wersja 1.0 (do zatwierdzenia)
- Grafika z kodu: 17 stylów, nowy skoczek, luźniejsze miasteczka, drzewa bez liści zimą, Planica bez jeziora, Innsbruck i Wisła z wybiegiem w górę, 7 nowych małych skoczni.
- Nowe menu (obraz: `node tools/menu-art.mjs`), HUD z flagami, tabele z wynikami każdego konkursu, statystyki sezonu i kariery, sklep z zyskiem w metrach i premią za komplet.
- Rekord skoczni liczy też skoki CPU z symulacji. Kopia zapisów w pliku. Start gry ok. 2 s, menu skaluje się z oknem.
- Pliki startowe nazywają się teraz „Start gra.bat” i „Start edytor.bat”; stara nazwa SJ4 zniknęła z wydania. Nowa strona w stylu gry.
### 2026-12-16 · Prostszy sklep kariery (do zatwierdzenia)
- Jeden rodzaj sprzętu na kategorię, 5 modeli z własnymi nazwami po 8 kolorów. Zapis kariery `version: 2` z migracją (dawne typy scalone, pieniądze za dubel wracają).
### 2026-12-10 · Generator krajobrazu, etap 2: palety (docs/24, do zatwierdzenia)
- `public/palettes/tatra.json`: 93 kolory (rampy 7/5/6 tonów, nowe: rock2, forest2, concrete, steel, matting). Zakopane bajt w bajt jak było.
- Test kolorów scen wszystkich skoczni. Wyjątek: pień choinki `#3a2418` zaszyty w `poly-core.js` (w 5 stylach wychodzi poza paletę).
### 2026-12-10 · Generator krajobrazu, etap 1 (docs/24, do zatwierdzenia)
- Format stylu v2: pole `layers` (kolejność warstw), nakładane na końcu budowy sceny (`src/vector/style/layers.ts`). `tatra` w v2.
- Zakopane buduje się bajt w bajt jak przed zmianą. 4 SVG gór i zboczy w repo są starsze niż styl (jak dotąd), nie przebudowane.
### 2026-12-10 · Sklep kariery jak w Skokach 2002 (zatwierdzony 2026-12-16)
- Przymierzalnia, siatka modeli T1–T5 (po 4 kolory), zakładki kategorii, kłódki ponad licencję. Wygląd skoczka (panel i skocznia) wynika ze sprzętu; start w klubowym.
- `src/game/careerLook.ts`; w zapisie nowe opcjonalne `equipment.colors` (stare zapisy czytają się bez migracji). Kolor butów widać tylko w menu.
### 2026-12-10 · UI w konwencji SJ3 (do zatwierdzenia)
- `src/ui/theme.css`: wspólne zmienne `--sj-*` i klasy (panel, pasek tytułu, przycisk, tabela). Granat, biały tekst, złoty wybór.
- Menu po lewej z numerami (klawisze 1–9); HUD smooth: skocznia i klasyfikacja prawy górny róg, seria i zawodnik lewy dolny, wiatr i światła prawy dolny.
- Zrzuty w `shots/ui-przed` i `shots/ui-po`. Panel dev i edytor bez zmian.
### 2026-12-10 · Wizualne ekrany kariery (do zatwierdzenia)
- Pełnoekranowe strony zamiast list: panel skoczka (wygląd ze stroju, umiejętności, sprzęt, sztab), sklep z obrazkami i opisem, trenerzy z portretami i opisami, pasek sezonu.
- `src/ui/careerView.ts` (opakowuje menu), `careerArt.ts` (SVG z kodu), `career.css` na zmiennych `theme.css`. Logika i zapisy bez zmian.
### 2026-12-10 · Poprawka `npm run shot`
- `--hill` otwiera już wskazaną skocznię (wcześniej zawsze Zakopane); skrypt przerywa, gdy gra otworzy inną.
### 2026-12-10 · Tryb kariery (docs/23, K1–K9 + część K10)
- Menu „Kariera”: 3 sloty, junior → FIS → COC → PŚ, trening, sprzęt, trenerzy, innowacje/DQ, IO/MŚ/loty (4 serie), Hall of fame.
- 10 nowych skoczni niższych lig (`content/hills/career.json`), sceny SVG ok. 40 MB razem. Mody w `createModernState`; wzory fizyki bez zmian.
- Skala umiejętności ok. +45% (zatwierdzona 2026-12-16). Otwarte: balans stylów gry, ręczne granie.
### 2026-12-10 · Dalekie góry `tatra`: jeden plan z piętrami (do zatwierdzenia)
- Generator gór: `meadowBand`, `woodBand` (hale i las), `lean` (masyw w jedną stronę); inne style rysują się bez zmian.
  `tatra`: plan `far` wyłączony, wariant A (płytkie przełęcze, różne szczyty), przebudowane tylko góry Zakopanego.
- Zakopane przywrócone z `C:\dev\SJ4` (przypadkowe zmiany w `shots/zakopane-moje-zmiany-2015/`). Uwaga: pełna przebudowa
  zmienia też zbocza i pagórki, bo styl jest nowszy niż pliki sceny.
### 2026-12-10 · G0: zrzuty referencyjne (docs/22)
- `npm run shot` (`tools/shot.mjs`, `src/game/shot.ts`): start / K / wybieg × dzień / zmierzch + arkusz 3×2 w `shots/`,
  z gry w headless Chrome; ten sam stan daje ten sam PNG. Styl wzorcowy: `tatra`. Scen ani fizyki nie ruszano.
### 2026-12-10 · Czyste repo
- Z poprzedniego repo przeniesione tylko to, czego używają gra i edytor, plus testy i bieżąca dokumentacja. Historia gita
  i dziennik prac zostały w starym repo (`C:\dev\SJ4`).
- Kod gry i fizyka bez zmian. Testy, które porównywały z plikami oryginału (PCX, HILLBASE), usunięte; testy fizyki czytają
  te same profile z `src/testdata/hills-v1`. `ANIM.SKI` leży w `src/testdata/` (testy skoczka, `tools/jumper-art.mjs`).
- Poprawiony `npm run zip`: tworzył archiwum TAR z nazwą `.zip`, gdy w PATH był `tar` z Gita.
### 2026-12-10 · Generator krajobrazu, etapy 3–7
- Edytor stylów `style-editor.html`: warstwy, generatory z zatwierdzaniem wariantów, sprite'y, mgły, faktury; podgląd na 3 skoczniach.
- Skocznia wybiera lub losuje warianty stylu. Bez wariantów build Zakopanego jest bajtowo taki sam; złotych hashy nie ruszano.
- Do dopracowania z użytkownikiem: wygląd faktur i mgieł (dzienna mgła na śniegu ledwo widoczna), ograniczenia w docs/24.

## 2026-12-11 · Generator krajobrazu, runda 2: palety i dalekie góry
Karta „Paleta” i paleta tatra 169 kolorów; piętra gór, wieczny śnieg, spłaszczone szczyty i wulkany, pędzel ze sprite'ami,
jeden szeroki plan dla wszystkich skoczni, paralaksa w pliku stylu. Wygląd gór się zmienił (świadomie); skocznie nieprzebudowane,
czekają na akcept. zakopane-mountain-2 po przebudowie: ok. 580 kB (było 240).

## 2026-12-11 · Niebo i generator pagórków i jezior zaakceptowane
Nowe chmury (scalone elipsy) i generator `generator-pagorkow-v1.html` (warstwy `near-1`…`near-8`) zatwierdzone przez użytkownika.
Skocznie nieprzebudowane; pole `front` chmur to na razie same dane.

## 2026-12-16 · Generator krajobrazu, runda 3: lato, las w rzędach, sprite'y
Śnieg na pagórkach topnieje latem (wybór pokrycia letniego), nowa warstwa lasu pod pagórkiem, zbocza mają zieleń i rzędy w dół.
Sprite'y stylu: dowolna warstwa, przeciąganie myszką, wspólne pliki w public/assets/sprites (podmiana działa w grze).
Świadomie zmienił się wygląd zboczy z drzewami (domyślne dwie zielenie); skocznie nieprzebudowane.

## 2026-12-16 · Zostaje jeden styl: tatra
Usunięte pozostałe style, tatra bez zatwierdzonych wariantów. Zbudowane skocznie nie zmieniły wyglądu i nie wskazują już stylu
(świt i noc liczone z reguł domyślnych); przebudowa `npm run hills` da im tatra. Kopie 4 stylów zostały jako dane testów.

## 2026-12-16 · Edytor stylów buduje skocznie (orkiestracja, etap 1)
Karta „Skocznie” w style-editor.html: wybór skoczni i budowa ich scen w otwartym stylu. Sprawdzone na falun (zmiany plików wycofane).
Dalej do uzgodnienia: nowa skocznia z tej karty i drobne odchylenia sceny na skocznię.

## 2026-12-16 · Detale skoczni: konstrukcja, bandy, napisy na zeskoku, belka i ścianka
Podpory znikają za zboczem (bez śnieżnych stóp i skosów), tony łagodniejsze, gotowe tekstury także w edytorze skoczni.
Bandy: śnieżynka/góry/SJW i długa z nazwą skoczni. Wzory na zeskoku można obracać i pisać nimi napisy.
Nowa belka; ścianka za nią tylko w konkursie (public/assets/sprites/sprite.start-wall.svg). Świadomie odświeżone hashe scen.

## 2026-12-16 · Bandy, mgły, warianty stylu
Bandy idą po spadku, góry jako biały zarys, pola band (pętla) edytuje się w edytorze skoczni (vector.bands).
Mgły: trzy stałe miejsca między warstwami (ustawione w tatra), po trzy suwaki. Skocznia może wziąć wariant z innego stylu.
Orkiestracja dalej: światła i dźwięki w stylu, lista warstw z typami.

## 2026-12-16 · Bandy w stylu, prostszy edytor skoczni
Układ band jest w stylu (edytor stylów, karta „Bandy”), pola mogą brać napis ze skoczni (nazwa, K, HS). Napisy wyśrodkowane.
Edytor skoczni ma tylko karty skoczni: schowane generatory, warstwy i kolory, usunięta podbudowa (robi to styl).

## 2026-12-16 · Snopy z matryc, kibice w stylu
Reflektory-sprite'y (od 6 lamp) rzucają w dół trapezowy snop o zmierzchu i w nocy.
Kibiców ustawia styl (karta „Kibice”; tatra: pełne trybuny). Przebudowa usuwa stare, podwójne sprite'y strefy z nazwą skoczni.

## 2026-12-16 · Uproszczenie edytorów, etap 1
Edytor skoczni: Linie w karcie „Skocznia”, PK/plsave/vxfinal w „Zaawansowane” (strojone przy zapisie po zmianie profilu lub K), karta „Wydajność”, link do stylu.
Edytor stylów: karty Styl (nazwa, autor, skrót), Skocznia, Niebo, Góry, Pagórki, Zbocza, Za skocznią, Mgły, Warstwy; bez „Skocznie”. Plan: etapy 2–6 w dokumencie „SJW: uproszczenie edytorów”.

## 2026-12-16 · Uproszczenie edytorów, etap 2
Edytor stylów: rzędy kibiców na trybunach (automatyczne ze sprite'a albo ręczne, przeciągane w podglądzie; zapis w miejscu trybuny w stylu),
skok testowy w edytorze, karty Niebo–Zbocza z „Losuj”, „Zatwierdź” i „Więcej ustawień” w generatorze.
- 2026-12-16 · uproszczenie edytorów, reszta: najazd, barierki, tabliczki, snopy świateł i dźwięk są teraz w stylu (`jump`, `beam`, `sound`); stały pasek warstw, karta „Wydajność” (benchmark, kontrast, wypiek) i miękkie przygaszenie tła (`veil`, domyślnie 0).
- Gracze: bez serwera dev zapisy edytorów zostają w przeglądarce (`public/sw.js`), Eksport/Import jednym plikiem w obu edytorach. Edytory nadal tylko w `build:dev` (wydanie bez nich).

## 2026-12-22 · 1.0: scenografia od nowa, wzorzec Tatry (Zakopane)
Nowy moduł `src/vector/scenery` (docs/25): cała scena z kodu, bez plików SVG na skocznię; pory dnia, lato, pełne trybuny, snopy świateł. Na razie tylko Zakopane, czeka na ocenę.
Pamięć obrazów Zakopanego 352 → 110 MB. Stary zapis warstwowy jest w `src/testdata/layered`. Porządki: `main.ts` podzielony na `src/app`, test granic modułów.
Do zrobienia po ocenie: pozostałe style, usunięcie starych plików `zakopane-*.svg`, uproszczenie edytorów.

## 2026-12-22 · 1.0: zawodnicy CPU i jury dopasowani do skoczni
Każda skocznia ma własne strojenie stawki (`hillTuning`, docs/17 §2 i §6): czołówka ląduje ok. K, koniec listy ok. 0,78 K, upadki czołówki 0,5% (najwięcej 2,3%). Jury liczy się z HS.
Ligi przesunięte na 40/70/100, żeby kariera była tak trudna jak dotąd. Test `bands.test.ts`.

## 2026-12-22 · 1.0: Zakopane po uwagach, nowy rysunek skoczka
Szersze granie z mniejszą liczbą szczytów, gęsty las, zwarte miasteczko, czytelny zeskok, płaski wybieg, najazd na zboczu; budowa skoczni w `vector.build` (docs/25). Bez flagi rosyjskiej.
Skoczek: zwężane kończyny, kask, gogle, buty, wiązania, plastron; płynne przejścia między pozami (`GLIDES` w `tween.ts`) i praca rąk w locie. Klatki rysuje gra przy starcie (`sets.ts`), pliki `assets/svg/jumper` usunięte.
Pomiar (Zakopane, 1080p): obrazy sceny 141 MB w pamięci, wypiek ok. 0,45 s, klatka średnio 13,6 ms. Do zrobienia: pozostałe style.

## 2026-12-22 · 1.0: 13 stylów scenografii, każda skocznia ma swój
Style w `src/vector/scenery/styles.ts` (lista i skocznie w docs/25), nowe budynki startu, domy, punkty charakterystyczne, jeziora i fiordy, drzewa liściaste, flagi krajów. Szersze i prostsze choinki, na bandach śnieżynki zamiast skoczka.
Wygląd wszystkich skoczni zmieniony świadomie. Do zrobienia po ocenie: styl dla nowych skoczni w generatorze, usunięcie starych plików warstw, uproszczenie edytorów.

## 2026-12-22 · 1.0: nowe tryby, kariera, trener, hosting
Król skoczni, Puchar Drużynowy, Loty narciarskie (3 nowe mamuty), pary KO w Turnieju 4 Skoczni. Usunięte stare pliki scen (41 MB). Kariera: 8 poziomów sprzętu (zapis v3, migracja), MŚ juniorów i drużynówki, stroje klubowe na start, zakładki, kasa, cel sezonu, pierwsze kroki.
Trener przed skokiem i po nim (docs/10 §8a), podpowiedzi klawiszy na żywo w 3 pierwszych skokach, wyłączany w Ustawieniach. Przycisk głośnika zawsze na ekranie. Noty zależą od techniki.
Ręce w locie ruszają się tylko przy niestabilnej sylwetce. Miasteczka wchodzą na pagórek, gdy zasłania je trybuna (wygląd scen zmieniony świadomie); szyb windy zamiast szklanej wieży; większa chorągiewka rekordu. Hosting: docs/26.
Do sprawdzenia ręcznie: balans not i zarobków w długiej karierze, dźwięk, Firefox, telefon.

## 2026-12-22 — zasady, warunki, pauza, powitanie skoczni (część 1 uwag)
Mamuty: 120 pkt za K i 1,2 pkt/m. Przeliczniki wiatru mierzone z belki jury (były za małe), słabsi startują z wyższych belek. Warunki (`src/game/conditions.ts`): zima/lato, pora dnia, śnieg/deszcz, kibice; w sezonie losowane raz, w treningu i konkursie wybiera gracz; kwalifikacje bywają wcześniej i przy mniejszej widowni.
Esc = przerwa z wyjściem do menu. Najazd kamery i powitanie (`introCamera.ts`, `welcome.ts`). Puchar Letni osobno i przed PŚ w karierze. Flaga Słowenii z herbem, ścianka za belką usunięta, narty idą za podjazdem wybiegu.

## 2026-12-22 — uwagi, część 2: narty, drzewa, powitania, kariera
Narty na wybiegu: w połowie skoków gra kładła je na płasko (losowa flaga `attached`); teraz sylwetka obraca się dokładnie do nachylenia (`groundAngle`). Drzewa i głazy mają cień i zaspę, dół stoku zamyka las; pod najazd kamery warstwa ziemi ma mały obraz całości (`VecBitmap.under`). Wypiek na Kulmie ok. 1 s.
Powitania: dialog dwóch komentatorów w duchu Skoków 2002 (`welcome.ts`, własne słowa). Kariera: docs/23 na końcu. Sklep: kategorie przypięte na górze.
Online: pomysł, bez kodu: wyzwanie linkiem (ziarno + wejścia, `replay.ts`); przed tym test zgodności funkcji Math.* między przeglądarkami.

## 2026-12-22 — uwagi, część 3: las, powitania, wyzwania, strona z grą
Las za trybunami: między górnym a dolnym rzędem drzew był pusty pas, więc drzewa wisiały. Teraz las jest ciągły do dołu (`deepWood`, `town` w valley.ts), także za najazdem; grafika menu, obrazki skoczni i zrzuty na stronie zrobione od nowa.
Powitania według wzorów użytkownika: spokojne zdania z telewizji, osobne dla każdej skoczni, bez żartów (`welcome.ts`); drugie zdanie tylko przed konkursem.
Wyzwania przez link (docs/27). Pełny ekran: przycisk i klawisz F. Strona: gra w stronie pod `/graj/`, działa w podkatalogu (GitHub Pages), workflow `Strona` uruchamiany ręcznie, `Start strona.bat` (docs/26). Niesprawdzone: zgodność skoków między Chrome a Firefoksem/Safari, telefon, sam workflow na GitHubie.

## 2026-12-22 — przed pierwszym wysłaniem na GitHuba
Sklepik usunięty ze strony, Discord i repozytorium podpięte. Nowa podstrona „Dodatki” (`/dodatki/`, `/en/add-ons/`) z nieoficjalną paczką 104 prawdziwych nazwisk: do pobrania albo jednym przyciskiem do gry.
Paczka może mieć `"ordered": true`: kolejność to siła, forma sezonu przesuwa o kilka miejsc; w Pucharze Kontynentalnym bez czołówki, niżej nazwiska zmyślone. Źródło: klasyfikacje PŚ i PK z pl.wikipedia.org (stan na 20.12.2026).
FIS Cup to teraz Puchar Międzynarodowy (id `fis` w zapisach bez zmian). Naprawione: paczka krótsza niż stawka wywracała konkurs, trenerzy brali nazwiska z paczki.

# 19 — Kalendarz Pucharu Świata 2026/2027 i uwagi do trybu gry

> Źródło: lista użytkownika z 2026-12-08. Wejście dla kroku 3 (generator skoczni) i kroku 4b (poprawki trybu gry).

## Skocznie (kolejność = kolejność w kalendarzu)

| # | Miejscowość (skocznia) | id | K | HS | Charakter profilu | Styl |
|---|---|---|---|---|---|---|
| 1 | Lillehammer (Lysgårdsbakken) | lillehammer | 123 | 140 | Długi, łagodny najazd, dość płaska parabola, rozległy bezpieczny zeskok | scandinavian-hills |
| 2 | Ruka (Rukatunturi) | ruka | 120 | 142 | Duża różnica K–HS, mocne wybicie, wysoka parabola | finnish |
| 3 | Wisła (im. Adama Małysza) | wisla | 120 | 134 | Strome lądowanie tuż za K, szybkie wytracanie wysokości za 130 m | beskids |
| 4 | Titisee-Neustadt (Hochfirstschanze) | titisee | 125 | 142 | Profil wkomponowany w zbocze, nisko zawieszona parabola, dalekie lądowania | alpine |
| 5 | Engelberg (Gross-Titlis-Schanze) | engelberg | 125 | 140 | Wyraźna buła za progiem, długi stromy zeskok | alpine |
| 6 | Oberstdorf (Schattenbergschanze) — TCS | oberstdorf | 120 | 137 | Stromy próg, wysoka trajektoria nad bulą, mocno nachylony środek zeskoku | alpine |
| 7 | Garmisch-Partenkirchen (Große Olympiaschanze) — TCS | garmisch | 125 | 142 | Bardzo płynny profil, niski lot tuż nad zeskokiem | alpine |
| 8 | Innsbruck (Bergisel) — TCS | innsbruck | 120 | 128 | Mała różnica K–HS (8 m), krótki najazd, strome wypłaszczenie | alpine |
| 9 | Bischofshofen (Paul-Ausserleitner) — TCS | bischofshofen | 125 | 142 | Bardzo długi, płaski najazd, niska parabola, bardzo długi zeskok | alpine |
| 10 | Zakopane (Wielka Krokiew) | zakopane | 125 | 140 | Klasyczny, dynamiczny profil, wysokie wybicie, głęboki zeskok w niecce | tatra |
| 11 | Sapporo (Ōkurayama) | sapporo | 123 | 137 | Krótki stromy próg, mocne wyniesienie | japanese |
| 12 | Willingen (Mühlenkopfschanze) | willingen | 130 | 147 | Największa duża skocznia, duże prędkości na progu, długie szybowanie | alpine |
| 13 | Lake Placid (MacKenzie Intervale) | lake-placid | 115 | 128 | Starszy typ profilu, wysoka wieża najazdu, wyraźny garb | calgary |
| 14 | Lahti (Salpausselkä, duża) | lahti | 116 | 130 | Krótki najazd, szybkie przejście do lotu, małe przewyższenie nad bulą | finnish |
| 15 | Lahti (Salpausselkä, normalna) | lahti-nh | 90 | 100 | Kompaktowy, techniczny, duży kąt odbicia | finnish |
| 16 | Vikersund (Vikersundbakken) — loty | vikersund | 200 | 240 | Płaski tor lotu nisko nad zeskokiem przez cały skok | scandinavian-hills |
| 17 | Oslo (Holmenkollbakken) | oslo | 120 | 134 | Stalowy najazd bez podparcia, zeskok-amfiteatr otwarty na fiord | scandinavian-fjord |
| 18 | Planica (Letalnica) — loty | planica | 200 | 240 | Wysoka parabola na początku, bardzo stromy zeskok | alpine |
| 19 | Bad Mitterndorf (Kulm) — loty | kulm | 200 | 235 | Nisko nad bardzo długim zeskokiem; tylko puchar w lotach i kariera | tyrol |
| 20 | Oberstdorf (Heini Klopfer) — loty | oberstdorf-loty | 200 | 235 | Stromy rozbieg z betonowej wieży, wysoki lot; tylko puchar w lotach | alpy |
| 21 | Harrachov (Čerťák) — loty | harrachov-loty | 185 | 210 | Najmniejszy mamut, mocne wybicie; tylko puchar w lotach | karkonosze |

„Charakter profilu” to wskazówka dla generatora profilu (parametry najazdu, progu, zeskoku). Nie jest to wierne odwzorowanie prawdziwych skoczni.

## Format sezonu

- **Dwa konkursy na każdej skoczni**, poza TCS (Oberstdorf, Garmisch, Innsbruck, Bischofshofen: po jednym, system KO).
- **Lahti:** jeden konkurs na skoczni dużej i jeden na normalnej (do potwierdzenia przez użytkownika).
- **Loty:** Vikersund i Planica. Klasyfikacja lotów.
- **Planica:** jedne kwalifikacje do obu konkursów i osobna klasyfikacja „małych punktów” (jak TCS, suma not).
- Mamut: do konkursu wchodzi 40, na pozostałych 50.

## Uwagi użytkownika do trybu gry (krok 4b)

Punkty 1–2 zgłoszone jako niedziałające.

1. Gracz, który odpadnie w kwalifikacjach, nie skacze w konkursie. Odpadnięcie w 1. serii oznacza brak skoku w 2. serii.
2. W KO (TCS) oznaczenie **LL** przy lucky loserach.
3. Trudność co najmniej jak w SJ3, ale skalibrowana: brat (w SJ3 około 3.–5. miejsce w PŚ) ma problem z przeskakiwaniem punktu K. Porównać z oryginałem.
4. Rekompensata za belkę tylko, gdy gracz sam obniży belkę i skoczy co najmniej 95% HS (przepis FIS).
5. Na rozbiegu zostaje sprite belki — błąd do naprawy.
6. Oznaczenia na skoczni: linia „do kwalifikacji”, „do prowadzenia” oraz rekord skoczni. Stara pikselowa chorągiewka rekordu do wymiany.
7. Noty za styl niższe przy skoku krótszym od K (lub ułamka K). Sprawdzić przepisy FIS i oryginał SJ3.
8. Pełnoekranowe menu główne gry.
9. Tworzenie profilu skoczka.
10. W buildzie release tryb deweloperski wyłączony.
11. Na koniec cyklu (TCS, loty, Planica, cały PŚ) tabela klasyfikacji. Po sezonie możliwość przejrzenia wszystkich klasyfikacji.

## Stan po kroku 4b

1. Odpadanie działało już w warstwie konkursu (testy: `src/game/elimination.test.ts`, jeden człowiek, hot-seat, KO, zwolniony). Zamieszanie brało się prawdopodobnie z jednakowego stroju gracza i CPU. Teraz każdy człowiek skacze w swoim stroju, a w KO zwolnieni mają znak „PŚ”.
2. LL widać w tabeli 1. serii, w wynikach końcowych i w HUD.
3. Belka jury dobrana tak, by czołówka CPU lądowała na K jak w SJ3 (docs/17 §6). Fizyka bez zmian.
4. Własna belka: punkty tylko od 95% HS (docs/17 §5).
5. Sprite belki stoi przy prawdziwej belce Modern.
6. Linie „do prowadzenia”, „do awansu”, „do wygrania pary” i wektorowy proporczyk rekordu (docs/17 §7).
7. Noty pod K jak w SJ3 (−0,5 za każde 6 m poniżej K+5%).
8. Menu pełnoekranowe.
9. Profile skoczków (docs/19_PUCHAR_SWIATA §6).
10. `npm run build` bez trybu deweloperskiego; `npm run build:dev` z nim.
11. Tabele końca cyklu i menu „Klasyfikacje” (docs/19_PUCHAR_SWIATA §8).

Kalendarz w `content/calendars/world-cup.json` ma 30 konkursów na id z tej tabeli (`pack-<id>`). Gra pokaże go, gdy krok 3 doda skocznie.

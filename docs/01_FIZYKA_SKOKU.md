# 01 — Specyfikacja fizyki skoku / Jump Physics Specification

> Dokument dwujęzyczny PL/EN. Źródło: `SJ3.PAS` → `procedure hyppy` (linie ~763–2783), `MAKI.PAS`, `TUULI.PAS`, `SJ3TABLE.PAS`, `SJ3HELP.PAS`.
> Bilingual document. All formulas below are reverse-engineered **verbatim** from the original; they are the reference for the "Classic" ruleset and for parity tests.

---

## 0. Konwencje / Conventions

**PL** — Symulacja działa w **stałym kroku 70 ticków/s** (`SDLPORT.targetFrames = 70`). Wszystkie stałe są skalibrowane na tick, nie na sekundę. Układ współrzędnych: piksele bitmapy skoczni 1024×512, **Y rośnie w dół**. Zaokrąglenie `round` w oryginale to *half away from zero* (własna implementacja w `SJ3HELP`), a `nsqrt(x) = sign(x)·√|x|`. Typ `single` = float32.

**EN** — The simulation runs at a **fixed 70 ticks/s**. Every constant is per tick. Coordinates are hill-bitmap pixels (1024×512), **Y grows downward**. The original `round` is *half away from zero* (custom, not FPC's banker's rounding); `nsqrt(x) = sign(x)·√|x|`. `single` = float32.

| Symbol (nowy / new) | Oryginał | Opis PL | Description EN | Start |
|---|---|---|---|---|
| `distX` | `matka` | dystans poziomy od progu (px, <0 rozbieg) | horizontal distance from table edge | `-KeulaX + 10` |
| `x` | `x` | `round(distX + KeulaX + 0.5)` | pixel column | – |
| `posY` | `kor` | pozycja pionowa | vertical position | `ground(x)` |
| `speedX` | `px` | prędkość pozioma (×0.01 px/tick) | horizontal speed | 0 |
| `impulse` | `py` | impuls wybicia | take-off impulse | 0 |
| `fallFactor` | `pl` | współczynnik opadania | fall (gravity − lift) factor | `hill.plsave` |
| `bodyAngle` | `kulma1` | kąt sylwetki 0–900 (≈0–90°) | body angle | 0 |
| `skiPitch` | `kulmas` | wychylenie nart | ski pitch (visual + wobble) | 0 |
| `takeoffTicks` | `ponnistus` | licznik wybicia | take-off counter | 0 |
| `flightTime` | `t` | czas lotu | flight time | 0 |
| `landing` | `landing` | 0 brak, 1 telemark, 2 równonóż | 0 none, 1 telemark, 2 two-footed | 0 |

Parametry skoczni / Hill parameters (`HILLBASE.SKI`): `kr` (K-point, m), `pk` (length scale, stored ×100), `plsave` (base fall factor, stored ×10000), `vxfinal` (inrun max speed).

---

## 1. Profil skoczni / Hill profile (`MAKI.LaskeLinjat`)

**PL** — Geometria nie jest zapisana jawnie: dla każdego wiersza `y` liczona jest `lineLength[y]` = indeks ostatniego niezerowego piksela + 1; profil `ground(x)` = pierwszy `y`, dla którego `lineLength[y] > x`. Próg `KeulaX` = ostatnie `x`, gdzie `ground(x) − ground(x−1) > 3`, minus 1. Poza zakresem `[1, 1299]` `ground = 0` (błąd Q8), a dla `x ≥ 1024` profil jest przedłużony płasko.

**EN** — Geometry is implicit in pixels: `ground(x)` is the first row whose rightmost non-empty pixel lies beyond `x`. The take-off edge `KeulaX` is the last column where the profile drops by more than 3 px, minus 1.

**Nachylenie / Slope index** (`MakiKulma`):

```
slope(x) = Σ_{i=6..9} ground(x+i) − Σ_{i=2..5} ground(x−i)        // ≈ 44·tan(θ)
slope(x) = 0   for  KeulaX−14 ≤ x ≤ KeulaX
```
(≈25 ↔ 30°, ≈20 ↔ 24°, ≈15 ↔ 19°)

**Odległość / Distance** (dm, krok 5 = 0,5 m):

```
distanceDm = round( sqrt(distX² + (posY − ground(KeulaX))²) · pk · 0.5 ) · 5
```
**Skala i prędkość (K4):** 1 px siatki = `pk/4` m (stąd wzór wyżej: `round(px·pk·0,5)·5` dm). Prędkość do wyświetlania: `km/h = speedX · pk · 0,63` (Kuopio belka 15 → 83, Planica 113); wzory fizyki bez zmian. Skocznie żyją jako dane w metrach (`HillDefinition`, docs/02 §4), a `profileFromMeters` odtwarza z nich ten sam `groundY`.

**Profil dłuższy niż oryginalny (K5):** tablica `groundY` ma długość z danych skoczni (`HillDefinition.columns`, min. 1301), a `ground(x)` zwraca 0 dla `x ≤ 0` i `x ≥ groundY.length − 1` — dla oryginałów (1301 kolumn) to dokładnie dotychczasowe `1..1299` (Q8 bez zmian). Szerokość grywalna (`mapWidth`, domyślnie 1024) kończy zjazd 30 kolumn przed końcem; `takeoffEdgeX` wynika z położenia progu, więc rozbieg może zaczynać się daleko od kolumny 0 (wolny margines po lewej). Wzory fizyki bez zmian.

Strefa lądowania na grafice: od `2/3·K` do `1.2·K` (kolor 238 przed K, 239 za K).

---

## 2. Belka i start / Start bar

**PL** — W konkursie zawodnik siedzi na belce maks. **700 ticków (10 s)**: dyskwalifikacja następuje na ticku 701 (`laskuri > 700`). Po 350 tickach światło miga. Brak startu = dyskwalifikacja (`lstr(79)`). **W treningu limitu nie ma** — licznik belki rośnie tylko `if not treeni` (`SJ3.PAS:1534`), więc ani DSQ, ani miganie światła (`JumpParams.barLimit = false`). Klawisze Up/Left/T na belce odpalają animacje „nudzenia się” (1000/2000/3000; 3000 = plucie — cząstka z balistyką i wiatrem). Start: `Right` lub `Enter` — zawodnik rusza dopiero, gdy trwająca animacja „nudzenia się” wróci do klatki 164 (`until Out and JumperAnim=164`). CPU startuje z p=1/100 na tick lub po 600 tickach.
W treningu belka `gate ∈ [1,30]`, domyślnie 15: `maxSpeed = vxfinal + (gate − 15)`.

**H1 (dane, nie wzór):** kolumna startu skoczka (`createJump`: `distX = −takeoffEdgeX + startColumn`) domyślnie wynosi 10 jak w SJ3; skocznia rysowana z wolnym lewym marginesem podaje własne `startColumn` (= początek narysowanego najazdu + 10), żeby margines nie wydłużał rozbiegu. Oryginały bez zmian.

**EN** — Competition: max 700 ticks on the bar (DSQ on tick 701), otherwise DSQ; training has no limit and no blinking light. A start request waits until the idle animation is back at frame 164. Idle animations on bar keys (one of them is spitting). Start with `Right`/`Enter`. Training gate shifts max inrun speed by `gate − 15`.

## 3. Rozbieg i wybicie / Inrun & take-off (`distX < 0`)

Każdy tick / per tick:

```
distX += speedX · 0.01                     // (wspólne dla wszystkich faz)
if takeoffTicks > 0: takeoffTicks++
if press(TAKEOFF) and distX > −40 and takeoffTicks == 0: takeoffTicks = 1
// gracz: ticki 1–13 speedX = 0, ticki 14–27 speedX = 37 (animacja odepchnięcia; inrunTicks liczony od 1)
posY   = ground(x)
speedX = min(speedX · 1.016, maxSpeed)
if takeoffTicks > 0:
    speedX   += 0.21
    impulse  += 1.21
    bodyAngle += 12
    if takeoffTicks > 16:                  // ZA WCZEŚNIE / TOO EARLY
        if takeoffTicks == 17: fallFactor += 0.023
        fallFactor += 0.013
        impulse    −= 1
        bodyAngle   = 158
```

**PL — interpretacja:** okno wybicia otwiera się 40 px przed progiem. **Idealne wybicie = dokładnie 16 ticków (~0,23 s) przed krawędzią.** Każdy tick wybicia dodaje impuls pionowy (+1,21) i prędkość. Za wcześnie → narastająca kara do `fallFactor` (skok „gaśnie”). Za późno → mniejszy impuls i narty „pływają” końcówkami w górę. Brak wybicia → zero impulsu.

**EN — interpretation:** the take-off window opens 40 px before the edge. **Perfect take-off = exactly 16 ticks before the edge.** Too early stacks a fall-factor penalty; too late gives less impulse and a tips-up ski wobble.

## 4. Lot / Flight (`distX ≥ 0`)

Kolejność operacji w ticku (ważna dla parytetu) / order of operations:

```
1. wind.sample()                                         // §6
2. minBodyAngle = min(minBodyAngle, bodyAngle)           // do Coach Corner
3. input:
     LAND_TELEMARK → landing = 1 ;  LAND_TWOFEET → landing = 2
     LEFT  (rotate back)    : if bodyAngle ≤ 600: bodyAngle += round(bodyAngle/4)
     RIGHT (rotate forward) : if landing == 0 and bodyAngle > 0: bodyAngle −= round(bodyAngle/5)
4. if bodyAngle < 50:                                     // OVER-ROTATION
     fallFactor += 0.0001 − (bodyAngle − 50)/18000
5. lift:  fallFactor −= (1 − bodyAngle/900)/1875
          fallFactor ±= (2·|w|)^(1/4) / 65500             // + gdy w>0, − gdy w<0
6. drag:  speedX −= (bodyAngle/900)/20
          speedX += (nsqrt(4·w + 245) − 16)/400
7. flightTime += 0.01
8. gust?  (§6)
9. fallFactor = max(fallFactor, 0.105)                    // "leijuntaesto" – anti-hover
10. posY += flightTime² · fallFactor − (impulse − 8)/100
11. ski wobble state machine (§5)
12. if landing > 0 and bodyAngle < 600:
       bodyAngle += 9 + (landing − 1)·5                   // telemark 9, two-footed 14
       if fallFactor < 1: fallFactor += 0.003
13. first flight tick only: bodyAngle = 158;
       wobble = takeoffTicks<16 ? TIPS_UP : takeoffTicks>16 ? TIPS_DOWN : NONE (0 → NONE)
14. height = max(0, ground(x) − round(posY));  if height == 0 → TOUCHDOWN
```

**PL — model w skrócie:**
- `bodyAngle` to „opór powietrza”: mniejszy = bardziej pochylony = mniej hamowania i **więcej nośności każdego ticku**. Prawa strzałka zmniejsza go o 20% (mnożnikowo), lewa zwiększa o 25%.
- **Strefa optymalna to 50–61** (`Coach Corner`: <50 przerotowanie, >61 zbyt wyprostowany). Poniżej 50 nośność gwałtownie spada (dodatnia kara do `fallFactor`) — gracz balansuje na krawędzi.
- Ruch pionowy nie jest klasyczną całką: co tick dodawane jest `t²·pl`, więc opadanie przyspiesza ~kwadratowo w czasie, a `pl` maleje w miarę „szybowania” — to daje charakterystyczną, długą parabolę SJ3.
- Impuls wybicia działa jak stały wznos `(impulse−8)/100` px/tick przez cały lot.
- Lądowanie trzeba **zacząć zawczasu**: po wciśnięciu T/R kąt sylwetki rośnie o 9/14 na tick, a jakość lądowania zależy od tego kąta w chwili dotyku (§7).

**EN — summary:** `bodyAngle` is air-resistance: lower = more aerodynamic and more lift per tick. Right arrow ×0.8, left arrow ×1.25. **Sweet spot 50–61**; below 50 lift collapses (over-rotation). Vertical motion adds `t²·pl` each tick (not a textbook integration), while `pl` keeps decreasing as the jumper glides. Landing must be initiated early: the body angle rises 9 (telemark) or 14 (two-footed) per tick and landing quality is evaluated at touchdown.

## 5. Narty — „pływanie” / Ski wobble (`ssuunta`, `kulmas`)

| Tryb / mode | Wyzwalacz / trigger | Zachowanie / behaviour |
|---|---|---|
| 1 TIPS_UP (late) | `takeoffTicks < 16` | 1. tick: `skiPitch = max(−105, −51 − (16−takeoffTicks)·6)`, dalej −4/tick aż `< (takeoffTicks−16)·14` → tryb 2 |
| 2 return-down | | `+2/tick` do 0 |
| 4 TIPS_DOWN (early) | `takeoffTicks > 16` | 1. tick: `skiPitch = min(130, 70 + (takeoffTicks−16)·6)`, dalej +3/tick aż `> (takeoffTicks−16)·14` → tryb 5 |
| 5 return-up | | `−1/tick` do 0 |
| 3 gust hits up | podmuch z `Δangle > 0` | `skiPitch −= rand(50)+30` → 2 |
| 6 gust hits down | podmuch z `Δangle < 0` | `skiPitch += rand(50)+30` → 5 |

PL: obecnie efekt czysto wizualny (dobór klatki nart) + wpływ na noty przez podmuchy. Blisko ziemi (`height < 6`, `distX > 20`) narty układają się do zbocza.
EN: currently visual only (ski sprite selection); near ground skis align to the slope.

**Modern (krok 1 planu release'u):** most Modern → Classic (`sim/modern/classic.ts`) nie liczy pływania (`skiPitch = 0`). Rysuje je warstwa gry (`game/session.ts`, `modernSkiPitch`): tryb wybiera `timingError` Modern (`< 0` → 1 TIPS_UP, `> 0` → 4 TIPS_DOWN, `0` w paśmie idealnym ±1 tick albo brak wybicia → brak pływania), dalej ten sam automat `skiWobble` z `tt = takeoffPush`. Tryby podmuchów 3/6 w Modern nie występują. Fizyka bez zmian. Wybicie ≥ 24 ticki przed progiem pokazuje pozę 112 jeszcze na progu (`PonnAnim` 24..50), także z płynnym torem.
EN (Modern): the bridge leaves skiPitch at 0; the game layer draws the wobble from Modern's timingError with the same state machine. Render only.

## 6. Wiatr / Wind (`TUULI.PAS`)

```
init (per jump/round):
  centre    = rand(180)            // stopnie / degrees
  gustiness = rand(120)            // "windy"
  range     = [centre − gustiness, centre + gustiness]
  angle     = rand(2·gustiness) + range.min
  strength  = rand(50)             // "voim"
  dir       = rand(2)
per tick:
  flip dir at range bounds; 1/50 random flip
  angle += (dir ? +1 : −1) · rand(4)/5         // 0 / 0.2 / 0.4 / 0.6°
  w = round(cos(angle°) · strength)            // −49…+49  → HUD: w/10 m/s
gust (flight only), probability per tick = (gustiness + 10 + strength) / 30000:
  50%: style base −5 (−0.5 pkt)
  Δ = rand(15) − 6                             // −6…+8
  bodyAngle += Δ
  Δ>0: fallFactor −= rand(strength+50)/15000   (pomaga / helps)
  Δ<0: fallFactor += rand(strength+50)/15000   (szkodzi / hurts)
```

**PL (poprawione 2026-11-20):** `w > 0` = **wiatr w plecy (niekorzystny)**. Zwiększa `fallFactor`, czyli zmniejsza nośność (§4.5: dla `w > 0` składnik jest **dodawany** do `pl`), a jednocześnie trochę zwiększa prędkość poziomą (§4.6). Bilans jest ujemny. `w < 0` = **pod narty (korzystny)**: więcej nośności, mniej prędkości. Pomiar (Kuopio, belka 15, skrypt idealny, 30 seedów, bez podmuchów): +4,0 → 124,4 m · +2,0 → 123,5 m · 0 → 128,1 m · −2,0 → 133,9 m · −4,0 → 132,1 m. Fizycznie to spójne (w plecy = większa prędkość względem ziemi, mniejsza nośność). Wcześniejsza wersja tego dokumentu miała znak odwrotnie i HUD gry poszedł za nią. Do poprawienia jest tylko opis i HUD, wzory zostają (W1 w backlogu). Konwencja FIS w HUD: dodatnie = pod narty, czyli HUD pokazuje `−w/10` m/s. Wiatr zmienia się w trakcie skoku. Uwaga dla portu: `cos` nie jest deterministyczny między silnikami JS → tablica LUT / własny wielomian.
**EN (corrected):** `w > 0` = **tailwind, harmful**: it is *added* to the fall factor (less lift) and slightly increases horizontal speed; the net effect is shorter jumps. `w < 0` = headwind, beneficial. The measurements above confirm it. The earlier text had the sign inverted and the HUD followed it; the formulas are unchanged. HUD should use the FIS convention (positive = headwind), i.e. display `−w/10` m/s.

Opady / Precipitation (`LUMI.PAS`, per competition): `L = rand(2)·rand(256)`; `0 < L < 40 → L = 41 + rand(150)`; 25% szans na deszcz ze śniegiem (`L += 1000`, szybsze cząstki, przyciemniony śnieg). Czysto wizualne. / Visual only.

## 7. Lądowanie i upadek / Landing & fall model

Po dotknięciu / at touchdown:

```
slope       = slope(x)
landQuality = round(slope · 1.34 + bodyAngle/10)              // "height" w kodzie
risk        = jumprisk(slope)                                  // ‰, tabela niżej
if distanceDm < (20/3)·K: risk = 1                             // krótkie skoki bezpieczne
if landQuality < 63:     risk = round(risk · (1 + (63 − landQuality)·0.075))
fall = NONE
if landing == 0:              fall = NO_LANDING   (1)
elif landQuality < 56:        fall = BAD_LANDING  (2)
if landing == TELEMARK:       risk *= 3 ;  style −5 if landQ<60 ; another −5 if landQ<64
if rand(1000) < risk:         fall = RISK         (3)          // np. za daleko, na wypłaszczeniu
```

`jumprisk(slope)` (‰): ≥32 → 1 · 31 → 2 · 30 → 3 · 29 → 5 · 28 → 8 · 27 → 13 · 26 → 20 · 25 → 30 · 24 → 42 · 23 → 55 · 22 → 71 · 21 → 91 · 20 → 121 · 19 → 201 · 18 → 301 · 17 → 501 · 16 → 701 · ≤15 → 951.

**PL:** Im dalej (na płaskim odjeździe), tym większe ryzyko — to naturalny „HS”. Telemark daje lepsze noty, ale trzykrotnie zwiększa ryzyko; równonóż jest bezpieczniejszy (−1,5/−2 pkt noty). Upadek → kontuzja z rozkładem: 60% brak, 20% 1 konkurs, 20% 1–4 konkursów.
**EN:** Further = flatter = riskier (natural "HS"). Telemark scores better but triples the risk. A fall may injure: 60% none, 20% one event, 20% 1–4 events.

## 8. Noty i punkty / Judging & points (Classic SJ3)

```
base = 195 (19.5)  − gust penalties
shortCount = round((K + K/20 − distanceDm/10) / 6);  base −= 5 · max(0, shortCount)  // −0.5 za każde 6 m poniżej K+5%
if fall: base −= 100      elif landing == TWO_FEET: base −= 15 + rand(2)·5
judge[1]   = base
judge[2..5]= base − (rand(4) − 1)·5          // +5, 0, −5, −10
clamp 0..200 ; total style = Σ − min − max   (3 noty / 3 judges)
distancePts = round((distanceDm/10 − K·2/3) · (180/K) · 10)   // 60.0 pkt w K, 0 pkt w 2/3 K
// SJW, mamut (K ≥ 165): 120 pkt w K, 1,2 pkt za metr (scoring.ts)
score (×10) = style + distancePts
```

**Wariant „Modern FIS” (do zaprojektowania)** — zakomentowany w oryginale: `(hp − 10K)·lengthpoint(K)/10 + 600`, +60 pkt dla skoczni mamucich, z tabelą `lengthpoint` (4,8…1,2 pkt/m). Dodatkowo do rozważenia: rekompensata za belkę i wiatr.

## 9. Zawodnicy CPU / CPU jumpers

```
r = rand(80) − rand(24·p) − rand(12·p) − rand(10·p)     // p = indeks zawodnika 1..75 (niższy = mocniejszy)
skill  = min(16, 17 − round(nsqrt(63 − r)/4))           // ile ticków przed progiem się wybija (16 = idealnie)
reflex = round((34 + p + rand(10))/5)                   // co ile ticków koryguje sylwetkę
flop   : 1/(300−p) szans → skill = 17 + rand(3 + p div 25)   (za wcześnie)
take-off when distX > −(skill · speedX · 0.01)
flight : co `reflex` ticków: pose>107 → RIGHT, pose<107 → LEFT   (pose = LentoAnim(bodyAngle), 107 ≈ kąt 50–61)
landing: threshold = FindLanding(slope) (15…50 px; ×0.6 gdy zdecydował równonóż);
         gdy opada i height < threshold → losowo telemark / równonóż (P(równonóż) ≈ T·(T div 10)/250)
         „kumpualastulovarmistus”: distX>3 i height<4 → równonóż
```
Gdy CPU nie jest pokazywany, symulacja leci bez renderu (od `distX = −45` z pełną prędkością).

## 10. Formaty rozgrywek / Competition formats

| Tryb | Zasady z kodu |
|---|---|
| Puchar Świata | 20 skoczni w stałej kolejności, 75 zawodników. Od 2. konkursu top-10 PŚ (zdrowi) bez kwalifikacji. Kwalifikacje → 50 w konkursie (remisy na 50. miejscu przechodzą). Seria 1: 50 → seria 2: top 30 (w odwrotnej kolejności). Punkty PŚ 100,80,60,50,45,40,36,32,29,26,24,22,20,18,16,15…1. 0–3 serie treningowe. Kontuzje zmniejszane o 1 co konkurs. |
| Turniej 4 Skoczni | Konkursy 9–12 (Oberstdorf, Garmisch, Innsbruck, Bischofshofen) — w PŚ i osobno. System KO (opcja): 50 z kwalifikacji, pary 1–50, 2–49…; zwycięzcy par + 5 lucky losers → seria 2. Klasyfikacja łączna punktów. |
| Custom Cup | Własny kalendarz `.SJC` (do 40 skoczni), bez kwalifikacji; sortowanie po PŚ lub po punktach. |
| Drużynówka | 15 drużyn × 4, 2 serie po 4 grupy, 6 konkursów, punkty 400…50. |
| King of the Hill | 6 wyzwań (od 20 rywali, bez wiatru, 2 serie → 6 rywali z wiatrem, 1 seria) + własne ustawienia; trzeba pokonać najsłabszego…/wszystkich. |
| Trening | Dowolna skocznia, belka 1–30, F5 reset wiatru, wynik najlepszy. |

## 11. Wymagania parytetu / Parity requirements

1. Fixed step 70 Hz, float32 tam gdzie oryginał (`Math.fround`) — tryb „strict parity” tylko dla testów.
2. Własne `round` (half away from zero) i `nsqrt`.
3. Cos z LUT; jeden seedowany PRNG; kolejność losowań jak w oryginale (dla testów złotych: wiatr i podmuchy wyłączone lub PRNG oryginału — FPC używa MT19937).
4. Testy „golden master”: zinstrumentowany build FPC loguje stan per tick dla skryptowanych wejść; port musi zgadzać się co do `distanceDm` ±0 i trajektorii ±1 px.

## 12. Notatki implementacyjne K2 / K2 implementation notes (`src/sim`)

- `cosDeg`: LUT co 0,1° zbudowana wyłącznie z `+ − × ÷` (szereg Taylora, bez `Math.cos`); kąt wiatru jest zawsze wielokrotnością 0,2°, więc wynik jest dokładny do ~1e-3 (cos 60° = 0,5 dokładnie).
- Wiatr jest próbkowany **co tick we wszystkich fazach** (belka, rozbieg, lot), jak `Tuuli.Hae` na początku pętli; `createJump` próbkuje go raz, żeby HUD miał wartość przed startem.
- `tkulma = rand(2·windy) + traja1` (jak w `TUULI.PAS`; prototyp 5 miał `2·windy+1`). Klawisze lądowania nie są blokowane przez `landing > 0` (ostatni wciśnięty wygrywa, jak w oryginale; prototyp 5 blokował).
- Podmuch losuje w kolejności oryginału: `rand(30000)`, `rand(2)` (−5 do bazy noty), `rand(15)`, `rand(strength+50)`; wahanie nart `rand(50)` dopiero w kroku 11 tego samego ticku.
- `minBodyAngle` startuje od 200 (`kulmalaskuri := 200`). Wartość `jumprisk` bierze indeks nachylenia bez zaokrągleń (MakiKulma jest całkowite).
- Symulacja kończy się w chwili lądowania (`phase = 'finished'`); zjazd po zeskoku (`*** LASKU ***`) jest sprawą renderu/K3. Noty sędziów losowane są w `result()` z **kopii** RNG, więc `result()` jest czyste i powtarzalne.
- Skrypt idealny na Kuopio (wybicie 16 ticków przed progiem, kąt 50–61, lądowanie równonóż przy wysokości ≤ 20 px): 114–137 m, ok. 4% upadków; telemark ≈ 27% upadków (ryzyko ×3) — zgodnie z §7.
- Fix M1 (po review R1): losowanie `rand(1000)` ryzyka jest zawsze wykonywane i nadpisuje wcześniejszy rodzaj upadku (`SJ3.PAS:2178`); stan wahania nart wraca do `NONE` zawsze, gdy `skiPitch = 0` (`SJ3.PAS:1901`), także dla TIPS_UP/TIPS_DOWN; limit belki tylko poza treningiem, `> 700`.

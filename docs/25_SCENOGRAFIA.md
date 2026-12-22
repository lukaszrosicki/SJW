# 25 · Scenografia (`src/vector/scenery/`)
Cały obraz skoczni z jednej funkcji: profil + styl + pora dnia + frekwencja → warstwy kształtów. Bez plików SVG na skocznię.
W zapisie skoczni: `"vector": { "version": 1, "seed": 1110, "scenery": "tatra", "build": { … } }`. Reszta przepisu jest wtedy pomijana.

`build` = jak zbudowana jest skocznia: `inrun` `slope` (najazd na zboczu, Zakopane) · `trestle` (kratownica) · `piers` (filary), `legs` = liczba podpór, `start` `booth` (wieża) · `hut` (chata) · `under` (kabina pod startem, Oslo) · `open` (sama platforma) · `modern` (przeszklona kabina na betonie) · `control` (betonowa wieża z okrągłą kabiną) · `pagoda` (Zaō), `country` = kraj (flagi), `landmark` = inny punkt charakterystyczny niż w stylu (`landmarks.ts`).

**Style** (`styles.ts`, 17, nazwa → skocznie): tatra (Zakopane, Murzasichle, Chochołów) · alpy (Engelberg, Oberstdorf, Garmisch, Bischofshofen, Seefeld, Villach) · tyrol (Innsbruck) · dolina (Planica, bez jeziora) · julijskie (Kranj) · beskidy (Wisła, Szczyrk, Goleszów, Frenštát) · karkonosze (Harrachov) · schwarzwald (Titisee, Willingen, Hinterzarten) · dolomity (Predazzo) · jeziora (Lillehammer, Lahti ×2, Kuopio, Falun) · fiord (Vikersund) · miasto (Oslo) · laponia (Ruka, Rovaniemi) · japonia (Sapporo, Zaō) · skaliste (Whistler) · preria (Calgary) · adirondack (Lake Placid).
Styl to dane: pasma gór (`range` ostre, `fells` kopulaste, `cone` stożek), fałdy doliny, woda z wyspami, miasto (rodzaj domów, punkt charakterystyczny), drzewa liściaste. Ziarno skoczni daje tylko drobne odchylenia (`vary`): odbicie i przesunięcie grani, wysokość do 7%.

| Plik | Co robi |
|---|---|
| `styles.ts` | style: z czego składa się krajobraz |
| `valley.ts` | góry stylu, fałdy doliny, woda, miasteczko |
| `build.ts` | plany od tyłu: niebo, chmury, góry, zalesione wzgórza, miasteczko, świat skoczni (paralaksa 1) |
| `palette.ts` | palety stylów (rampy cień→światło) i niebo każdej pory; jedyne źródło kolorów |
| `tint.ts` | pory dnia z kolorów dziennych; `flood` = w świetle reflektorów, `glow` = świeci własnym kolorem |
| `mountains.ts` | góry: szeroka grań z kilkoma szczytami i płytkimi siodłami, światło/cień dzieli grań, u dołu pas lasu |
| `flora.ts` | gęsty las (`wood`, drzewa zachodzą na siebie), czubki lasu na grzbietach dolin (`treetops`), krzewy, głazy |
| `start.ts` | budynki startu |
| `homes.ts`, `landmarks.ts`, `flags.ts` | domy i kamienice, kościoły, pagoda, wieże, prom; flagi i śnieżynka |
| `hill.ts` | najazd według `build`, próg, gniazdo trenerów, zeskok z liniami |
| `stadium.ts` | trybuny, wieża sędziów, maszty i snopy, telebim, bandy, flagi |
| `fans.ts`, `town.ts` | kibice (SVG w kodzie, animacja jak w `crowd/anim.ts`), domy i kościół |

Zasady:
- **Góry symboliczne, nie realistyczne**: bez szumu, fraktali i drobnych żlebów. Najpierw ładna ilustracja, potem szczegół.
- Wszystko gładkie (smooth). Ewentualny piksel to późniejszy przełącznik przy wypieku.
- Dalekie plany przesuwają się o stałą drogę na całej skoczni i są ustawione pod kadr wybiegu, więc każdy rozmiar skoczni ma tę samą kompozycję.
- **Zeskok i skoczek na pierwszym miejscu**: za najazdem i zeskokiem stoi ciemny las, zeskok jest najjaśniejszy, latem ma biały krawężnik.
- **Bez flagi rosyjskiej** i bez układu poziomych pasów biały-niebieski-czerwony gdziekolwiek.
- Choinki szerokie i proste: 3–4 piętra, światło, cień i czapa śniegu, bez ząbków. Na bandach nazwa i śnieżynki.
- Las tylko gęsty, nigdy pojedyncze trójkąty. Miasteczko: pierwszy rząd zwarty, dalsze domy luźno albo wcale.
- Zimą drzewa liściaste są bez liści, wiśnie kwitną tylko poza zimą.
- Obraz menu (`public/menu/evening.webp`) i miniatury skoczni (`public/menu/hills/`) robi z tej samej scenografii `node tools/menu-art.mjs [--hills]`. Po zmianie wyglądu skoczni uruchom je ponownie.
- Nic z przedniego planu nie zasłania zeskoku (test `scenery.test.ts`).
- Kafel z wieloma kształtami maluje procesor (`bake.ts`, bufor współdzielony), tłum stojący to jeden obraz.

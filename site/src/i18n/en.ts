import type { Section, PageKey } from './index';

export const en = {
  htmlLang: 'en',
  slugs: { about: 'about', tribute: 'tribute-sj3', author: 'author', changelog: 'changelog', addons: 'add-ons', community: 'community', privacy: 'privacy', license: 'license', press: 'press' } as Record<PageKey, string>,
  nav: { about: 'About', tribute: 'SJ3 tribute', changelog: 'Changelog', addons: 'Add-ons', community: 'Community', author: 'Author', play: 'Play' } as Record<string, string>,
  footer: { privacy: 'Privacy', license: 'License', press: 'Press kit', note: 'A fan-made, non-commercial ski jumping game. Open source under GPL-3.0.' },
  titles: { about: 'About the game', tribute: 'A tribute to Ski Jump International 3', author: 'Author', changelog: 'Changelog', addons: 'Add-ons from players', community: 'Community', privacy: 'Privacy policy', license: 'License and source code', press: 'Press kit' } as Record<PageKey, string>,
  playPage: { title: 'Play', full: 'Full screen', keys: 'Enter: start · ↑ or space: take-off · ← →: flight · T: telemark · Esc: pause · F: full screen', description: 'Play Ski Jump World in the browser: nothing to install, no account.' },
  soon: 'coming soon',
  skip: 'Skip to content',
  addons: {
    packsH: 'Jumper packs',
    unofficial: 'unofficial',
    load: 'Load into the game',
    download: 'Download',
    loaded: 'Done. The pack works from the next competition or season. If the game is open in another tab, reload it.',
    failed: 'Loading failed. Download the file and load it in the game.',
    back: 'Load a downloaded file in the game: “Ustawienia → Rywale z pliku…”. The same place brings the fictional names back.',
    items: [{ file: '/dodatki/skoczkowie-2026-27.json', name: 'Jumpers 2026/27', desc: '104 real names: jumpers with World Cup points in 2025/26 and 2026/27 and the top of the Continental Cup. The strongest stay near the top; the lower career leagues keep fictional names. Spelling follows Polish usage.' }],
  },
  home: {
    tagline: 'Classic ski jumping, new look.',
    logoSub: 'ski jumping',
    lead: 'Ski jumping like in Ski Jump International 3, drawn anew. Free, in your browser, no install and no account.',
    play: 'Play now',
    source: 'Source code',
    heroAlt: 'A small ski jump at dusk: a jumper in flight, a lit cottage, a Christmas tree and a snowman',
    jump: {
      h: 'The jump',
      p: [
        'You leave the gate, time the take-off, then look after your skis and the wind. Finish with a telemark or on both feet and wait for the marks.',
        'The flight model comes from SJ3, so a jump feels familiar. The in-run is new and modern. Competitions are held by day, at dusk and at night.',
      ],
    },
    career: {
      h: 'Career',
      beta: 'Career mode is in beta: it still needs testing and balancing.',
      p: [
        'You start as a junior on a small K30 hill. If all goes well, you end up in the World Cup and at the championships.',
        'On the way you buy skis, a suit, a helmet and boots, hire coaches and plan your training. Statistics remember how every season went.',
      ],
    },
    cup: {
      h: 'World Cup and Four Hills',
      p: [
        'A whole season with the Four Hills Tournament and ski flying, the Tournament alone with its KO pairs, or a single competition on the hill you pick.',
        'The tables show the result of every competition, like in Skoki 2002. One to four players can take turns on one computer.',
      ],
    },
    hills: {
      h: '38 hills, 17 sceneries',
      p: ['From a small K30 to the K200 flying hills, from the Tatras to Hokkaido. Scroll and pick where to jump today.'],
      stripLabel: 'A selection of hills, scrolls sideways',
      alt: 'Ski jumping hill in',
      list: [['zakopane', 'Zakopane', 125], ['planica', 'Planica', 200], ['oslo', 'Oslo', 120], ['chocholow', 'Chochołów', 30], ['sapporo', 'Sapporo', 123], ['rovaniemi', 'Rovaniemi', 95], ['innsbruck', 'Innsbruck', 120], ['kuopio', 'Kuopio', 80], ['predazzo', 'Predazzo', 98], ['wisla', 'Wisła', 120], ['vikersund', 'Vikersund', 200], ['calgary', 'Calgary', 89], ['kranj', 'Kranj', 85], ['ruka', 'Ruka', 120], ['lillehammer', 'Lillehammer', 123], ['willingen', 'Willingen', 130]] as [string, string, number][],
    },
    seasons: {
      h: 'Winter and summer',
      p: ['Snow and full stands, and green slopes in summer. The same hill looks different every time of year.'],
    },
    own: {
      h: 'Make it yours',
      p: [
        'Got your own list of athletes? Load it in the menu “Ustawienia → Rywale z pliku…” (the game’s menus are in Polish). Give your own jumpers a name, a country and an outfit.',
        'The hill and scenery editors are in the source code. You can run them from the repository.',
      ],
    },
    alt: {
      lot: 'A jumper in flight over the landing slope',
      zmierzch: 'A hill at dusk under floodlights',
      kariera: 'The career screen in the game',
      sklep: 'The equipment shop of the career mode',
      statystyki: 'Career statistics',
      wyniki: 'A table with the results of the season’s competitions',
      konkurs: 'A competition with the scoreboard of a jump',
      lato: 'A hill in summer',
      menu: 'The main menu of the game',
    },
    controlsH: 'Controls',
    controls: [
      [['Enter'], 'leave the gate, then continue'],
      [['↑', 'Space'], 'take off at the table'],
      [['→'], 'lean forward in flight'],
      [['←'], 'lean back in flight'],
      [['T'], 'telemark landing'],
      [['R'], 'two-footed landing'],
      [['V'], 'replay the jump'],
      [['+', '−'], 'start gate'],
      [['P'], 'pause'],
      [['Esc'], 'abort the jump; at the gate: menu'],
    ] as [string[], string][],
    controlsNote: 'On phones and tablets you play by touch (the mobile version is being tested).',
    homage: 'Ski Jump World is a fan-made, non-commercial homage to Ski Jump International 3 from the 90s.',
    homageLink: 'Read where it comes from.',
  },
  pages: {
    about: [
      { h: 'What is Ski Jump World', p: ['A fan-made ski jumping game for the browser. It is a tribute to Ski Jump International 3 and builds on its ideas: the same flight model, a modern in-run, new graphics and more modes.'] },
      { h: 'Game modes', ul: ['Career (beta, still needs testing and balancing): from a junior on a K30 hill to the World Cup, with a shop, coaches and statistics.', 'Training: jump without pressure and learn the hill.', 'Competition vs CPU: two rounds, style and distance points.', 'Four Hills Tournament.', 'World Cup.', 'Hot-seat: one to four players on one computer.'] },
      { h: 'Release plan', ul: ['1.0: career (beta), championships, World Cup, Four Hills Tournament, competition and training, 38 hills, 17 sceneries.', 'Custom jumper packs: already in the game, with a ready one under “Add-ons”.'] },
      { h: 'Custom jumper packs', p: ['The game itself uses fictional names. An unofficial pack with real ones is on the “Add-ons” page, and your own loads from the menu “Ustawienia → Rywale z pliku…” (a JSON file). You make and share packs at your own responsibility.'] },
      { h: 'FAQ', p: ['**Is it free?** Yes, always, and open source.', '**Do I need an account?** No. Saves are local, in your browser.', '**Where are my saves?** In browser storage (localStorage/IndexedDB). Clearing site data removes them, so save a copy from time to time (Ustawienia → Kopia zapisów…).', '**Is it official?** No, it is a fan-made, non-commercial project, unrelated to any federation or athlete.', '**Will there be a desktop (exe) version?** Possibly later, from the same code.'] },
    ],
    tribute: [
      { h: 'Where it comes from', p: ['Ski Jump International 3 (SJ3) by Ville Könönen is one of those small games that stay with you for years: simple, fast and surprisingly deep. Many people, the author of this site included, spent countless hours with it.', 'Ski Jump World is a tribute to that game. The flight model comes from SJ3, everything else is new: the in-run, graphics, hills, modes and editors.'] },
      { h: 'Credits', p: ['Thank you to Ville Könönen for creating SJ3 and releasing it under GPL-3.0, and to the authors of the SDL2 port that makes the original code readable and learnable.'], ul: ['Original author: Ville Könönen', 'SDL2 port (GPL-3.0): github.com/suomipelit/skijump3-sdl', 'Silkscreen font: OFL license'] },
      { h: 'What is and isn’t reused', p: ['From the original we kept the flight physics model, some names in code and animation sprites (same license). No third-party artwork or trademarks: equipment names are our own.'] },
    ],
    author: [
      { h: 'Hi, I’m Łukasz', p: ['I make this game in my spare time because I always wanted to see SJ3 with modern graphics. AI tools help me build it, while the look and rules of the game are my decisions.', 'Ideas, bugs and feedback are welcome: open an issue in the repository or visit the community.'] },
    ],
    addons: [
      { h: 'What is here', p: ['Files that change the game your way. The game works just as well without them.', '**Add-ons are unofficial.** No athlete, federation or organizer is behind them. A pack is only a list of names and countries from public results: no photos, sponsors or private data.'] },
      { h: 'Add yours', p: ['Made a jumper pack, a hill or a style? Drop the file on Discord and the best ones will appear here. A sample pack can be downloaded in the game: “Ustawienia → Rywale z pliku…”.'] },
    ],
    community: [
      { h: 'Join the conversation', p: ['Questions, ideas and your hills: best kept close at hand, without a custom forum to maintain. So the community lives on Discord.'] },
      { h: 'Reporting bugs', p: ['Describe what happened, in which browser and on which device. A screenshot helps a lot.'] },
    ],
    privacy: [
      { h: 'In short', p: ['The game and this site need no account and collect no personal data. No ads and no tracking cookies.'] },
      { h: 'Game saves', p: ['Progress, settings and results are stored only in your browser (localStorage/IndexedDB). They are never sent to a server. Clear site data to remove them.'] },
      { h: 'Server', p: ['The site is hosted statically. The hosting provider may keep standard logs (IP address, request time). If we add analytics, they will be cookie-free and described here.'] },
      { h: 'External links', p: ['Sites like GitHub and Discord have their own privacy policies.'] },
    ],
    license: [
      { h: 'Code', p: ['The game code is under GNU GPL v3 or later, since it derives from Ski Jump International 3, released under that license. You may use, change and distribute it, provided derivative versions are also open under the GPL.'] },
      { h: 'Graphics and sounds', p: ['Sprites derived from SJ3 are under GPL-3.0. Other graphics and sounds: license to be decided before release (e.g. CC BY 4.0 for new artwork).'] },
      { h: 'Font', p: ['Silkscreen: SIL Open Font License.'] },
      { h: 'Trademarks', p: ['The project is independent and unrelated to any federation, organizer or athlete. Equipment names and jumpers in the game are invented; hills carry the names of their towns.'] },
    ],
    press: [
      { h: 'In short', p: ['**Ski Jump World** is a free, open source browser ski jumping game, a fan remake of Ski Jump International 3 with new SVG graphics drawn from scratch.'] },
      { h: 'Facts', ul: ['Platform: browser (desktop, mobile), no install.', 'Price: free.', 'License: GPL-3.0-or-later.', 'Author: Łukasz.', 'Tech: TypeScript, Vite, SVG graphics.'] },
      { h: 'Materials', p: ['Screenshots are on the home page. Feel free to use them in articles and reviews with attribution.'] },
    ],
  } as Record<PageKey, Section[]>,
  changelog: {
    pending: 'in preparation',
    intro: 'The changelog starts with the first public release.',
    entries: [
      { version: '1.0', items: ['First public release.', 'Career (beta) from a junior on a K30 hill to the World Cup: championships, equipment shop, coaches, statistics.', 'World Cup, Four Hills Tournament, competition, training, hot-seat for 1–4 players.', 'Results of every competition in the season tables.', 'Add-ons from players, starting with an unofficial pack of real names.', 'Challenges: send friends a link and jump in the same conditions.', '38 hills and 17 sceneries; day, dusk and night, winter and summer.', 'Flight model from SJ3, modern in-run. Local saves with file export.'] },
    ],
  },
  links: { repo: 'Repository (GitHub)', discord: 'Discord', issues: 'Report a bug (GitHub)', contact: 'Email contact', open: 'Open' },
  switchTo: 'Polski',
};

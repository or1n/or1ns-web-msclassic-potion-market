# MSClassic Pot Checker

Price checker for MapleStory Classic potions and food. It shows meso cost per HP and per MP, so you can see the cheapest way to recover.

## Run

Requires Node.js 18 or newer.

```bash
npm start
```

or `node server.mjs`, then open http://localhost:8765 and use **Import CSV** with a meso.watch export.

## Features

- **Ranking:** cheapest HP and cheapest MP per meso, from your imported free-market prices.
- **Filters:** min sales, HP and MP amount per pot (min and max), and ratio against the baseline. Each has a slider and a number box.
- **Good deals:** HP at or below 0.5 meso per HP, and MP at or below 1.0 meso per MP. Adjust in `js/model.js` (`GOOD_BELOW`).
- **All items:** every item with NPC shops, events, mob-drop counts, ratios and verification age.
- **Hide / unhide:** hide any item and bring it back from the Hidden tab. Choices are saved to `data/prefs.json`.
- **Price history:** each import is stamped with year, month, day, hour and minute.

## Repository layout

```
pots/
├── index.html          App shell (single page, no build step)
├── server.mjs          Local server: serves the app and saves data/ (no dependencies)
├── package.json        npm scripts: start, test
├── css/
│   └── styles.css      App-only styles (MapleStory colours over the shared tokens, cards, items table, cursors)
├── js/
│   ├── app.js          Wiring: state, events, 60-second refresh (theme, tabs, sliders, tooltips, messages, dialog from shared/js)
│   ├── ui.js           Render functions (tables, cards, ranking, age text)
│   ├── model.js        Joins CSV with reference data; ratios and thresholds
│   ├── calc.js         Pure price maths (meso per point)
│   ├── csv.js          Parser for meso.watch exports
│   ├── prefs.js        Hide and unhide choices
│   ├── history.js      Imported snapshots (server or browser)
│   ├── cursor.js       Animated MapleStory cursor: click, drag, scroll, busy, link and locked states
│   ├── chart.js        Dependency-free SVG price chart
│   └── data.js         Loads data/items.json
├── data/
│   ├── items.json      Reference data: effects, shops, drops, events, last_verified
│   ├── history.json    Your imported snapshots (created by the server)
│   ├── prefs.json      Your hide and unhide choices (created by the server)
│   ├── imports/        Copies of imported CSVs (ignored by git)
│   └── raw/            Scraping intermediates, kept for reference
├── assets/
│   ├── icons/          Item icons (from ms-classic)
│   └── cursor/zaytri/  Cursors by zaytri (credited in CREDITS.md); frames/ holds them as PNG frames
│                       (rebuild with: node scripts/build-cursors.mjs)
├── tests/              Unit tests (npm test)
├── docs/               Roadmap and suggestions
├── LICENSE             Attribution license
├── CREDITS.md          Authors and data sources
└── README.md
```

## Data and verification

Each item in `data/items.json` has a `last_verified` time. The app shows how long ago that was and reloads the file every 60 seconds.

## Licence and credit

Code and original design: Attribution License (see [LICENSE](LICENSE)). Reuse requires credit to each author and contributor listed in [CREDITS.md](CREDITS.md).

Third-party data and images keep their own terms. See [CREDITS.md](CREDITS.md).

MapleStory is a trademark of Nexon Corporation. This project is not affiliated with Nexon.

# MSClassic Potion Market (or1ns-web-msclassic-potion-market)

**Archived: potion prices per HP and MP (discontinued December 2026)**

> **ARCHIVED, DISCONTINUED (December 2026).** This was a small test project I built for my own coding and learning. I no longer use it and it is not developed or
> maintained any more. It is no longer part of the MSClassic suite: the hub does not serve it. The code stays here, read only, as a record of what I tried and learned.

<!-- shared:begin -->
> **How this is made.** I'm a software developer (or1n). I build and learn in the open and use AI coding assistants, mainly Claude (Anthropic), to draft, review and explain code. I design, test and decide every change myself. This is stated openly.
<!-- shared:end -->

<!-- showcase:begin -->

[![Open repo](https://img.shields.io/badge/Open%20repo-or1ns--web--msclassic--potion--market-2ea043?style=for-the-badge&logo=github)](https://github.com/or1n/or1ns-web-msclassic-potion-market)

**MSClassic:** [Hub (Wiki)](https://github.com/or1n/or1ns-web-msclassic-hub) · [Sin Builder](https://github.com/or1n/or1ns-web-msclassic-sin-builder) · [Scroll Lab](https://github.com/or1n/or1ns-web-msclassic-scroll-lab) · [Market](https://github.com/or1n/or1ns-web-msclassic-market) · [NX Portfolio](https://github.com/or1n/or1ns-web-msclassic-nx-portfolio) · [Chrome extension](https://github.com/or1n/or1ns-web-msclassic-market-chromium-extension) · [Tray](https://github.com/or1n/or1ns-web-msclassic-tray)  
**Personal:** [Planner](https://github.com/or1n/or1ns-web-personal-planner) · [Resume Builder](https://github.com/or1n/or1ns-web-personal-resume) · [Invoices](https://github.com/or1n/or1ns-web-personal-invoices) · [Expense Splitter](https://github.com/or1n/or1ns-web-personal-splitter) · [App Inventory](https://github.com/or1n/or1ns-web-personal-app-inventory) · [Tray](https://github.com/or1n/or1ns-web-personal-tray)  
**Monoframe:** [Monoframe site](https://github.com/or1n/or1ns-web-monoframe)  
**Shared base:** [Shared UI/UX library](https://github.com/or1n/or1ns-web-shared)

**Theme.** The pixel-art MapleStory style, used only by the MapleStory Classic web apps, MWatch and the Chrome extension. It shows a round loader with percent and time left.


### Screenshots

This app is archived and no longer served, so it has no current screenshots. Run it locally (see Run) to see it.

<!-- showcase:end -->

<!-- credits:begin -->
## Thanks and credits

MapleStory and all its art, sprites, icons and game data are by Nexon (originally Wizet). The game art and data used here were extracted from the MapleStory Classic client at `C:/Nexon/Library/maplestorycw` (client version 779, extracted 13 Dec 2026), with our own extractor, `msclassic/apps/hub/tools/wz` (a PKG1 `.wz` reader and an encrypted `.ms` pack reader; `ms-file.mjs` is ported from [WzComparerR2](https://github.com/Kagamia/WzComparerR2), MIT), by or1n. Used non-commercially; all rights belong to Nexon.

Open source, and no credit is taken for any dataset. Only what the game client does not hold comes from players' sites, which belong to their makers: prices, price history, sold lists, player-gathered drops and formulas from [cozy.markets](https://cozy.markets/), [meso.watch](https://meso.watch/), [meowdb](https://meowdb.com/msclassic), [ClassicRank](https://classicrank.com/), [g2g.com](https://www.g2g.com/) and [henesys.gg](https://henesys.gg/) (a guide used in the Sin workbook). Thank you.
<!-- credits:end -->

> Price checker for potions and food: meso per HP and per MP, so you can see the cheapest way to recover.

Part of [or1n's web apps](https://github.com/or1n/or1ns-web-apps) · repo `or1ns-web-msclassic-potion-market` · app

## Features

- **Cost per HP and MP.** Imports the market CSV and ranks potions and food by what one point of HP or MP costs.
- **Live prices.** Uses the hub's prices when the hub is running, and the CSV when it is not.
- **Archived.** Kept as a record; the hub no longer serves it.

## What it does

- Imports the market CSV and ranks potions and food by cost per HP and MP.
- Uses the hub's prices when it is running.

## Run

Archived: the hub no longer serves it. To look at it, run `node server.mjs` here or `Start Potion Market.cmd`.

## Built with

Plain Node server (`server.mjs`) and vanilla JavaScript modules (`js/calc.js` holds the cost-per-HP/MP maths, `csv.js` the import, `chart.js` and `trends.js` the history views). Test: `npm test` runs `tests/calc.test.mjs`. Local only, no secrets.

## Related repos

| Repo | Relation |
| --- | --- |
| [or1ns-web-apps](https://github.com/or1n/or1ns-web-apps) | umbrella: links every repo as a submodule |
| [or1ns-web-shared](https://github.com/or1n/or1ns-web-shared) | used by this repo |
| [or1ns-web-msclassic-hub](https://github.com/or1n/or1ns-web-msclassic-hub) | used by this repo |

## Data and privacy

This repo holds methods (code, algorithms, parsers, tests). Personal data (saved profiles, holdings, databases, downloaded copies of other sites) stays on the PC and is never committed.

## Saving changes

From the umbrella repo: `node scripts/sync.mjs "what changed"` checks only the changed files, runs the tests (`npm test`), refuses private-looking files, commits and pushes.

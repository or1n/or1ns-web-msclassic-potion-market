# MSClassic Potion Market (or1ns-web-msclassic-potion-market)

> **ARCHIVED, DISCONTINUED (December 2026).** This was a small test project I built for my own coding and learning. I no longer use it and it is not developed or
> maintained any more. It is no longer part of the MSClassic suite: the hub does not serve it. The code stays here, read only, as a record of what I tried and learned.

<!-- shared:begin -->
> **How this is made.** I'm a software developer (or1n). I build and learn in the open and use AI coding assistants, mainly Claude (Anthropic), to draft, review and explain code. I design, test and decide every change myself. This is stated openly.
<!-- shared:end -->

<!-- credits:begin -->
## Thanks and credits

MapleStory and all its art, sprites, icons and game data are by Nexon (originally Wizet). The game art and data used here were extracted from the MapleStory Classic client at `C:/Nexon/Library/maplestorycw` (client version 779, extracted 13 Dec 2026), with our own extractor, `msclassic/apps/hub/tools/wz` (a PKG1 `.wz` reader and an encrypted `.ms` pack reader; `ms-file.mjs` is ported from [WzComparerR2](https://github.com/Kagamia/WzComparerR2), MIT), by or1n. Used non-commercially; all rights belong to Nexon.

Open source, and no credit is taken for any dataset. Only what the game client does not hold comes from players' sites, which belong to their makers: prices, price history, sold lists, player-gathered drops and formulas from [cozy.markets](https://cozy.markets/), [meso.watch](https://meso.watch/), [meowdb](https://meowdb.com/msclassic), [ClassicRank](https://classicrank.com/), [g2g.com](https://www.g2g.com/) and [henesys.gg](https://henesys.gg/) (a guide used in the Sin workbook). Thank you.
<!-- credits:end -->

> Price checker for potions and food: meso per HP and per MP, so you can see the cheapest way to recover.

Part of [or1n's web apps](https://github.com/or1n/or1ns-web-apps) · repo `or1ns-web-msclassic-potion-market` · app

## What it does

- Imports the market CSV and ranks potions and food by cost per HP and MP.
- Uses the hub's prices when it is running.

## Run

Served by the MSClassic hub: `Start Pot Checker.cmd` (starts the hub), then open http://127.0.0.1:8770/potions/

## Built with

Node.js server, vanilla JavaScript on the shared UI.

## Related repos

| Repo | Relation |
| --- | --- |
| [or1ns-web-apps](https://github.com/or1n/or1ns-web-apps) | umbrella: links every repo as a submodule |
| [or1ns-web-shared](https://github.com/or1n/or1ns-web-shared) | used by this repo |
| [or1ns-web-msclassic-hub](https://github.com/or1n/or1ns-web-msclassic-hub) | used by this repo |

## Data and privacy

This repo holds methods (code, algorithms, parsers, tests). Personal data (saved profiles, holdings, databases, raw captures of other sites) stays on the PC and is never committed.

## Saving changes

From the umbrella repo: `node scripts/sync.mjs "what changed"` checks only the changed files, runs the tests (`npm test`), refuses private-looking files, commits and pushes.

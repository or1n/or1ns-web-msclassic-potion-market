# Credits

MapleStory and all its art, sprites, icons and game data are by Nexon (originally Wizet). Extracted from the MapleStory Classic client at `C:/Nexon/Library/maplestorycw` (client version 779, extracted 13 Dec 2026) with our own extractor `msclassic/apps/hub/tools/wz` (PKG1 `.wz` reader and encrypted `.ms` packs; `ms-file.mjs` ported from WzComparerR2, MIT), by or1n. Used non-commercially; all rights Nexon.

## Authors and contributors
- **or1n** — original author and maintainer. <https://github.com/or1n>

Add yourself here when you contribute: name, link, and what you did.

## Data sources (third parties)
Game art and data (items, stats, requirements, descriptions, icons, sprites, mobs, NPCs, maps, quests, skills) come from the game client, see above. These sites are credited only for prices, price history, sold lists, player-gathered drops and formulas.

| Source | Used for | Terms |
| --- | --- | --- |
| [MesoWatch](https://meso.watch/) | Free-market CSV export (you import it yourself) | Price data may not be copied or crawled; use only your own exports |
| [cozy.markets](https://cozy.markets/) | Free-market CSV export, potions and food (you import it yourself) | Use only your own exports; not crawled by this project |
| [NiaDB / meowdb.com](https://meowdb.com/msclassic) | Valen shop prices and Magic Box chain for Ice Cream Pop and Red Bean Sundae (pasted by the user, community records) | Permission and credit required; not crawled by this project |

## Thief Planner (planner.html)
| Source | Used for | Terms |
| --- | --- | --- |
| User planner brief | Scroll types per slot, 100%/60%/10%/chaos rates, starting items (brown/green china, sauna robe example, claw scroll price 60K from NPC), star-set guess (2000 total, 3×700) | Entered by the user; not verified against the game |
| cozy.markets | Item pages (`/items/<id>`) opened by you; the Chrome extension exports only what you have open | Use only your own exports; no crawling |
| Community damage convention | Old damage builder formula in `js/planner/math.mjs` (superseded) | UNVERIFIED |

## Assassin workbook (workbook.html, data/assassin-workbook.json)
Source: your workbook `Assassin_damage_planner.xlsx` (Downloads, 3 Dec 2026), imported by `scripts/import-xlsx.mjs`. Its own sources, as written in the workbook:
| Source | Used for | Terms |
| --- | --- | --- |
| [meowdb.com](https://meowdb.com/msclassic) | Damage formula constants (Claw Mastery 0.77, star multiplier 2.5, base multipliers 0.8 and 1.0, credit Slash); Claw NPC price 60K (El Moth, Victoria Road) | **Permission and credit required before use. Not fetched by this project; the formula is used under the workbook owner's own copy. Ask meowdb.com.** |
| [meso.watch](https://meso.watch/) | Typical Windia sale prices for scrolls, stars, capes, body, hats (the workbook's Prices tab) | Use only your own exports; no crawling |
| [cozy.markets](https://cozy.markets/) | Claw asks and pre-scrolled listings (the workbook's Prices tab, 26 Nov 2026) | Use only your own exports; no crawling |
| [henesys.gg](https://henesys.gg/) | Low-DEX sin guide: a scrolled Steel Avarice resells for about 450K (basis of the 80% resale haircut) | Cited by the workbook; not re-checked |
Assumptions the workbook states and this project keeps: resale of failed items 80% (Inputs and Self vs buy); Sauna Robe and Moon sets excluded; accuracy and monster defence not modelled.

**Not verified:** Green Sonata (DEX 5), Green China and Brown China pants stat types (inferred from colour, per the workbook's Notes).

Not yet sourced (no records invented): equip database for levels 0–60, all claws, all stars, buffs, monster defence and potion data. Add them to `data/planner-data.json` with a citation.

## Cursors
- **MapleStory game cursor** (Nexon, originally Wizet; UI/Basic.img/Cursor and the gold meso coin Item/Special/0900.img/09000001, GMS v270): the pointer, clickable, pressed, pick-up and hold hands, scroll arrows, house and the spinning meso coin, with the game's own frame origins and delays. Kept in the shared UI under `shared/design/cursors/maplestory/game/`. MapleStory artwork belongs to Nexon; used here non-commercially in a fan tool.

## Not used
- Bubblez "Original MapleStory White" set: its public-domain claim does not cover the MapleStory artwork, so it is not bundled.

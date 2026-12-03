# Credits

## Authors and contributors
- **or1n** — original author and maintainer. <https://github.com/or1n>

Add yourself here when you contribute: name, link, and what you did.

## Data sources
| Source | Used for | Terms |
| --- | --- | --- |
| [MS-Classic](https://ms-classic.com/) | Item stats, descriptions, icons, NPC shops and prices, drop tables, events | Check the site's terms before reuse |
| [MesoWatch](https://meso.watch/) | Free-market CSV export (you import it yourself) | Price data may not be copied or crawled; use only your own exports |
| [cozy.markets](https://cozy.markets/) | Free-market CSV export, potions and food (you import it yourself) | Use only your own exports; not crawled by this project |
| [NiaDB / meowdb.com](https://meowdb.com/msclassic) | Item IDs and reference; Valen shop prices and Magic Box chain for Ice Cream Pop and Red Bean Sundae (pasted by the user, community records) | Permission and credit required; not crawled by this project |
| [MapleClassic Wiki](https://msclassic.wiki/) | Shop records | CC BY-NC-SA (non-commercial, share alike) |

## Thief Planner (planner.html)
| Source | Used for | Terms |
| --- | --- | --- |
| User planner brief | Scroll types per slot, 100%/60%/10%/chaos rates, starting items (brown/green china, sauna robe example, claw scroll price 60K from NPC), star-set guess (2000 total, 3×700) | Entered by the user; not verified against the game |
| cozy.markets | Item pages (`/items/<id>`) opened by you; the Chrome extension exports only what you have open | Use only your own exports; no crawling |
| Community damage convention | Damage builder formula in `js/planner/math.mjs` | UNVERIFIED; check on a wiki before use |

Not yet sourced (no records invented): equip database for levels 0–60, all claws, all stars, buffs, monster defence and potion data. Add them to `data/planner-data.json` with a citation.

## Cursors
- **MapleStory game cursor** (Nexon; UI/Basic.img/Cursor and the gold meso coin Item/Special/0900.img/09000001, GMS v270, served as game data by [maplestory.io](https://maplestory.io/)): the pointer, clickable, pressed, pick-up and hold hands, scroll arrows, house and the spinning meso coin, with the game's own frame origins and delays. Kept in the shared UI: downloaded by `shared/scripts/cursors/fetch-game-cursors.mjs` into `shared/design/cursors/maplestory/game/`. MapleStory artwork belongs to Nexon; used here non-commercially in a fan tool.

## Not used
- Bubblez "Original MapleStory White" set: its public-domain claim does not cover the MapleStory artwork, so it is not bundled.

import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { costPerPoint, rankRows, cheapestByType } from "../js/calc.js";
import { parseNumber, parseCsv, splitCsvLine } from "../js/csv.js";
import { matchReferenceName, buildSnapshot, mergeForRanking, mergeAll, enrich, suspectReason } from "../js/model.js";
import { moments, itemTrend, groupTrend } from "../js/trends.js";

// The item list is game data: it lives in the shared data repo (msclassic/data), next to the apps.
const ref = await readFile(new URL("../../hub/data/potion-market/items.json", import.meta.url), "utf8").then((t) => JSON.parse(t).items).catch(() => { console.log("skipped: the wiki repo (apps/hub) is not checked out (git clone --recurse-submodules)"); process.exit(0); });
const csv = await readFile(new URL("./fixture.csv", import.meta.url), "utf8");

// CSV number parsing
assert.equal(parseNumber("1,745"), 1745);
assert.equal(parseNumber("12.2K"), 12200);
assert.equal(parseNumber("2.36M6,063 sales"), 2360000);
assert.equal(parseNumber("−7%"), -7);
assert.equal(parseNumber("–"), null);
assert.equal(parseNumber("No data"), null);
assert.deepEqual(splitCsvLine('"a,b","c""d",e'), ["a,b", 'c"d', "e"]);
assert.equal(parseCsv(csv).rows.length, 12);

// Name matching: category suffix only, and "Orange" must not match "Orange Potion"
const names = ref.map((i) => i.name);
assert.equal(matchReferenceName("OrangeUse", names), "Orange");
assert.equal(matchReferenceName("Orange PotionUse", names), "Orange Potion");
assert.equal(matchReferenceName("Blue Frill BlouseCash Shop", names), null);
assert.equal(matchReferenceName("Red Malady's CandyUse", names), "Red Malady's Candy");

// Snapshot from the sample CSV
const snap = buildSnapshot(csv, ref, new Date(2026, 10, 17, 14, 5));
assert.deepEqual(snap.stamp, { year: 2026, month: 11, day: 17, hour: 14, minute: 5 });
const byName = Object.fromEntries(snap.items.map((i) => [i.name, i]));
assert.equal(byName["Red Potion"].typical, 40);
assert.equal(byName["Orange Potion"].sales, 30544);
assert.equal(byName["Pure Water"].typical, 850);
assert.equal(byName["Red Malady's Candy"].sales, 3568);

// Ranking rules: sales threshold, NPC buy ceiling, HP/MP only
const merged = mergeForRanking(ref, snap, { minSales: 5000 });
const mergedNames = merged.map((m) => m.name).sort();
assert.ok(mergedNames.includes("Red Potion"));
assert.ok(mergedNames.includes("Blue Potion"));
assert.ok(mergedNames.includes("Pure Water"));
assert.ok(!mergedNames.includes("Lemon"), "Lemon has 1,745 sales, below 5,000");
assert.ok(!mergedNames.includes("Orange"), "Orange has 769 sales");
assert.ok(!mergedNames.includes("Red Malady's Candy"), "3,568 sales, below threshold");

// Price above NPC buy is dropped
const above = buildSnapshot('"Item","Typical","Sales"\n"Red PotionUse","60","15,964"', ref);
assert.equal(mergeForRanking(ref, above, { minSales: 5000 }).length, 0);

// Cheapest per point
const ranked = rankRows(merged);
const best = cheapestByType(merged);
assert.equal(best.HP.name, "Red Potion");
assert.equal(best.HP.perPoint, 0.4);
assert.equal(best.MP.name, "Blue Potion");
assert.equal(best.MP.perPoint, costPerPoint(209, 200));
assert.ok(ranked.every((r) => r.perPoint > 0));

// cozy.markets exports (potions and food), with their sort arrows in the titles and "~" prices
assert.equal(parseNumber("~139"), 139);
assert.equal(parseNumber("~57.5k"), 57500);
assert.equal(parseNumber("—"), null);
const cozyPots = await readFile(new URL("./fixture-cozy-pots.csv", import.meta.url), "utf8");
const cozyFood = await readFile(new URL("./fixture-cozy-food.csv", import.meta.url), "utf8");
const cp = buildSnapshot(cozyPots, ref);
assert.equal(cp.source, "cozy.markets");
const cpBy = Object.fromEntries(cp.items.map((i) => [i.name, i]));
assert.equal(cpBy["Orange Potion"].typical, 139);
assert.equal(cpBy["Orange Potion"].sales, 26537);
assert.equal(cpBy["Orange Potion"].listed, 32185);
assert.equal(cpBy["Red Potion"].trend_7d, "▼ 2.5%");
const cf = buildSnapshot(cozyFood, ref);
const cfBy = Object.fromEntries(cf.items.map((i) => [i.name, i]));
assert.equal(cfBy["Green Apple"].typical, 57500);
assert.equal(cfBy["Grape Juice"].typical, null, "a — price stays empty");
assert.equal(cfBy["Pure Water"].sales, 13944);
assert.ok(!("Orange" in cfBy), "cozy.markets' \"OOrange\" is not guessed to be Orange");
assert.equal(snap.source, "meso.watch");
assert.throws(() => buildSnapshot('"Name","Price"\n"Red Potion","40"', ref), /not a meso\.watch or cozy\.markets export/);

// Prices far above an item's worth do not count (Apple "sold" for 50,000 while the NPC sells it for 20)
const apple = ref.find((r) => r.name === "Apple");
const meat = ref.find((r) => r.name === "Meat");
assert.match(suspectReason(apple, 50000), /NPC price/);
assert.equal(suspectReason(apple, 10), null);
assert.equal(suspectReason(meat, 71), null);
assert.match(suspectReason(ref.find((r) => r.name === "Green Apple"), 57500), /baseline/);
const appleRow = enrich(mergeAll(ref, cf).find((r) => r.name === "Apple"));
assert.ok(appleRow.market.suspect, "Apple at 50,000 is marked");
assert.equal(appleRow.mktPerPt, null, "and left out of meso per point");

// History: imports minutes apart are one moment; groups compare meso per point; suspect prices never count
const t = (iso, src, items) => ({ taken_at: iso, source: src, items });
const hist = [
  t("2026-11-17T20:54:47.955Z", "meso.watch", [{ name: "Apple", typical: 10, sales: 8 }, { name: "Meat", typical: 75, sales: 904 }, { name: "Red Potion", typical: 40, sales: 15964 }]),
  t("2026-11-20T23:38:52.278Z", "cozy.markets", [{ name: "Red Potion", typical: 39, sales: 11844 }]),
  t("2026-11-20T23:38:52.279Z", "cozy.markets", [{ name: "Apple", typical: 50000, sales: 13 }, { name: "Meat", typical: 71, sales: 511 }]),
];
assert.equal(moments(hist).length, 2);
const appleTrend = itemTrend(apple, hist);
assert.equal(appleTrend.length, 2);
assert.ok(appleTrend[1].suspect && appleTrend[1].perPt == null);
const hpTrend = groupTrend(ref, hist, "HP");
const bestHp = hpTrend.series.find((s) => s.key === "best-HP");
assert.equal(bestHp.points.length, 2);
assert.ok(hpTrend.series.every((s) => s.points.every((p) => p.y < 1)), "the 50,000 Apple never becomes the cheapest or the median");
assert.equal(hpTrend.rows.find((r) => r.ref.name === "Apple").points.length, 1, "only the counted Apple price");
const meatRow = hpTrend.rows.find((r) => r.ref.name === "Meat");
assert.ok(Math.abs(meatRow.last - 71 / 160) < 1e-9);

console.log("tests passed");

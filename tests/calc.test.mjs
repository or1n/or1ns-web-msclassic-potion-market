import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { costPerPoint, rankRows, cheapestByType } from "../js/calc.js";
import { parseNumber, parseCsv, splitCsvLine } from "../js/csv.js";
import { matchReferenceName, buildSnapshot, mergeForRanking } from "../js/model.js";

const ref = JSON.parse(await readFile(new URL("../data/items.json", import.meta.url), "utf8")).items;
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

console.log("tests passed");

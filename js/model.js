// Joins imported meso.watch rows with reference data, applies the NPC and sales rules.
import { readMarketCsv } from "./csv.js";

// The CSV's Item cell is the name glued to its category, e.g. "Red PotionUse" or "Blue Frill BlouseCash Shop".
// Match a reference name only when the remainder is empty or a known category.
const CATEGORY_SUFFIX = /^(Use|Cash Shop|Use Craftable|Craftable|Use Quest Reward)?$/;

export function matchReferenceName(rawItem, referenceNames) {
  let best = null;
  for (const name of referenceNames) {
    if (rawItem.startsWith(name)) {
      const rest = rawItem.slice(name.length).trim();
      if (CATEGORY_SUFFIX.test(rest) && (!best || name.length > best.length)) best = name;
    }
  }
  return best;
}

/** Turn the CSV text into a snapshot: one entry per matched reference item. */
export function buildSnapshot(csvText, referenceItems, now = new Date()) {
  const { source, rows } = readMarketCsv(csvText);
  const names = referenceItems.map((i) => i.name);
  const found = new Map();
  for (const row of rows) {
    const name = matchReferenceName(row.item, names);
    if (!name) continue;
    found.set(name, {
      name,
      source,
      typical: row.typical,
      trend_24h: source === "meso.watch" ? row.trend : null,
      trend_7d: source === "cozy.markets" ? row.trend : null,
      sales: row.sales,
      listed: row.listed,
      last_seen: row.last_seen,
      source_url: row.source_url,
      icon_url: row.icon_url,
    });
  }
  return {
    taken_at: now.toISOString(),
    source,
    stamp: {
      year: now.getFullYear(),
      month: now.getMonth() + 1,
      day: now.getDate(),
      hour: now.getHours(),
      minute: now.getMinutes(),
    },
    items: [...found.values()],
  };
}

/**
 * Build the list ranked by calc.rankRows. Items with no effect, no price,
 * sales below minSales, or a price above the NPC buy price are dropped.
 */
export function mergeForRanking(referenceItems, snapshot, { minSales = 5000 } = {}) {
  const bySnap = new Map((snapshot?.items ?? []).map((i) => [i.name, i]));
  const out = [];
  for (const ref of referenceItems) {
    const snap = bySnap.get(ref.name);
    if (!snap || snap.typical == null) continue;
    if (snap.sales == null || snap.sales < minSales) continue;
    if (ref.npc_buy != null && snap.typical > ref.npc_buy) continue;
    if (suspectReason(ref, snap.typical)) continue;
    out.push({
      ...ref,
      id: ref.name.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
      market: {
        lowest_ask: snap.typical,
        sales: snap.sales,
        trend_24h: snap.trend_24h,
        snapshot: snapshot.taken_at,
      },
      sold_by: ref.sold_by ?? null,
    });
  }
  return out;
}

/**
 * Every reference item, joined with the latest CSV snapshot.
 * Items with no CSV row keep market = null and csv = "missing".
 */
export function mergeAll(referenceItems, snapshot) {
  const bySnap = new Map((snapshot?.items ?? []).map((i) => [i.name, i]));
  return referenceItems.map((ref) => {
    const snap = bySnap.get(ref.name);
    const id = ref.name.toLowerCase().replace(/[^a-z0-9]+/g, "-");
    return {
      ...ref,
      id,
      csv: snap ? "matched" : "missing",
      market: snap
        ? { lowest_ask: snap.typical, sales: snap.sales, trend_24h: snap.trend_24h, snapshot: snap.taken_at ?? snapshot.taken_at, source: snap.source ?? null, suspect: suspectReason(ref, snap.typical) }
        : null,
      sold_by: ref.sold_by ?? null,
    };
  });
}

// ---- implausible market prices ------------------------------------------------
// A market price far above what an item is worth is not a price but someone moving mesos (an Apple "sold" for
// 50,000 while the NPC sells it for 20). Such prices are shown, marked "Not counted", and left out of the ranking,
// the ratios and the price history.
export const SUSPECT = { npcTimes: 10, baselineTimes: 20 };

/** Why a market price does not count, or null when it is plausible. */
export function suspectReason(ref, typical) {
  if (typical == null) return null;
  const value = ref.effect?.value;
  const type = ref.effect?.type;
  if (ref.npc_buy != null && typical > ref.npc_buy * SUSPECT.npcTimes) {
    return `${Math.round(typical / ref.npc_buy).toLocaleString("en-US")}× the NPC price (${ref.npc_buy} meso): not a real price, likely mesos being traded`;
  }
  const base = BASELINE[type];
  if (value && base && typical / value > base * SUSPECT.baselineTimes) {
    return `${(typical / value).toFixed(1)} meso per ${type}, over ${SUSPECT.baselineTimes}× the ${base} baseline: not a real price, likely mesos being traded`;
  }
  return null;
}

// ---- ratios -------------------------------------------------------------
// Baseline = the reference price you compare against: Meat from NPC is 0.5 meso per HP; 1 meso per MP.
export const BASELINE = { HP: 0.5, MP: 1 };
// Highlight threshold: cheaper than this meso-per-point counts as a good deal.
export const GOOD_BELOW = { HP: 0.5, MP: 1.0 };

/** Adds meso-per-point for NPC and market, ratios to baseline, and NPC/market price ratio. */
export function enrich(row) {
  const type = row.effect?.type;
  const value = row.effect?.value;
  const npcPerPt = row.npc_buy != null && value ? row.npc_buy / value : null;
  const mktPerPt = row.market?.lowest_ask != null && !row.market.suspect && value ? row.market.lowest_ask / value : null;
  const base = BASELINE[type] ?? null;
  const good = GOOD_BELOW[type];
  return {
    ...row,
    type,
    value,
    npcPerPt,
    mktPerPt,
    npcRatio: npcPerPt != null && base ? npcPerPt / base : null,
    mktRatio: mktPerPt != null && base ? mktPerPt / base : null,
    npcVsMarket: row.npc_buy != null && row.market?.lowest_ask && !row.market.suspect ? row.npc_buy / row.market.lowest_ask : null,
    npcGood: npcPerPt != null && npcPerPt <= good,
    mktGood: mktPerPt != null && mktPerPt <= good,
  };
}

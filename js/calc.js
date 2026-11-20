// Pure pricing math. No DOM, so it is easy to test.

/** Meso cost per point of recovery. Lower is better. Returns null if not computable. */
export function costPerPoint(price, value) {
  if (!Number.isFinite(price) || !Number.isFinite(value) || price <= 0 || value <= 0) return null;
  return price / value;
}

/** Best (lowest) ask for an item, from its market block. */
export function bestPrice(item) {
  const ask = item?.market?.lowest_ask;
  return Number.isFinite(ask) ? ask : null;
}

/** Build a flat row for display. Items that recover both HP and MP are excluded by design. */
export function toRow(item) {
  const effect = item.effect || {};
  const price = bestPrice(item);
  return {
    ...item,
    id: item.id,
    name: item.name,
    subtype: item.subtype,
    type: effect.type,
    value: effect.value,
    price,
    perPoint: costPerPoint(price, effect.value),
    npcSellBack: item.npc_sell_back ?? null,
    npcBuy: item.npc_buy ?? null,
    description: item.description ?? null,
    icon: item.icon ?? null,
    sold_by: item.sold_by ?? [],
    event: item.event ?? null,
    how_to_get: item.how_to_get ?? null,
    npc_buy: item.npc_buy ?? null,
    soldBy: item.sold_by ?? null,
    sales: item.market?.sales ?? null,
    snapshot: item.market?.snapshot ?? null,
    source: item.source_url,
    market: item.market,
  };
}

/** Rows that have a usable HP or MP effect and a price, sorted cheapest per point first. */
export function rankRows(items, filter = "all") {
  return items
    .map(toRow)
    .filter((r) => (r.type === "HP" || r.type === "MP"))
    .filter((r) => filter === "all" || r.type === filter)
    .sort((a, b) => {
      const pa = a.perPoint ?? Infinity;
      const pb = b.perPoint ?? Infinity;
      return pa - pb || a.name.localeCompare(b.name);
    });
}

/** Cheapest row for each type, used by the summary tile. */
export function cheapestByType(items) {
  const out = { HP: null, MP: null };
  for (const row of rankRows(items)) {
    if (row.perPoint === null) continue;
    if (!out[row.type]) out[row.type] = row;
  }
  return out;
}

// Reads the market CSV exports this app understands:
// - meso.watch:   "Item","Typical","24h","Source","Source url","Trend (7d)","Sales","Volume"
// - cozy.markets: "Item◆","Item◆ image url","Trend (7d)◆","Usual price◆","Listed◆","Sold◆","Last seen▼"
//   (the ◆ ▲ ▼ marks are its sort arrows; prices look like "~139", "~57.5k" or "—"). Export food and potions
//   separately there; import both files at once or one after the other.

import { splitCsvLine, parseNumber, parseCsv } from "../../../../shared/js/csv.mjs";
export { splitCsvLine, parseNumber, parseCsv };

/** Which site exported this CSV: "cozy.markets", "meso.watch" or null when neither. */
export function detectSource(headers) {
  const h = new Set(headers);
  if (h.has("Usual price") && h.has("Sold")) return "cozy.markets";
  if (h.has("Typical")) return "meso.watch";
  return null;
}

/**
 * One list of market rows from either export:
 * { source, rows: [{ item, typical, sales, listed, trend, source_url, icon_url, last_seen }] }.
 * "sales" is meso.watch's Sales or cozy.markets' Sold.
 */
export function readMarketCsv(text) {
  const { headers, rows } = parseCsv(text);
  const source = detectSource(headers);
  if (!source) throw new Error("This CSV is not a meso.watch or cozy.markets export (no Typical or Usual price column).");
  const out = rows.map((r) => source === "cozy.markets"
    ? {
        item: r.Item ?? "", typical: parseNumber(r["Usual price"]), sales: parseNumber(r.Sold), listed: parseNumber(r.Listed),
        trend: r["Trend (7d)"] || null, source_url: null, icon_url: r["Item image url"] || null, last_seen: r["Last seen"] || null,
      }
    : {
        item: r.Item ?? "", typical: parseNumber(r.Typical), sales: parseNumber(r.Sales), listed: null,
        trend: r["24h"] || null, source_url: r["Source url"] || null, icon_url: null, last_seen: null,
      });
  return { source, rows: out };
}

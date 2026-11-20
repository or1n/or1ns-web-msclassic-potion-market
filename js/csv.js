// Reads the market CSV exports this app understands:
// - meso.watch:   "Item","Typical","24h","Source","Source url","Trend (7d)","Sales","Volume"
// - cozy.markets: "Item◆","Item◆ image url","Trend (7d)◆","Usual price◆","Listed◆","Sold◆","Last seen▼"
//   (the ◆ ▲ ▼ marks are its sort arrows; prices look like "~139", "~57.5k" or "—"). Export food and potions
//   separately there; import both files at once or one after the other.

/** Split one CSV record into fields, honouring double quotes. */
export function splitCsvLine(line) {
  const out = [];
  let cur = "";
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (quoted) {
      if (ch === '"' && line[i + 1] === '"') { cur += '"'; i++; }
      else if (ch === '"') quoted = false;
      else cur += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ",") { out.push(cur); cur = ""; }
    else cur += ch;
  }
  out.push(cur);
  return out;
}

/**
 * Parse numbers as they appear on meso.watch:
 * "1,745" -> 1745, "12.2K" -> 12200, "2.36M" -> 2360000, "−7%" -> -7, "–" or "" -> null.
 */
export function parseNumber(raw) {
  if (raw == null) return null;
  const s = String(raw).trim().replace(/^[~≈]\s*/, "").replace(/[−–]/g, "-").replace(/,/g, "");
  if (!s || s === "-" || s === "—" || /^no data$/i.test(s)) return null;
  const m = s.match(/^([+-]?\d+(?:\.\d+)?)\s*([KkMm%]?)/);
  if (!m) return null;
  let n = parseFloat(m[1]);
  if (m[2] === "K" || m[2] === "k") n *= 1e3;
  if (m[2] === "M" || m[2] === "m") n *= 1e6;
  return n;
}

/** Parse the whole CSV text into { headers, rows } where rows are objects keyed by header. */
export function parseCsv(text) {
  const lines = String(text).replace(/\r/g, "").split("\n").filter((l) => l.trim() !== "");
  if (lines.length < 2) throw new Error("CSV has no data rows");
  // Sort arrows and markers in titles ("Item◆", "Last seen▼") are dropped.
  const headers = splitCsvLine(lines[0].replace(/^﻿/, "")).map((h) => h.replace(/[◆◇▲▼△▽↑↓]/g, "").trim());
  const rows = lines.slice(1).map((line) => {
    const cells = splitCsvLine(line);
    const obj = {};
    headers.forEach((h, i) => (obj[h] = cells[i] ?? ""));
    return obj;
  });
  return { headers, rows };
}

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

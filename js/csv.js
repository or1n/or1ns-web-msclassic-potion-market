// Parses the meso.watch CSV export (quoted fields, "Item","Typical","24h","Source","Source url","Trend (7d)","Sales","Volume").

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
  const s = String(raw).trim().replace(/[−–]/g, "-").replace(/,/g, "");
  if (!s || s === "-" || /^no data$/i.test(s)) return null;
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
  const headers = splitCsvLine(lines[0]).map((h) => h.trim());
  const rows = lines.slice(1).map((line) => {
    const cells = splitCsvLine(line);
    const obj = {};
    headers.forEach((h, i) => (obj[h] = cells[i] ?? ""));
    return obj;
  });
  return { headers, rows };
}

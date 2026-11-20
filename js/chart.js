// Dependency-free SVG line chart: one or more series over time, with dated ticks, a legend and a tooltip per point.
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const day = (t) => new Date(t).toLocaleDateString(undefined, { day: "numeric", month: "short" });
const when = (t) => new Date(t).toLocaleString(undefined, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

/** Nice round tick values between lo and hi. */
function ticks(lo, hi, n = 4) {
  const span = hi - lo || Math.abs(hi) || 1;
  const raw = span / n;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw) || raw;
  const out = [];
  for (let v = Math.floor(lo / step) * step; v <= hi + step * 0.001; v += step) out.push(+v.toFixed(6));
  return out;
}

/**
 * series: [{ key, name, cls, points: [{ t, y, note }] }]; opts: { unit, digits, empty }
 * Series keep their colour by cls (css/styles.css .chart .s-*).
 */
export function renderSeriesChart(el, series, { unit = "", digits = 2, empty = "No history yet. Import a CSV to start a price history." } = {}) {
  const all = series.flatMap((s) => s.points);
  if (!all.length) { el.innerHTML = `<p class="empty">${esc(empty)}</p>`; return; }
  const W = 1200, H = 300, pad = { t: 14, r: 24, b: 30, l: 60 };
  const ts = all.map((p) => p.t);
  let x0 = Math.min(...ts), x1 = Math.max(...ts);
  if (x0 === x1) { x0 -= 12 * 3600e3; x1 += 12 * 3600e3; }
  const ys = all.map((p) => p.y);
  let lo = Math.min(...ys), hi = Math.max(...ys);
  if (lo === hi) { lo *= 0.9; hi *= 1.1; }
  lo = Math.max(0, lo - (hi - lo) * 0.1);
  hi += (hi - lo) * 0.1;
  const yt = ticks(lo, hi);
  lo = Math.min(lo, yt[0]); hi = Math.max(hi, yt[yt.length - 1]);
  const sx = (t) => pad.l + ((t - x0) / (x1 - x0)) * (W - pad.l - pad.r);
  const sy = (y) => pad.t + (1 - (y - lo) / (hi - lo || 1)) * (H - pad.t - pad.b);
  const fmt = (y) => y.toLocaleString("en-US", { maximumFractionDigits: digits });
  const xTicks = [...new Set(ts)].sort((a, b) => a - b);
  const xShown = xTicks.length <= 6 ? xTicks : xTicks.filter((_, i) => i % Math.ceil(xTicks.length / 6) === 0);

  const grid = yt.map((v) => `<line x1="${pad.l}" x2="${W - pad.r}" y1="${sy(v).toFixed(1)}" y2="${sy(v).toFixed(1)}" class="grid"/>
    <text x="${pad.l - 8}" y="${(sy(v) + 4).toFixed(1)}" class="tick" text-anchor="end">${fmt(v)}</text>`).join("");
  const xs = xShown.map((t) => `<text x="${sx(t).toFixed(1)}" y="${H - 8}" class="tick" text-anchor="middle">${esc(day(t))}</text>`).join("");
  const lines = series.map((s) => {
    const d = s.points.map((p, i) => `${i ? "L" : "M"}${sx(p.t).toFixed(1)},${sy(p.y).toFixed(1)}`).join(" ");
    const dots = s.points.map((p) => `<circle cx="${sx(p.t).toFixed(1)}" cy="${sy(p.y).toFixed(1)}" r="4"><title>${esc(s.name)} · ${esc(when(p.t))}: ${fmt(p.y)} ${esc(unit)}${p.note ? ` (${esc(p.note)})` : ""}</title></circle>`).join("");
    return `<g class="series ${esc(s.cls || "")}"><path d="${d}" class="line"/><g class="dots">${dots}</g></g>`;
  }).join("");
  const legend = series.length > 1
    ? `<ul class="chart-legend">${series.map((s) => `<li class="${esc(s.cls || "")}"><span class="swatch" aria-hidden="true"></span>${esc(s.name)}</li>`).join("")}</ul>`
    : "";
  const note = xTicks.length === 1 ? `<p class="small muted">One import so far. Import again later to see a trend.</p>` : "";
  el.innerHTML = `${legend}
    <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Price history in ${esc(unit)}" class="chart">
      ${grid}<line x1="${pad.l}" x2="${W - pad.r}" y1="${sy(lo).toFixed(1)}" y2="${sy(lo).toFixed(1)}" class="axis"/>${xs}${lines}
    </svg>${note}`;
}

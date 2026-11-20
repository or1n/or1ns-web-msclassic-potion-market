// Dependency-free SVG line chart for price history.
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

export function renderLineChart(el, points, { label = "Meso" } = {}) {
  if (!points.length) {
    el.innerHTML = `<p class="empty">No history yet. Import a CSV to start a price history.</p>`;
    return;
  }
  if (points.length === 1) {
    const p = points[0];
    el.innerHTML = `<p class="empty">One snapshot so far: ${p.typical.toLocaleString("en-US")} ${esc(label)} at ${new Date(p.taken_at).toLocaleString()}. Import again later to see a trend.</p>`;
    return;
  }
  const W = 640, H = 220, pad = { t: 16, r: 16, b: 28, l: 52 };
  const xs = points.map((p) => new Date(p.taken_at).getTime());
  const ys = points.map((p) => p.typical);
  const x0 = Math.min(...xs), x1 = Math.max(...xs) || x0 + 1;
  const yMin = Math.min(...ys), yMax = Math.max(...ys);
  const yLo = yMin === yMax ? yMin * 0.9 : yMin;
  const yHi = yMin === yMax ? yMax * 1.1 : yMax;
  const sx = (x) => pad.l + ((x - x0) / (x1 - x0 || 1)) * (W - pad.l - pad.r);
  const sy = (y) => pad.t + (1 - (y - yLo) / (yHi - yLo || 1)) * (H - pad.t - pad.b);
  const path = points.map((p, i) => `${i ? "L" : "M"}${sx(xs[i]).toFixed(1)},${sy(p.typical).toFixed(1)}`).join(" ");
  const dots = points.map((p, i) => `<circle cx="${sx(xs[i]).toFixed(1)}" cy="${sy(p.typical).toFixed(1)}" r="3.5"><title>${esc(new Date(p.taken_at).toLocaleString())}: ${p.typical.toLocaleString("en-US")}</title></circle>`).join("");
  el.innerHTML = `
    <svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(label)} price history" class="chart">
      <line x1="${pad.l}" x2="${W - pad.r}" y1="${sy(yLo)}" y2="${sy(yLo)}" class="axis"/>
      <text x="${pad.l - 8}" y="${sy(yHi) + 4}" class="tick" text-anchor="end">${Math.round(yHi).toLocaleString("en-US")}</text>
      <text x="${pad.l - 8}" y="${sy(yLo) + 4}" class="tick" text-anchor="end">${Math.round(yLo).toLocaleString("en-US")}</text>
      <path d="${path}" class="line"/>
      <g class="dots">${dots}</g>
    </svg>`;
}

const fmt = (n, d = 2) => (n == null || Number.isNaN(n) ? "—" : n.toLocaleString("en-US", { maximumFractionDigits: d }));
const fmtX = (n) => (n == null ? "—" : `${n.toFixed(2)}×`);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const iconOf = (r) => (r.icon ? `<img src="${esc(r.icon)}" alt="" loading="lazy">` : `<span class="dash">?</span>`);
/** Human age of an ISO timestamp, e.g. "just now", "14 min ago", "3 h ago", "2 d ago". */
export function ageText(iso, now = Date.now()) {
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return "not verified";
  const mins = Math.max(0, Math.round((now - t) / 60000));
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins} min ago`;
  const hrs = Math.round(mins / 60);
  if (hrs < 48) return `${hrs} h ago`;
  return `${Math.round(hrs / 24)} d ago`;
}

const EYE = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5C5.6 5 2 12 2 12s3.6 7 10 7 10-7 10-7-3.6-7-10-7zm0 11a4 4 0 1 1 0-8 4 4 0 0 1 0 8zm0-6a2 2 0 1 0 0 4 2 2 0 0 0 0-4z"/></svg>`;
const EYE_OFF = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2.3 3.7 3.7 2.3l18 18-1.4 1.4-3.3-3.3A10.6 10.6 0 0 1 12 19C5.6 19 2 12 2 12a17.6 17.6 0 0 1 4.2-4.9L2.3 3.7zM12 5c6.4 0 10 7 10 7a17.4 17.4 0 0 1-2.9 3.9L15.9 12.7A4 4 0 0 0 11.3 8.1L8.9 5.6A10.3 10.3 0 0 1 12 5zm-3.8 4.6A4 4 0 0 0 14.4 15.8z"/></svg>`;

const effectTag = (r) => `<span class="tag tag-${(r.type || "").toLowerCase()}">${r.type} +${fmt(r.value, 0)}</span>`;

/** Shops grouped by price: one line per price, towns listed once. */
export function groupShops(soldBy = []) {
  const byPrice = new Map();
  for (const s of soldBy) {
    if (s.price == null) continue;
    if (!byPrice.has(s.price)) byPrice.set(s.price, { price: s.price, towns: new Set(), citizenship: new Set(), npcs: [] });
    const g = byPrice.get(s.price);
    if (s.town) g.towns.add(s.town);
    if (s.citizenship) g.citizenship.add(s.citizenship);
    g.npcs.push(s);
  }
  return [...byPrice.values()].sort((a, b) => a.price - b.price);
}

/** "Where" cell: NPC shops grouped by price, or the event if the item comes from one. */
export function renderWhere(r) {
  if (r.event) {
    const e = r.event;
    return `<div class="where-event">
      <span class="tag tag-event">Event</span>
      <strong>${esc(e.name)}</strong>
      <span class="small">${esc(e.start)} → ${esc(e.end)} (${esc(e.end_time ?? "")})</span>
      <span class="small">${esc(e.where ?? "")}</span>
      ${e.source ? `<a class="small" href="${esc(e.source)}" target="_blank" rel="noopener">Event details</a>` : ""}
    </div>`;
  }
  const groups = groupShops(r.sold_by);
  if (!groups.length) return `<span class="dash">—</span>`;
  return `<ul class="shops">${groups
    .map((g) => {
      const towns = [...g.towns].join(", ");
      const npcLinks = g.npcs.map((n) => `<a href="${esc(n.npc_url)}" target="_blank" rel="noopener">${esc(n.npc)}</a>`).join(", ");
      const cit = [...g.citizenship].map((c) => `<span class="tag tag-cit">${esc(c)}</span>`).join(" ");
      return `<li>
        <span class="shop-price">${fmt(g.price, 0)} meso</span>
        <span class="shop-towns">${esc(towns)}</span>
        ${cit}
        <span class="small shop-npcs">${npcLinks}</span>
      </li>`;
    })
    .join("")}</ul>`;
}

/** Drop cell: number of monsters that drop it (ms-classic "Dropped by" table). */
export function renderDrops(r) {
  const d = r.drops || { count: 0, monsters: [] };
  if (!d.count) return `<span class="tag tag-warn" title="${esc(d.note || "No monster drops listed on ms-classic")}">0 mobs</span>`;
  const names = d.monsters.map((m) => `${m.name}${m.rate ? ` (${m.rate})` : ""}`).join("\n");
  return `<span class="drops-count" title="${esc(names)}">${d.count} mobs</span>`;
}

function ratioCell(value, good) {
  return `<td class="num col-ratio${good ? " is-good" : ""}">${fmtX(value)}</td>`;
}
function ppCell(value, good) {
  return `<td class="num col-price${good ? " is-good" : ""}">${value == null ? `<span class="dash">—</span>` : fmt(value)}</td>`;
}

/**
 * Items table. Each column gets the room its content needs (minimum widths in css/styles.css); the table scrolls
 * sideways inside its frame when the window is narrower than all columns together.
 * opts.action: "hide" (default) or "unhide"
 */
export function renderItemsTable(el, rows, { filter = "all", action = "hide" } = {}) {
  const shown = rows.filter((r) => filter === "all" || r.type === filter);
  const actionHead = action === "unhide" ? "Show" : "Hide";
  const head = `
    <tr>
      <th class="col-icon">Icon</th>
      <th class="col-name">Item</th>
      <th class="col-desc">Description</th>
      <th class="col-effect">Effect</th>
      <th class="col-drops">Mob drops</th>
      <th class="num col-price">NPC meso/pt</th>
      <th class="num col-price">Market meso/pt</th>
      <th class="num col-ratio">NPC vs 0.5 / 1.0</th>
      <th class="num col-ratio">Market vs 0.5 / 1.0</th>
      <th class="num col-ratio">NPC ÷ market</th>
      <th class="num col-money">NPC buy</th>
      <th class="num col-money">Market typical</th>
      <th class="num col-money">Sales</th>
      <th class="col-where">Where (NPC shop or event)</th>
      <th class="col-match">CSV</th>
      <th class="col-action">${actionHead}</th>
    </tr>`;
  const body = shown
    .map((r) => {
      const missing = r.csv === "missing";
      const btn = action === "unhide"
        ? `<button class="icon-btn eye-btn" type="button" data-unhide="${esc(r.id)}" aria-label="Unhide ${esc(r.name)}" title="Hidden. Click to show ${esc(r.name)} again">${EYE_OFF}</button>`
        : `<button class="icon-btn eye-btn" type="button" data-hide="${esc(r.id)}" aria-label="Hide ${esc(r.name)}" title="Shown. Click to hide ${esc(r.name)}">${EYE}</button>`;
      return `
      <tr class="${missing ? "is-missing" : ""}">
        <td class="col-icon">${iconOf(r)}</td>
        <td class="col-name"><strong>${esc(r.name)}</strong><div class="small muted">${esc(r.subtype ?? "")}</div><div class="verified" title="Last checked against ms-classic">Verified ${ageText(r.last_verified)}</div></td>
        <td class="col-desc"><div class="desc">${esc(r.description ?? "")}</div></td>
        <td class="col-effect">${effectTag(r)}</td>
        <td class="col-drops">${renderDrops(r)}</td>
        ${ppCell(r.npcPerPt, r.npcGood)}
        ${ppCell(r.mktPerPt, r.mktGood)}
        ${ratioCell(r.npcRatio, r.npcGood)}
        ${ratioCell(r.mktRatio, r.mktGood)}
        <td class="num col-ratio">${fmtX(r.npcVsMarket)}</td>
        <td class="num col-money">${r.npc_buy == null ? `<span class="dash">—</span>` : fmt(r.npc_buy, 0)}</td>
        <td class="num col-money">${missing ? `<span class="dash">No CSV</span>` : fmt(r.market?.lowest_ask, 0)}</td>
        <td class="num col-money">${missing ? `<span class="dash">—</span>` : fmt(r.market?.sales, 0)}</td>
        <td class="col-where">${renderWhere(r)}</td>
        <td class="col-match">${missing ? `<span class="tag tag-missing">No CSV</span>` : `<span class="tag tag-good">Matched</span>`}</td>
        <td class="col-action">${btn}</td>
      </tr>`;
    })
    .join("");
  el.innerHTML = shown.length
    ? `<table><thead>${head}</thead><tbody>${body}</tbody></table>`
    : `<p class="empty">No items match these filters.</p>`;
}

/** Best-value card for the chosen rank (HP or MP). */
export function renderBest(el, rows, rank) {
  const best = rows.filter((r) => r.type === rank && r.mktPerPt != null).sort((a, b) => a.mktPerPt - b.mktPerPt)[0];
  const type = rank.toLowerCase();
  el.innerHTML = `
    <div class="best is-${type}">
      ${best ? iconOf(best) : ""}
      <div>
        <div class="muted small">Cheapest per ${rank} (free market)</div>
        ${best
          ? `<div class="big">${fmt(best.mktPerPt)} meso / ${rank}</div>
             <div class="small">${esc(best.name)} · ${fmt(best.market?.lowest_ask, 0)} meso typical · ${fmt(best.market?.sales, 0)} sales</div>
             <div class="small muted">${esc(best.description ?? "")}</div>`
          : `<div class="muted">No priced ${rank} items match these filters.</div>`}
      </div>
    </div>`;
}

/** Ranked list for one rank type. */
export function renderRanking(el, rows, rank, selectedId) {
  if (!rows.length) {
    el.innerHTML = `<p class="empty">Nothing matches these filters. Widen the sliders or import a CSV.</p>`;
    return;
  }
  el.innerHTML = rows
    .map((r) => `
      <button class="rank-row${r.id === selectedId ? " is-selected" : ""}${rank === "HP" ? (r.mktGood ? " is-good" : "") : (r.mktGood ? " is-good" : "")}" data-id="${esc(r.id)}" type="button">
        ${iconOf(r)}
        <div class="rank-main">
          <div class="rank-name">${esc(r.name)} ${effectTag(r)}${r.lowVolume ? `<span class="tag tag-warn">low volume</span>` : ""}</div>
          <div class="rank-desc">${esc(r.description ?? "")}</div>
          <div class="rank-meta">${fmt(r.market?.lowest_ask, 0)} meso typical · ${fmt(r.market?.sales, 0)} sales${r.npc_buy != null ? ` · NPC ${fmt(r.npc_buy, 0)} (${fmtX(r.npcRatio)} of baseline)` : ""}</div>
        </div>
        <div class="rank-val"><div class="big">${fmt(r.mktPerPt)}</div><div class="small muted">meso / ${r.type}</div></div>
      </button>`)
    .join("");
}

export function renderHistoryOptions(el, names, selected) {
  el.innerHTML = names.map((n) => `<option value="${esc(n)}"${n === selected ? " selected" : ""}>${esc(n)}</option>`).join("");
}

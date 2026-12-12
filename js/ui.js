import { eyeView } from "../../../../shared/js/bento.mjs";
import { html, fresh } from "../../../../shared/js/view.mjs";
const fmt = (n, d = 2) => (n == null || Number.isNaN(n) ? "—" : n.toLocaleString("en-US", { maximumFractionDigits: d }));
const fmtX = (n) => (n == null ? "—" : `${n.toFixed(2)}×`);
const dash = (t = "—") => html`<span class="dash">${t}</span>`;
const iconOf = (r) => (r.icon ? html`<img class="pixel-icon" src=${r.icon} alt="" loading="lazy">` : dash("?"));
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


const effectTag = (r) => html`<span class=${`badge badge--after badge--${(r.type || "").toLowerCase()}`}>${r.type} +${fmt(r.value, 0)}</span>`;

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
    const md = (d) => (d ? new Date(`${d}T00:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" }) : "");
    const ended = e.end && new Date(`${e.end}T23:59:59Z`) < new Date();
    const full = [e.name, `${e.start} → ${e.end} (${e.end_time ?? ""})`, e.where].filter(Boolean).join(" · ");
    return html`<div class="where-event" title=${full}>
      <span><span class="badge badge--after badge--event">Event</span> <strong>${e.short ?? e.name}</strong></span>
      <span class="small">${md(e.start)} – ${md(e.end)}${ended ? " · ended" : ""}${e.source ? html` · <a href=${e.source} target="_blank" rel="noopener">details</a>` : ""}</span>
    </div>`;
  }
  const groups = groupShops(r.sold_by);
  if (!groups.length) return dash();
  return html`<ul class="shops">${groups.map((g) => html`<li>
        <span class="shop-price">${fmt(g.price, 0)} meso</span>
        <span class="shop-towns">${[...g.towns].join(", ")}</span>
        ${[...g.citizenship].map((c) => html`<span class="badge badge--after badge--ratio">${c}</span> `)}
        <span class="small shop-npcs">${g.npcs.map((n, i) => html`${i ? ", " : ""}<a href=${n.npc_url ?? ""} target="_blank" rel="noopener">${n.npc}</a>`)}</span>
      </li>`)}</ul>`;
}

/** Drop cell: number of monsters that drop it (ms-classic "Dropped by" table). */
export function renderDrops(r) {
  const d = r.drops || { count: 0, monsters: [] };
  if (!d.count) return html`<span class="badge badge--after badge--warn" title=${d.note || "No monster drops listed on ms-classic"}>0 mobs</span>`;
  const names = d.monsters.map((m) => `${m.name}${m.rate ? ` (${m.rate})` : ""}`).join("\n");
  return html`<span class="drops-count" title=${names}>${d.count} mobs</span>`;
}

const ratioCell = (value, good) => html`<td class=${`num col-ratio${good ? " is-good" : ""}`}>${fmtX(value)}</td>`;
const ppCell = (value, good) => html`<td class=${`num col-price${good ? " is-good" : ""}`}>${value == null ? dash() : fmt(value)}</td>`;

/**
 * Items table. Each column gets the room its content needs (minimum widths in css/styles.css); the table scrolls
 * sideways inside its frame when the window is narrower than all columns together.
 * opts.action: "hide" (default) or "unhide"
 */
export function renderItemsTable(el, rows, { filter = "all", action = "hide" } = {}) {
  const shown = rows.filter((r) => filter === "all" || r.type === filter);
  const actionHead = action === "unhide" ? "Show" : "Hide";
  const head = html`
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
  const body = shown.map((r) => {
    const missing = r.csv === "missing";
    const btn = action === "unhide"
      ? eyeView({ hidden: true, label: r.name, data: { unhide: r.id } })
      : eyeView({ hidden: false, label: r.name, data: { hide: r.id } });
    return html`
      <tr class=${missing ? "is-missing" : ""}>
        <td class="col-icon">${iconOf(r)}</td>
        <td class="col-name"><strong>${r.name}</strong><div class="small muted">${r.subtype ?? ""}</div><div class="verified" title="Last checked against ms-classic">Verified ${ageText(r.last_verified)}</div></td>
        <td class="col-desc"><div class="desc clamp-3" title=${r.description ?? ""}>${r.description ?? ""}</div></td>
        <td class="col-effect">${effectTag(r)}</td>
        <td class="col-drops">${renderDrops(r)}</td>
        ${ppCell(r.npcPerPt, r.npcGood)}
        ${ppCell(r.mktPerPt, r.mktGood)}
        ${ratioCell(r.npcRatio, r.npcGood)}
        ${ratioCell(r.mktRatio, r.mktGood)}
        <td class="num col-ratio">${fmtX(r.npcVsMarket)}</td>
        <td class="num col-money">${r.npc_buy == null ? dash() : fmt(r.npc_buy, 0)}</td>
        <td class="num col-money">${missing ? dash("No CSV") : r.market?.suspect
          ? html`<s class="dash">${fmt(r.market.lowest_ask, 0)}</s><br><span class="badge badge--after badge--warn" title=${r.market.suspect}>Not counted</span>`
          : fmt(r.market?.lowest_ask, 0)}</td>
        <td class="num col-money">${missing ? dash() : fmt(r.market?.sales, 0)}</td>
        <td class="col-where">${renderWhere(r)}</td>
        <td class="col-match">${missing ? html`<span class="badge badge--after badge--muted">No CSV</span>` : html`<span class="badge badge--after badge--good">Matched</span>`}</td>
        <td class="col-action">${btn}</td>
      </tr>`;
  });
  fresh(shown.length
    ? html`<table class="sort-table sort-table--sticky"><thead>${head}</thead><tbody>${body}</tbody></table>`
    : html`<p class="empty">No items match these filters.</p>`, el);
}

/** Best-value card for the chosen rank (HP or MP). */
export function renderBest(el, rows, rank) {
  const best = rows.filter((r) => r.type === rank && r.mktPerPt != null).sort((a, b) => a.mktPerPt - b.mktPerPt)[0];
  const type = rank.toLowerCase();
  fresh(html`
    <div class=${`best is-${type}`}>
      ${best ? iconOf(best) : ""}
      <div>
        <div class="muted small">Cheapest per ${rank} (free market)</div>
        ${best
          ? html`<div class="big">${fmt(best.mktPerPt)} meso / ${rank}</div>
             <div class="small">${best.name} · ${fmt(best.market?.lowest_ask, 0)} meso typical · ${fmt(best.market?.sales, 0)} sales</div>
             <div class="small muted">${best.description ?? ""}</div>`
          : html`<div class="muted">No priced ${rank} items match these filters.</div>`}
      </div>
    </div>`, el);
}

/** Ranked list for one rank type. */
export function renderRanking(el, rows, rank, selectedId) {
  if (!rows.length) {
    fresh(html`<p class="empty">Nothing matches these filters. Widen the sliders or import a CSV.</p>`, el);
    return;
  }
  fresh(rows.map((r) => html`
      <button class=${`rank-item${r.id === selectedId ? " is-selected" : ""}${r.mktGood ? " is-good" : ""}`} data-id=${r.id} type="button">
        ${iconOf(r)}
        <div class="rank-main">
          <div class="rank-name">${r.name} ${effectTag(r)}${r.lowVolume ? html`<span class="badge badge--after badge--warn">low volume</span>` : ""}</div>
          <div class="rank-desc">${r.description ?? ""}</div>
          <div class="rank-meta">${fmt(r.market?.lowest_ask, 0)} meso typical · ${fmt(r.market?.sales, 0)} sales${r.npc_buy != null ? ` · NPC ${fmt(r.npc_buy, 0)} (${fmtX(r.npcRatio)} of baseline)` : ""}</div>
        </div>
        <div class="rank-val"><div class="big">${fmt(r.mktPerPt)}</div><div class="small muted">meso / ${r.type}</div></div>
      </button>`), el);
}

/** History picker: the groups first, then every priced item by type. */
export function renderHistoryOptions(el, groups, items, selected) {
  const opt = (v, label) => html`<option value=${v} ?selected=${v === selected}>${label}</option>`;
  const byType = (t) => items.filter((r) => r.effect?.type === t).sort((a, b) => a.name.localeCompare(b.name));
  fresh(html`<optgroup label="Compare">${groups.map(([v, l]) => opt(v, l))}</optgroup>${["HP", "MP"].map((t) => byType(t).length ? html`<optgroup label=${`${t} items`}>${byType(t).map((r) => opt(r.name, r.name))}</optgroup>` : "")}`, el);
}

const pct = (x) => (x == null ? dash() : html`<span class=${x < 0 ? "delta is-good" : x > 0 ? "delta is-bad" : ""}>${x > 0 ? "+" : ""}${(x * 100).toFixed(1)}%</span>`);

/** Group history: every item's meso per point, first and latest import, and the change. Cheapest first. */
export function renderTrendTable(el, rows) {
  if (!rows.length) { fresh("", el); return; }
  fresh(html`<table class="sort-table trend-table"><thead><tr>
      <th>Item</th><th class="num">First</th><th class="num">Latest</th><th class="num">Change</th><th class="num">Vs baseline</th><th class="num">Imports</th>
    </tr></thead><tbody>${rows.map((r) => html`<tr>
      <td><span class=${`badge badge--after badge--${r.ref.effect.type.toLowerCase()}`}>${r.ref.effect.type}</span> ${r.ref.name}</td>
      <td class="num">${fmt(r.first)}</td>
      <td class="num strong">${fmt(r.last)}</td>
      <td class="num" title="Cheaper is green">${pct(r.change)}</td>
      <td class=${`num${r.vsBaseline <= 1 ? " is-good" : ""}`}>${fmtX(r.vsBaseline)}</td>
      <td class="num">${r.points.length}</td>
    </tr>`)}</tbody></table>
    <p class="small muted">Meso per point at each import. Only prices that count: enough sales (the Min. sales filter; event items always) and not far above the item's worth.</p>`, el);
}

/** One item: every import with its price, meso per point, sales and source; prices that do not count are struck out. */
export function renderItemPoints(el, ref, pts) {
  if (!pts.length) { fresh("", el); return; }
  fresh(html`<table class="sort-table trend-table"><thead><tr>
      <th>Import</th><th class="num">Price</th><th class="num">Meso per ${ref.effect.type}</th><th class="num">Sales</th><th>Source</th>
    </tr></thead><tbody>${[...pts].reverse().map((p) => html`<tr>
      <td>${new Date(p.t).toLocaleString()}</td>
      <td class="num">${p.suspect ? html`<s class="dash">${fmt(p.typical, 0)}</s> <span class="badge badge--after badge--warn" title=${p.suspect}>Not counted</span>` : fmt(p.typical, 0)}</td>
      <td class="num">${p.perPt == null ? dash() : fmt(p.perPt)}</td>
      <td class="num">${fmt(p.sales, 0)}</td>
      <td>${p.source}</td>
    </tr>`)}</tbody></table>`, el);
}

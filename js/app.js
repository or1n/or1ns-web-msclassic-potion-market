import { loadItems, withGameEffects } from "./data.js";
import { mergeAll, enrich, buildSnapshot, BASELINE, GOOD_BELOW } from "./model.js";
import { addSnapshot, currentPrices, exportJson, clearHistory, listSnapshots, initHistory, storageMode } from "./history.js";
import { initPrefs, isHidden, hideItem, unhideItem, prefsMode } from "./prefs.js";
import { renderBest, renderRanking, renderItemsTable, renderHistoryOptions, renderTrendTable, renderItemPoints, ageText } from "./ui.js";
import { renderSeriesChart } from "./chart.js";
import { groupTrend, itemTrend } from "./trends.js";
import { initTheme, initTabs, rangeControl, esc } from "/shared/js/ui.mjs";
import { initTooltips } from "/shared/js/tooltip.mjs";
import { initFeedback, toast, withBusy, flash } from "/shared/js/feedback.mjs";
import { ask } from "/shared/js/dialog.mjs";
import { initMapleCursor, bindCursorSize } from "./cursor.js";
import { initShell } from "/shared/js/shell.mjs";
import { addMathPanel } from "/shared/js/math-logic.mjs";
import { mountSourceBar } from "/shared/js/source-bar.mjs";
import { hubPriceList, hubUrl, hubGameItems, GAME_SOURCE } from "/shared/js/hub.mjs";
// HP and MP values from the game client (potions 200xxxx, food and drinks 202xxxx); empty when the hub is off
let GAME = null;
const gameItems = async () => { if (!GAME) { try { GAME = [...(await hubGameItems({ prefix: 200 })), ...(await hubGameItems({ prefix: 202 }))]; } catch { GAME = []; } } return GAME; };

initMapleCursor();
bindCursorSize(document.getElementById("cursor-size"), document.getElementById("cursor-size-out"));

/** @param {string} id @returns {any} */
const $ = (id) => document.getElementById(id);
const state = {
  reference: [],
  rank: "HP",
  view: "ranking",
  tableFilter: "all",
  selectedId: null,
  historyItem: null,
  // Min. sales starts at 500 (the slider's step): enough to skip one-off listings, low enough that real but quieter
  // items (Meat, 511 sold on cozy.markets) still show, marked "low volume" under 5,000.
  filters: { minSales: 500, hpMin: 0, hpMax: 2500, mpMin: 0, mpMax: 2500, ratioMin: 0, ratioMax: 4 },
};
const controls = {};

// ---- shared look: theme, tooltips, messages ------------------------------
initFeedback();
initTooltips();
initTheme({ button: $("theme-btn"), icon: $("theme-icon"), key: "msclassic.theme" });

// ---- views (icon tabs, centred in the frame; arrow keys move between them) ----
function setView(tabView) {
  const [v, rank] = tabView.split("-");
  state.view = v;
  if (rank) state.rank = rank;
  document.querySelectorAll(".view").forEach((el) => el.classList.toggle("is-active", el.id === `view-${v}`));
  refresh();
}
initTabs($("tabs"), (view) => setView(view));

// ---- filters -----------------------------------------------------------
function buildFilters() {
  const f = state.filters;
  const host = $("filters");
  const mk = (key, opts) => rangeControl(host, { ...opts, value: f[key], onChange: (v) => { f[key] = v; refresh(); } });
  controls.sales = mk("minSales", { id: "f-sales", label: "Min. sales", min: 0, max: 20000, step: 500, unit: "sales" });
  controls.hpMin = mk("hpMin", { id: "f-hpmin", label: "HP per pot (min)", min: 0, max: 2500, step: 10, unit: "HP" });
  controls.hpMax = mk("hpMax", { id: "f-hpmax", label: "HP per pot (max)", min: 0, max: 2500, step: 10, unit: "HP" });
  controls.mpMin = mk("mpMin", { id: "f-mpmin", label: "MP per pot (min)", min: 0, max: 2500, step: 10, unit: "MP" });
  controls.mpMax = mk("mpMax", { id: "f-mpmax", label: "MP per pot (max)", min: 0, max: 2500, step: 10, unit: "MP" });
  controls.ratioMin = mk("ratioMin", { id: "f-ratmin", label: "Ratio vs baseline (min)", min: 0, max: 4, step: 0.05, unit: "×" });
  controls.ratioMax = mk("ratioMax", { id: "f-ratmax", label: "Ratio vs baseline (max)", min: 0, max: 4, step: 0.05, unit: "×" });
}

/** Does a row pass the current filters? Rows with no CSV data pass the sales filter. */
function passes(r) {
  const f = state.filters;
  // Event items (Halloween candies) skip the sales floor so they stay visible.
  if (r.market && !r.event && (r.market.sales ?? 0) < f.minSales) return false;
  if (r.type === "HP" && (r.value < f.hpMin || r.value > f.hpMax)) return false;
  if (r.type === "MP" && (r.value < f.mpMin || r.value > f.mpMax)) return false;
  if (r.mktRatio != null && (r.mktRatio < f.ratioMin || r.mktRatio > f.ratioMax)) return false;
  return true;
}

// ---- price history -----------------------------------------------------
// Groups (all HP, all MP, all items) compare meso per point; one item shows its price and meso per point.
// The sales filter applies, like in the ranking, and prices that do not count (mesos being traded) are left out.
const GROUPS = [["group:HP", "All HP items"], ["group:MP", "All MP items"], ["group:all", "All items (HP and MP)"]];
function renderHistory() {
  const snaps = listSnapshots();
  const priced = new Set(snaps.flatMap((s) => s.items.map((i) => i.name)));
  const items = state.reference.filter((r) => priced.has(r.name) && (r.effect?.type === "HP" || r.effect?.type === "MP"));
  const keys = [...GROUPS.map(([k]) => k), ...items.map((r) => r.name)];
  if (!state.historyItem || !keys.includes(state.historyItem)) state.historyItem = "group:HP";
  renderHistoryOptions($("history-item"), GROUPS, items, state.historyItem);
  const counts = (ref, it) => ref.event || (it?.sales ?? 0) >= state.filters.minSales;
  if (state.historyItem.startsWith("group:")) {
    const g = groupTrend(state.reference, snaps, state.historyItem.slice(6), counts);
    g.series.forEach((s) => { s.cls = `s-${s.key.startsWith("best") ? "best" : "median"}-${s.type.toLowerCase()}`; });
    renderSeriesChart($("chart"), g.series, { unit: "meso per point" });
    renderTrendTable($("history-table"), g.rows);
  } else {
    const ref = state.reference.find((r) => r.name === state.historyItem);
    const pts = itemTrend(ref, snaps);
    const ok = pts.filter((p) => !p.suspect);
    renderSeriesChart($("chart"), [{ key: "item", name: `${ref.name}, meso per ${ref.effect.type}`, cls: `s-best-${ref.effect.type.toLowerCase()}`, points: ok.map((p) => ({ t: p.t, y: p.perPt, note: `${p.typical.toLocaleString("en-US")} meso, ${p.source}` })) }], { unit: `meso per ${ref.effect.type}`, empty: "No counted price for this item yet." });
    renderItemPoints($("history-table"), ref, pts);
  }
}

// ---- data --------------------------------------------------------------
function allRows() {
  return mergeAll(state.reference, currentPrices()).map((r) => ({ ...enrich(r), hiddenNow: isHidden(r) }));
}

function refresh() {
  const snap = currentPrices();
  const rows = allRows();
  const visible = rows.filter((r) => !r.hiddenNow);
  const hidden = rows.filter((r) => r.hiddenNow);

  const oldest = state.reference.map((r) => r.last_verified).filter(Boolean).sort()[0];
  $("verified-text").textContent = oldest ? `Reference data verified ${ageText(oldest)} (oldest item)` : "";
  $("lastimport-text").textContent = snap
    ? `Last import ${new Date(snap.taken_at).toLocaleString()} · ${snap.items.length} items priced (${snap.sources.join(" + ")})`
    : "No CSV imported yet. Import a meso.watch or cozy.markets CSV export.";
  $("save-mode").textContent = storageMode() === "server" && prefsMode() === "server"
    ? "Saved to data/ in this project"
    : "Saved in this browser only (run node server.mjs to save to the project)";

  // Ranking
  const ranked = visible
    .filter((r) => r.market && r.mktPerPt != null && (r.type === "HP" || r.type === "MP") && passes(r))
    .map((r) => ({ ...r, lowVolume: (r.market?.sales ?? 0) < 5000 }));
  renderBest($("best-cards"), ranked, state.rank);
  renderRanking($("ranking"), ranked.filter((r) => r.type === state.rank).sort((a, b) => a.mktPerPt - b.mktPerPt), state.rank, state.selectedId);

  // All items (filtered by HP/MP/Both and the range filters)
  renderItemsTable($("items-table"), visible.filter(passes), { filter: state.tableFilter, action: "hide" });
  document.querySelectorAll(".tf-btn").forEach((b) => {
    const on = /** @type {any} */ (b).dataset.filter === state.tableFilter;
    b.classList.toggle("is-active", on);
    b.setAttribute("aria-pressed", String(on));
  });
  $("items-count").textContent = `${visible.filter(passes).filter((r) => state.tableFilter === "all" || r.type === state.tableFilter).length} shown · ${hidden.length} hidden`;

  // Hidden
  renderItemsTable($("hidden-table"), hidden, { filter: "all", action: "unhide" });

  // History
  renderHistory();

  $("baseline-note").textContent = `Baseline: HP ${BASELINE.HP} meso per HP (Meat from NPC), MP ${BASELINE.MP} meso per MP. Good: HP ≤ ${GOOD_BELOW.HP}, MP ≤ ${GOOD_BELOW.MP}.`;
}

async function init() {
  await initHistory();
  await initPrefs();
  buildFilters();
  try {
    const data = await loadItems();
    state.reference = withGameEffects(data.items, await gameItems()).map((i) => ({ ...i, source: i.source_url }));
    startShell(data.meta);
  } catch (err) {
    $("lastimport-text").textContent = err.message;
    startShell(null);
  }
  await pullFromHub(false);
  refresh();
  mountSource();
}

// ---- shell: header (apps, View menu, status), footer with sources and their age, live reload ----
let shellStarted = false;
function startShell(meta) {
  if (shellStarted) return;
  shellStarted = true;
  const own = [{ name: "cozy.markets", url: "https://cozy.markets/items?cat=Use", used: "usual prices, read by the Chrome extension into the hub", ageFrom: "cozy" }];
  const fromData = (meta?.sources || []).filter((s) => !/cozy/i.test(s.name)).map((s) => ({ name: s.name, url: s.url, used: s.used_for }));
  initShell({ appId: "potions", theme: false, cursor: false, footer: { sources: [...own, ...fromData, { ...GAME_SOURCE, used: "HP and MP each potion restores. " + GAME_SOURCE.used }], about: "Meso per HP and MP for potions and food, from market prices. Prices are read from cozy.markets by the Chrome extension, or imported from CSV." } });
  // the Math and logic text comes from the hub; if the hub is off the app still works without it
  setTimeout(() => import("/formulas/math/potions.mjs").then((m) => addMathPanel({ render: m.potionsMath })).catch(() => {}), 600);
}

// ---- prices from the hub: the newest cozy.markets list for the Use category becomes a snapshot ----
const norm = (s) => String(s || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
/** Turns the hub's newest price list into a snapshot of the items this app knows. force: also when a recent one exists. */
async function pullFromHub(force) {
  let pl;
  try { pl = await hubPriceList({ category: "Use" }); } catch { return false; }
  if (!pl.count || !state.reference.length) return false;
  const last = listSnapshots().filter((s) => s.source === "cozy.markets").pop();
  if (!force && last && Date.parse(pl.newest) - Date.parse(last.taken_at) < 30 * 60000) return false;
  if (last && last.taken_at === new Date(pl.newest).toISOString()) return false;
  const byName = new Map(state.reference.map((r) => [norm(r.name), r]));
  const items = [];
  for (const it of pl.items) {
    const ref = byName.get(norm(it.name));
    if (!ref || it.usual == null) continue;
    items.push({ name: ref.name, source: "cozy.markets", typical: it.usual, trend_24h: null, trend_7d: it.trend_pct, sales: it.sold, listed: it.listed, last_seen: it.last_seen, source_url: "https://cozy.markets/items?cat=Use", icon_url: hubUrl(it.icon_url) });
  }
  if (!items.length) return false;
  const t = new Date(pl.newest);
  await addSnapshot({ taken_at: t.toISOString(), source: "cozy.markets", stamp: { year: t.getFullYear(), month: t.getMonth() + 1, day: t.getDate(), hour: t.getHours(), minute: t.getMinutes() }, items }, "");
  return true;
}

function mountSource() {
  mountSourceBar($("source-bar"), {
    label: "Prices",
    source: { name: "cozy.markets · Use items", url: "https://cozy.markets/items?cat=Use" },
    job: { kind: "list-prices", params: { url: "https://cozy.markets/items?cat=Use" } },
    getLabel: "Get new prices",
    load: async () => {
      const pl = await hubPriceList({ category: "Use" });
      const mine = pl.items.filter((it) => state.reference.some((r) => norm(r.name) === norm(it.name)) && it.usual != null).length;
      return { capturedAt: pl.newest, count: pl.count, note: mine ? `${mine} of your potions and foods priced` : "" };
    },
    onUpdated: async () => { await pullFromHub(true); refresh(); },
  });
}

// ---- events ------------------------------------------------------------
$("csv").addEventListener("change", async (e) => {
  // One or more files (for example cozy.markets' potions and food exports together); each becomes a snapshot.
  const files = [...(/** @type {any} */ (e.target).files || [])];
  if (!files.length) return;
  const label = document.querySelector('label[for="csv"]');
  label.setAttribute("aria-busy", "true");
  const done = [];
  const base = Date.now();
  for (const [i, file] of files.entries()) {
    try {
      const text = await file.text();
      const snap = buildSnapshot(text, state.reference, new Date(base + i));
      if (!snap.items.length) throw new Error("no items of this app were found in it");
      await addSnapshot(snap, text);
      done.push(`${snap.items.length} from ${file.name} (${snap.source})`);
    } catch (err) {
      toast(`Import of ${file.name} failed: ${err.message}`, { tone: "bad" });
    }
  }
  label.removeAttribute("aria-busy");
  if (done.length) {
    $("status").textContent = `Imported ${done.join(", ")}.`;
    toast(`Imported ${done.join(", ")}.`, { tone: "good" });
  } else {
    $("status").textContent = "Nothing was imported.";
  }
  /** @type {any} */ (e.target).value = "";
  refresh();
});


document.querySelectorAll(".tf-btn").forEach((b) => b.addEventListener("click", () => {
  state.tableFilter = /** @type {any} */ (b).dataset.filter;
  refresh();
}));

$("ranking").addEventListener("click", (e) => {
  const row = /** @type {any} */ (e.target).closest(".rank-row");
  if (!row) return;
  state.selectedId = row.dataset.id;
  refresh();
});

// Hide / unhide buttons (event delegation on both tables)
document.addEventListener("click", async (e) => {
  const hideBtn = /** @type {any} */ (e.target).closest("[data-hide]");
  const unhideBtn = /** @type {any} */ (e.target).closest("[data-unhide]");
  if (hideBtn) { await hideItem(hideBtn.dataset.hide); refresh(); }
  if (unhideBtn) { await unhideItem(unhideBtn.dataset.unhide); refresh(); }
});

$("history-item").addEventListener("change", (e) => { state.historyItem = /** @type {any} */ (e.target).value; refresh(); });

$("export").addEventListener("click", () => {
  const blob = new Blob([exportJson()], { type: "application/json" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "msclassic-price-history.json";
  a.click();
  URL.revokeObjectURL(a.href);
  flash($("export"), "Downloaded");
});

$("clear").addEventListener("click", async () => {
  const yes = await ask({
    title: "Delete all saved price snapshots?",
    text: "The price history and every imported CSV snapshot are removed. Export JSON first if you want a copy.",
    ok: "Delete history", tone: "danger",
  });
  if (!yes) return;
  await withBusy($("clear"), "Deleting…", () => clearHistory());
  toast("Price history deleted.", { tone: "good" });
  refresh();
});

init();

// Re-read the reference data every 60 s so "verified" ages and any edits to data/items.json stay current.
const REFRESH_MS = 60000;
setInterval(async () => {
  try {
    const data = await loadItems();
    state.reference = withGameEffects(data.items, await gameItems()).map((i) => ({ ...i, source: i.source_url }));
    refresh();
  } catch { /* keep showing the last good data */ }
}, REFRESH_MS);

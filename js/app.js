import { loadItems } from "./data.js";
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

initMapleCursor();
bindCursorSize(document.getElementById("cursor-size"), document.getElementById("cursor-size-out"));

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
    const on = b.dataset.filter === state.tableFilter;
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
    state.reference = data.items.map((i) => ({ ...i, source: i.source_url }));
    renderSourcesFrom(data.meta);
  } catch (err) {
    $("lastimport-text").textContent = err.message;
  }
  refresh();
}

function renderSourcesFrom(meta) {
  const el = $("sources");
  if (!el || !meta?.sources) return;
  el.innerHTML = meta.sources
    .map((s) => `<li><a href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.name)}</a> · ${esc(s.used_for)}</li>`)
    .join("");
}

// ---- events ------------------------------------------------------------
$("csv").addEventListener("change", async (e) => {
  // One or more files (for example cozy.markets' potions and food exports together); each becomes a snapshot.
  const files = [...(e.target.files || [])];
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
  e.target.value = "";
  refresh();
});


document.querySelectorAll(".tf-btn").forEach((b) => b.addEventListener("click", () => {
  state.tableFilter = b.dataset.filter;
  refresh();
}));

$("ranking").addEventListener("click", (e) => {
  const row = e.target.closest(".rank-row");
  if (!row) return;
  state.selectedId = row.dataset.id;
  refresh();
});

// Hide / unhide buttons (event delegation on both tables)
document.addEventListener("click", async (e) => {
  const hideBtn = e.target.closest("[data-hide]");
  const unhideBtn = e.target.closest("[data-unhide]");
  if (hideBtn) { await hideItem(hideBtn.dataset.hide); refresh(); }
  if (unhideBtn) { await unhideItem(unhideBtn.dataset.unhide); refresh(); }
});

$("history-item").addEventListener("change", (e) => { state.historyItem = e.target.value; refresh(); });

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
    state.reference = data.items.map((i) => ({ ...i, source: i.source_url }));
    refresh();
  } catch { /* keep showing the last good data */ }
}, REFRESH_MS);

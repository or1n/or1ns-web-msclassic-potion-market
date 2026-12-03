// MSClassic Planner Export: runs only on pages the user opens. It reads the tables already on screen
// (listings and price history) and saves them as a JSON file the Thief Planner imports.
// It never fetches other pages and never crawls. Selectors are generic table readers: check the
// preview row count in the panel before exporting.
(() => {
  const FORMAT = "msclassic-market-v1";

  // Item id from the URL: https://cozy.markets/items/699 -> 699
  function itemIdFromUrl(href) {
    const m = /\/items\/(\d+)/.exec(href);
    return m ? Number(m[1]) : null;
  }

  function cellText(el) {
    return (el.textContent || "").replace(/\s+/g, " ").trim();
  }

  // Read every table into { headers, rows: [{...}] }. Headers come from the first row of <th>/<td>.
  function readTables() {
    return [...document.querySelectorAll("table")].map((t) => {
      const trs = [...t.querySelectorAll("tr")];
      if (!trs.length) return null;
      const headers = [...trs[0].children].map(cellText);
      const rows = trs.slice(1).map((tr) => {
        const obj = {};
        [...tr.children].forEach((td, i) => { obj[headers[i] || `col${i}`] = cellText(td); });
        obj._text = cellText(tr);
        return obj;
      });
      return { headers, rows };
    }).filter(Boolean);
  }

  // Filters set in the panel. "stat" is a text match on the row (e.g. "DEX" or "Attack").
  // "clean" excludes rows whose text matches the pattern; the default pattern is a placeholder
  // and must be set to what the page actually shows for scrolled items.
  function applyFilters(rows, f) {
    return rows.filter((r) => {
      if (f.stat && !r._text.toLowerCase().includes(f.stat.toLowerCase())) return false;
      if (f.cleanOnly && f.excludePattern) {
        try { if (new RegExp(f.excludePattern, "i").test(r._text)) return false; } catch { /* bad pattern: keep row */ }
      }
      return true;
    });
  }

  function buildExport(filter) {
    const tables = readTables();
    const listingTable = tables.find((t) => t.headers.some((h) => /price|listed/i.test(h))) || tables[0];
    const historyTable = tables.find((t) => t.headers.some((h) => /date|time|24h/i.test(h)) && t !== listingTable);
    const listings = listingTable ? applyFilters(listingTable.rows, filter).map((r) => ({
      price: r[listingTable.headers.find((h) => /price/i.test(h))] || "",
      listed: r[listingTable.headers.find((h) => /listed/i.test(h))] || "",
      text: r._text,
    })) : [];
    const history = historyTable ? historyTable.rows.map((r) => ({ text: r._text })) : [];
    const name = (document.querySelector("h1") || {}).textContent || document.title;
    return {
      format: FORMAT,
      items: [{
        source: "cozy.markets",
        item_id: itemIdFromUrl(location.href),
        item_name: name.trim(),
        url: location.href,
        captured_at: new Date().toISOString(),
        filter,
        listings,
        history,
      }],
    };
  }

  function download(obj) {
    const blob = new Blob([JSON.stringify(obj, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `planner-market-${obj.items[0].item_id || "item"}-${Date.now()}.json`;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }

  // Panel: stat filter, clean-only toggle, sort note, export button, row count.
  const panel = document.createElement("div");
  panel.style.cssText = "position:fixed;right:12px;bottom:12px;z-index:2147483647;background:#1b1f2a;color:#eee;padding:10px;border-radius:8px;font:13px system-ui;width:260px;box-shadow:0 2px 10px #0008";
  panel.innerHTML = `<b>Planner export</b>
    <label style="display:block;margin-top:6px">Stat / attack contains <input id="pe-stat" style="width:100%"></label>
    <label style="display:block"><input id="pe-clean" type="checkbox"> Clean only (exclude rows matching)</label>
    <label style="display:block">Exclude pattern <input id="pe-pat" value="upgrade|scroll" style="width:100%"></label>
    <div style="margin-top:6px"><button id="pe-go" type="button">Export JSON</button> <span id="pe-count"></span></div>
    <div style="font-size:11px;opacity:.7;margin-top:4px">Sort by Listed, 24h range: set on the page first.</div>`;
  document.body.appendChild(panel);
  const count = () => {
    const n = readTables().reduce((a, t) => a + t.rows.length, 0);
    panel.querySelector("#pe-count").textContent = `${n} rows on page`;
  };
  panel.querySelector("#pe-go").addEventListener("click", () => {
    const filter = {
      stat: panel.querySelector("#pe-stat").value.trim(),
      cleanOnly: panel.querySelector("#pe-clean").checked,
      excludePattern: panel.querySelector("#pe-pat").value.trim(),
    };
    download(buildExport(filter));
  });
  count();

  // Scroll to the listings section when the planner opens the page with #listings.
  if (location.hash === "#listings") {
    const t = document.querySelector("table");
    if (t) t.scrollIntoView({ behavior: "smooth", block: "start" });
  }
})();

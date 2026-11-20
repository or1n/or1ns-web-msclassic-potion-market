// MapleStory cursor, drawn by the page so the animated ones play (browsers cannot play .ani cursors).
// Frames come from assets/cursor/frames/cursors.json (scripts/build-cursors.mjs): the game's own cursor
// (UI/Basic.img/Cursor) and its spinning gold meso coin, nothing else.
//
// Size: one game pixel is one CSS pixel, the size the game draws it, about as big as the system cursor. It grows
// with the page zoom and the Windows display scale like everything else on the page.
// Pace: the game's own delays (for example 500 ms per frame for the clicking mouse, 200 ms for the house) times
// SLOWER, because on a page they read as hurried.
//
// Every frame is placed by its own origin (the game's hotspot), so the fingertip stays exactly on the mouse while
// the rest of the picture animates, and switching state never makes the hand jump.
//
// States, as in the game:
//   point        normal pointer
//   clickable    over something you can click: the finger with a mouse whose left button flashes (game state 1)
//   press        while the mouse button is held (game state 12), shown at least 110 ms so a quick click is seen
//   pickup/hold  over a slider an open hand; pressing closes it (game state 5), dragging holds the fist (state 11)
//   scroll_v/h   while the page or a table scrolls: the arrows animate (states 7 and 8); over a scrollbar they stand
//                still (9 and 10) and animate while you drag it
//   busy         the game's spinning gold meso coin while the page works (aria-busy, html[data-loading])
//   unavailable  over something disabled: the normal pointer, faded (the game has no "locked" cursor)
//   house        over a link that opens another site (game state 3)
// Text fields keep the normal text cursor. Touch screens and pens keep the system cursor.
// The cursors animate even with the system's "reduce motion" on: they are small, and the owner asked for them.

const BASE = new URL("../assets/cursor/frames/", import.meta.url);
const CLICKABLE = 'a[href], button, label[for], select, summary, [role="tab"], [role="button"], .rank-row, input[type="checkbox"], input[type="radio"], input[type="file"]';
const DRAG = 'input[type="range"]';
const TEXT = 'input:not([type="range"], [type="checkbox"], [type="radio"], [type="button"], [type="submit"], [type="file"]), textarea, [contenteditable="true"]';
const LOCK = ':disabled, [aria-disabled="true"]';
const LINK_OUT = 'a[target="_blank"]';
const CLICK_MIN_MS = 110;
const SCROLL_HOLD_MS = 260;
const SCALE = 1;
const SLOWER = 3;

export async function initMapleCursor() {
  if (!matchMedia("(pointer: fine)").matches) return;
  let meta;
  try { meta = await (await fetch(new URL("cursors.json", BASE))).json(); } catch { return; }
  const want = ["point", "clickable", "press", "pickup", "hold", "scroll_v", "scroll_h", "arrows_v", "arrows_h", "house", "busy"];
  const cursors = {};
  for (const name of want) if (meta[name]) cursors[name] = meta[name];
  if (!cursors.point) return;

  // Preload every frame, so a state change never shows a blank cursor.
  await Promise.all(Object.values(cursors).flatMap((c) => c.frames.map((f) => new Promise((res) => {
    f.url = new URL(f.src, BASE).href;
    const img = new Image();
    img.onload = img.onerror = res;
    img.src = f.url;
  }))));

  const el = document.createElement("div");
  el.className = "ms-cursor";
  el.setAttribute("aria-hidden", "true");
  const img = document.createElement("img");
  img.alt = "";
  img.draggable = false;
  el.appendChild(img);
  document.body.appendChild(el);
  document.documentElement.classList.add("has-ms-cursor");

  let x = -100, y = -100, shown = false;
  let name = "", step = 0, timer = 0, once = null;
  let pressed = false, pressedAt = 0, releaseTimer = 0;
  let dragKind = "";            // "", "slider" or "scrollbar-v" / "scrollbar-h"
  let scrolling = "", scrollTimer = 0;
  let over = null, lastEvent = null;

  /** Puts the current frame's origin on the mouse position. */
  const place = () => {
    const c = cursors[name];
    const f = c.frames[step % c.frames.length];
    el.style.transform = `translate3d(${x - f.ox * SCALE}px, ${y - f.oy * SCALE}px, 0)`;
  };
  const showFrame = () => {
    const c = cursors[name];
    const f = c.frames[step % c.frames.length];
    img.src = f.url;
    img.width = f.w * SCALE;
    img.height = f.h * SCALE;
    place();
    clearTimeout(timer);
    if (c.frames.length < 2) return;
    // "once" plays a state to its last frame and then switches (the hand closing before it holds).
    if (once && step >= c.frames.length - 1) { const next = once; once = null; timer = setTimeout(() => setState(next, true), (f.ms || 100) * SLOWER); return; }
    timer = setTimeout(() => { step++; showFrame(); }, (f.ms || 100) * SLOWER);
  };
  const setState = (next, force = false) => {
    if (!cursors[next]) next = "point";
    if (next === name && !force) return;
    name = next; step = 0;
    showFrame();
  };

  const busyNow = () => document.documentElement.hasAttribute("data-loading") || !!document.querySelector('[aria-busy="true"]');
  /** Is the point over a scrollbar? "v", "h" or "". Checks the page and any scrolling box under the pointer. */
  const scrollbarAt = (e) => {
    const de = document.documentElement;
    if (e.clientX >= de.clientWidth) return "v";
    if (e.clientY >= de.clientHeight) return "h";
    const box = e.target?.closest?.(".table-wrap");
    if (box && box.scrollWidth > box.clientWidth) {
      const r = box.getBoundingClientRect();
      if (e.clientY >= r.top + box.clientTop + box.clientHeight) return "h";
    }
    return "";
  };

  /** Which cursor fits now. */
  const decide = () => {
    const t = over;
    const inText = !!t?.closest?.(TEXT);
    el.hidden = !shown || inText;
    if (inText) return;
    if (dragKind === "slider") return name === "pickup" && once ? undefined : setState("hold");
    if (dragKind === "scrollbar-v") return setState("scroll_v");
    if (dragKind === "scrollbar-h") return setState("scroll_h");
    if (scrolling) return setState(scrolling === "h" ? "scroll_h" : "scroll_v");
    if (pressed) return setState("press");
    el.classList.toggle("is-unavailable", !!t?.closest?.(LOCK) && !pressed);
    if (busyNow()) return setState("busy");
    if (t?.closest?.(LOCK)) return setState("point");
    if (t?.closest?.(DRAG)) return setState("pickup");
    const bar = lastEvent ? scrollbarAt(lastEvent) : "";
    if (bar) return setState(bar === "h" ? "arrows_h" : "arrows_v");
    if (t?.closest?.(LINK_OUT)) return setState("house");
    if (t?.closest?.(CLICKABLE)) return setState("clickable");
    setState("point");
  };

  document.addEventListener("pointermove", (e) => {
    if (e.pointerType !== "mouse") { el.hidden = true; shown = false; return; }
    x = e.clientX; y = e.clientY; over = e.target; shown = true; lastEvent = e;
    decide();
    place();
  }, { passive: true });

  document.addEventListener("pointerdown", (e) => {
    if (e.pointerType !== "mouse") return;
    pressed = true; pressedAt = performance.now(); clearTimeout(releaseTimer);
    over = e.target; lastEvent = e;
    const bar = scrollbarAt(e);
    if (e.target.closest?.(DRAG)) {
      // The open hand closes (game state 5 from its second frame), then holds.
      dragKind = "slider";
      name = "pickup"; step = 1; once = "hold";
      el.hidden = false; showFrame();
      return;
    }
    dragKind = bar ? `scrollbar-${bar}` : "";
    decide();
  }, true);

  const release = () => {
    const wait = Math.max(0, CLICK_MIN_MS - (performance.now() - pressedAt));
    clearTimeout(releaseTimer);
    releaseTimer = setTimeout(() => { pressed = false; dragKind = ""; once = null; decide(); }, wait);
  };
  document.addEventListener("pointerup", release, true);
  document.addEventListener("pointercancel", release, true);
  window.addEventListener("blur", () => { pressed = false; dragKind = ""; once = null; decide(); });

  // Wheel scrolling: the arrows animate in the direction of the scroll and stop a moment after it ends.
  document.addEventListener("wheel", (e) => {
    scrolling = e.shiftKey || Math.abs(e.deltaX) > Math.abs(e.deltaY) ? "h" : "v";
    decide();
    clearTimeout(scrollTimer);
    scrollTimer = setTimeout(() => { scrolling = ""; decide(); }, SCROLL_HOLD_MS);
  }, { passive: true });

  document.documentElement.addEventListener("pointerleave", () => { shown = false; el.hidden = true; });
  document.addEventListener("pointerover", (e) => { over = e.target; if (shown) decide(); }, { passive: true });

  // A modal dialog sits in the browser's top layer, above everything else; the cursor moves into it while it is open.
  const host = () => [...document.querySelectorAll("dialog[open]")].pop() || document.body;
  new MutationObserver(() => {
    const h = host();
    if (el.parentNode !== h) h.appendChild(el);
    if (shown) decide();
  }).observe(document.documentElement, { subtree: true, attributes: true, attributeFilter: ["aria-busy", "aria-disabled", "disabled", "data-loading", "open"] });

  el.hidden = true;
  setState("point");
}

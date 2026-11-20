// MapleStory cursor, drawn by the page so the animated ones play (browsers cannot play .ani cursors).
// Frames and timing come from assets/cursor/frames/cursors.json (made by scripts/build-cursors.mjs from zaytri's files).
//
// States, as in the game:
//   point        normal pointer
//   point_click  while a mouse button is held (shown at least 110 ms, so a quick click is still seen)
//   hand_open    over something you can drag (sliders, the page's scrollbar)
//   grab         while dragging, and while the page scrolls with the wheel
//   meso_coin    busy (something on the page is working: aria-busy, or html[data-loading])
//   point_lock   over something unavailable (disabled, aria-disabled)
//   point_house  over a link that opens another site
// Text fields keep the normal text cursor. Touch screens and pens keep the system cursor.
// The cursors animate even with the system's "reduce motion" on: they are small, and the owner asked for them.

const BASE = new URL("../assets/cursor/frames/", import.meta.url);
const DRAG = 'input[type="range"]';
const TEXT = 'input:not([type="range"]):not([type="checkbox"]):not([type="radio"]):not([type="button"]):not([type="submit"]):not([type="file"]), textarea, [contenteditable="true"]';
const LOCK = ':disabled, [aria-disabled="true"]';
const BUSY = '[aria-busy="true"]';
const LINK_OUT = 'a[target="_blank"]';
const CLICK_MIN_MS = 110;
const SCROLL_HOLD_MS = 220;

export async function initMapleCursor() {
  if (!matchMedia("(pointer: fine)").matches) return;
  let meta;
  try { meta = await (await fetch(new URL("cursors.json", BASE))).json(); } catch { return; }

  // Preload every frame, so a state change never shows a blank cursor.
  const images = {};
  await Promise.all(Object.entries(meta).map(([name, c]) => Promise.all(c.frames.map((f) => new Promise((res) => {
    const img = new Image();
    img.onload = img.onerror = res;
    img.src = new URL(f, BASE).href;
    (images[name] ||= []).push(img.src);
  })))));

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
  let state = "", step = 0, timer = 0;
  let pressed = false, pressedAt = 0, releaseTimer = 0;
  let dragging = false, scrolling = false, scrollTimer = 0;
  let over = null;

  const place = () => {
    const c = meta[state];
    el.style.transform = `translate3d(${x - c.hotX}px, ${y - c.hotY}px, 0)`;
  };
  const showFrame = () => {
    const c = meta[state];
    const s = c.steps[step % c.steps.length];
    img.src = images[state][s.frame] ?? images[state][0];
    clearTimeout(timer);
    if (c.steps.length > 1 && s.ms > 0) timer = setTimeout(() => { step++; showFrame(); }, s.ms);
  };
  const setState = (next) => {
    if (!meta[next]) next = "point";
    if (next === state) return;
    state = next; step = 0;
    showFrame(); place();
  };

  const busyNow = () => document.documentElement.hasAttribute("data-loading") || !!document.querySelector(BUSY);
  const onScrollbar = (e) => e.clientX >= document.documentElement.clientWidth || e.clientY >= document.documentElement.clientHeight;

  /** Which cursor fits now. The system text cursor takes over in text fields. */
  const decide = (e) => {
    const t = over;
    const inText = !!t?.closest?.(TEXT);
    el.hidden = !shown || inText;
    if (inText) return;
    if (dragging || scrolling) return setState("grab");
    if (pressed) return setState("point_click");
    if (busyNow()) return setState("meso_coin_gold");
    if (t?.closest?.(LOCK)) return setState("point_lock");
    if (t?.closest?.(DRAG) || (e && onScrollbar(e))) return setState("hand_open");
    if (t?.closest?.(LINK_OUT)) return setState("point_house");
    setState("point");
  };

  document.addEventListener("pointermove", (e) => {
    if (e.pointerType !== "mouse") { el.hidden = true; shown = false; return; }
    x = e.clientX; y = e.clientY; over = e.target; shown = true;
    if (pressed && (e.buttons & 1) && e.target.closest?.(DRAG)) dragging = true;
    decide(e);
    place();
  }, { passive: true });

  document.addEventListener("pointerdown", (e) => {
    if (e.pointerType !== "mouse") return;
    pressed = true; pressedAt = performance.now(); clearTimeout(releaseTimer);
    dragging = !!e.target.closest?.(DRAG) || onScrollbar(e);
    over = e.target; decide(e);
  }, true);

  const release = () => {
    const wait = Math.max(0, CLICK_MIN_MS - (performance.now() - pressedAt));
    clearTimeout(releaseTimer);
    releaseTimer = setTimeout(() => { pressed = false; dragging = false; decide(); }, wait);
  };
  document.addEventListener("pointerup", release, true);
  document.addEventListener("pointercancel", release, true);
  window.addEventListener("blur", () => { pressed = false; dragging = false; decide(); });

  // Scrolling with the wheel: the hand grabs the page, and lets go a moment after it stops.
  document.addEventListener("wheel", () => {
    scrolling = true; decide();
    clearTimeout(scrollTimer);
    scrollTimer = setTimeout(() => { scrolling = false; decide(); }, SCROLL_HOLD_MS);
  }, { passive: true });

  document.documentElement.addEventListener("pointerleave", () => { shown = false; el.hidden = true; });
  document.addEventListener("pointerover", (e) => { over = e.target; if (shown) decide(); }, { passive: true });

  // Busy and unavailable states can change without the mouse moving (an import finishing, a button turning on).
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

// One-row range control: a slider with a number box that only appears while you use the slider.
// The number box floats above the slider thumb, so there is no permanent input on the page.
//
// rangeControl(host, { id, label, min, max, step, value, unit, onChange }) -> { set(v), get value }

const pct = (v, min, max) => ((v - min) / (max - min || 1)) * 100;

export function rangeControl(host, { id, label, min, max, step, value, unit = "", onChange }) {
  const wrap = document.createElement("div");
  wrap.className = "rc";
  wrap.innerHTML = `
    <div class="rc-head">
      <span class="rc-label" id="${id}-label">${label}</span>
      <span class="rc-readout" aria-hidden="true"></span>
    </div>
    <div class="rc-track">
      <input id="${id}" class="rc-slider" type="range" min="${min}" max="${max}" step="${step}"
             value="${value}" aria-labelledby="${id}-label">
      <div class="rc-bubble" hidden>
        <input class="rc-num" type="number" min="${min}" max="${max}" step="${step}"
               value="${value}" aria-label="${label} exact value">
        <span class="rc-unit">${unit}</span>
      </div>
    </div>`;
  host.appendChild(wrap);

  const slider = wrap.querySelector(".rc-slider");
  const num = wrap.querySelector(".rc-num");
  const bubble = wrap.querySelector(".rc-bubble");
  const readout = wrap.querySelector(".rc-readout");
  let editing = false;

  const place = () => {
    const x = pct(Number(slider.value), min, max);
    bubble.style.left = `calc(${x}% )`;
  };
  const show = () => { bubble.hidden = false; place(); };
  const hide = () => { if (!editing) bubble.hidden = true; };
  const paintReadout = () => { readout.textContent = `${slider.value}${unit ? " " + unit : ""}`; };

  const apply = (v) => {
    const n = Math.min(max, Math.max(min, Number(v)));
    if (!Number.isFinite(n)) return;
    slider.value = n;
    num.value = n;
    paintReadout();
    place();
    onChange(n);
  };

  slider.addEventListener("pointerdown", show);
  slider.addEventListener("focus", show);
  slider.addEventListener("input", () => { apply(slider.value); show(); });
  slider.addEventListener("blur", () => { hide(); });
  slider.addEventListener("pointerup", () => setTimeout(hide, 900));
  slider.addEventListener("keydown", show);

  num.addEventListener("focus", () => { editing = true; });
  num.addEventListener("blur", () => { editing = false; apply(num.value); hide(); });
  num.addEventListener("keydown", (e) => {
    if (e.key === "Enter") { apply(num.value); num.blur(); }
    if (e.key === "Escape") { num.value = slider.value; num.blur(); }
  });

  paintReadout();
  return {
    get value() { return Number(slider.value); },
    set(v) { apply(v); },
  };
}

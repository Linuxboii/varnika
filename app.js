(function () {
"use strict";
const {
  HARMONIES, makeSwatch, fitGamut, oklchToRgb, rgbToHex, hexToRgb, rgbToOklch,
  wcagRatio, wcagLevel, apca, simulate, deltaEOK, colourName, clamp,
} = window.Varnika;

const MODES = Object.keys(HARMONIES);
const N = 5;
const state = { mode: "analogous", swatches: [], fmt: "css" };

const $ = (s, el = document) => el.querySelector(s);
const paletteEl = $("#palette");

/* ---------- helpers ---------- */
const rgbOf = (s) => oklchToRgb(s.l, s.c, s.h);
const hexOf = (s) => rgbToHex(rgbOf(s));
const okStr = (s) => `oklch(${(s.l * 100).toFixed(1)}% ${s.c.toFixed(3)} ${s.h.toFixed(1)})`;
const onColour = (rgb) => (wcagRatio([0, 0, 0], rgb) >= wcagRatio([255, 255, 255], rgb) ? "#000000" : "#ffffff");

function toast(msg) {
  const t = $("#toast");
  t.textContent = msg;
  t.classList.add("show");
  clearTimeout(toast.t);
  toast.t = setTimeout(() => t.classList.remove("show"), 1600);
}

async function copy(text, label) {
  try {
    await navigator.clipboard.writeText(text);
    toast(`Copied ${label}`);
  } catch {
    const ta = document.createElement("textarea");
    ta.value = text; document.body.append(ta); ta.select();
    try { document.execCommand("copy"); toast(`Copied ${label}`); } catch { toast("Copy is blocked in this browser"); }
    ta.remove();
  }
}

function names() {
  const seen = {};
  return state.swatches.map((s) => {
    const base = colourName(s).replace(/\s+/g, "-");
    seen[base] = (seen[base] || 0) + 1;
    return seen[base] > 1 ? `${base}-${seen[base]}` : base;
  });
}

/* ---------- generation ---------- */
function regenerate() {
  const lockedIdx = state.swatches.findIndex((s) => s.locked);
  let baseH, baseC;
  if (lockedIdx >= 0) {
    const s = state.swatches[lockedIdx];
    const [dh, , cf] = HARMONIES[state.mode][lockedIdx];
    baseH = s.h - dh;
    baseC = clamp(s.c / cf, 0.03, 0.22);
  } else {
    baseH = Math.random() * 360;
    baseC = 0.09 + Math.random() * 0.1;
  }
  state.swatches = Array.from({ length: N }, (_, i) => {
    const old = state.swatches[i];
    if (old && old.locked) return old;
    const jitter = (Math.random() - 0.5) * 0.06;
    return { ...makeSwatch(state.mode, i, baseH, baseC, jitter), locked: false };
  });
}

/* ---------- URL hash ---------- */
function writeHash() {
  const hexes = state.swatches.map((s) => hexOf(s).slice(1)).join("-");
  const locks = state.swatches.map((s) => (s.locked ? 1 : 0)).join("");
  history.replaceState(null, "", `#${state.mode}/${hexes}/${locks}`);
}

function readHash() {
  const [mode, hexes, locks] = decodeURIComponent(location.hash.slice(1)).split("/");
  if (!MODES.includes(mode)) return false;
  const list = (hexes || "").split("-").map(hexToRgb);
  if (list.length !== N || list.some((x) => !x)) return false;
  state.mode = mode;
  state.swatches = list.map((rgb, i) => ({ ...rgbToOklch(rgb), locked: (locks || "")[i] === "1" }));
  return true;
}

/* ---------- palette ---------- */
function buildPalette() {
  paletteEl.innerHTML = "";
  for (let i = 0; i < N; i++) {
    const el = document.createElement("article");
    el.className = "swatch";
    el.innerHTML = `
      <span class="idx">${i + 1}</span>
      <p class="name"></p>
      <button class="hex" title="Copy hex"></button>
      <p class="ok"></p>
      <div class="adjust" hidden>
        <label>L <input type="range" min="0" max="100" step="0.5" data-k="l" aria-label="Lightness"><output></output></label>
        <label>C <input type="range" min="0" max="0.37" step="0.002" data-k="c" aria-label="Chroma"><output></output></label>
        <label>H <input type="range" min="0" max="360" step="1" data-k="h" aria-label="Hue"><output></output></label>
      </div>
      <div class="tools">
        <button class="lock" aria-pressed="false">Lock</button>
        <button class="adj" aria-expanded="false">Adjust</button>
        <button class="cp">Copy OKLCH</button>
      </div>`;
    $(".hex", el).addEventListener("click", () => copy(hexOf(state.swatches[i]).toUpperCase(), "hex"));
    $(".cp", el).addEventListener("click", () => copy(okStr(state.swatches[i]), "OKLCH"));
    $(".lock", el).addEventListener("click", () => {
      state.swatches[i].locked = !state.swatches[i].locked;
      render();
    });
    $(".adj", el).addEventListener("click", (e) => {
      const panel = $(".adjust", el);
      panel.hidden = !panel.hidden;
      e.currentTarget.setAttribute("aria-expanded", String(!panel.hidden));
    });
    el.querySelectorAll("input[type=range]").forEach((inp) => {
      inp.addEventListener("input", () => {
        const s = state.swatches[i];
        const v = parseFloat(inp.value);
        const next = { l: s.l, c: s.c, h: s.h };
        next[inp.dataset.k] = inp.dataset.k === "l" ? v / 100 : v;
        Object.assign(s, fitGamut(next.l, next.c, next.h));
        render({ keepSliders: inp });
      });
    });
    paletteEl.append(el);
  }
}

function renderPalette(keepSliders) {
  const nm = names();
  state.swatches.forEach((s, i) => {
    const el = paletteEl.children[i];
    const rgb = rgbOf(s);
    const hex = rgbToHex(rgb);
    el.style.setProperty("--c", hex);
    el.style.setProperty("--on", onColour(rgb));
    el.classList.toggle("locked", s.locked);
    el.setAttribute("aria-label", `Swatch ${i + 1}, ${nm[i].replace(/-/g, " ")}, ${hex}${s.locked ? ", locked" : ""}`);
    $(".name", el).textContent = nm[i].replace(/-/g, " ");
    $(".hex", el).textContent = hex;
    $(".ok", el).textContent = okStr(s);
    const lock = $(".lock", el);
    lock.setAttribute("aria-pressed", String(s.locked));
    lock.textContent = s.locked ? "Locked" : "Lock";
    el.querySelectorAll("input[type=range]").forEach((inp) => {
      const k = inp.dataset.k;
      const v = k === "l" ? s.l * 100 : s[k];
      if (inp !== keepSliders) inp.value = v;
      inp.nextElementSibling.textContent = k === "c" ? s.c.toFixed(3) : v.toFixed(k === "l" ? 1 : 0);
    });
  });
}

/* ---------- contrast ---------- */
function renderMatrix() {
  const items = state.swatches.map((s, i) => ({ label: String(i + 1), rgb: rgbOf(s) }))
    .concat([{ label: "W", rgb: [255, 255, 255] }, { label: "K", rgb: [0, 0, 0] }]);
  const chip = (rgb) => `<span class="chip" style="background:${rgbToHex(rgb)}"></span>`;
  let html = `<thead><tr><th scope="col"><span class="sr">bg \\ text</span></th>`;
  html += items.map((t) => `<th scope="col">${chip(t.rgb)}${t.label}</th>`).join("") + "</tr></thead><tbody>";
  for (const bg of items) {
    html += `<tr><th scope="row" class="rowh">${chip(bg.rgb)}${bg.label}</th>`;
    for (const tx of items) {
      if (tx === bg) { html += `<td class="self">same</td>`; continue; }
      const r = wcagRatio(tx.rgb, bg.rgb);
      const lv = wcagLevel(r);
      const lc = apca(tx.rgb, bg.rgb);
      html += `<td class="${lv === "Fail" ? "fail" : ""}" style="background:${rgbToHex(bg.rgb)};color:${rgbToHex(tx.rgb)}"
        title="Text ${tx.label} on ${bg.label}: ${r.toFixed(2)}:1, ${lv}, Lc ${lc.toFixed(1)}">
        <span class="aa">${r.toFixed(1)}</span><span class="lv">${lv}</span><br>Lc ${Math.abs(lc).toFixed(0)}</td>`;
    }
    html += "</tr>";
  }
  $("#matrix").innerHTML = html + "</tbody>";
}

/* ---------- colour vision ---------- */
const VISIONS = [
  ["none", "Typical", "trichromat"],
  ["protan", "Protanopia", "no red cones"],
  ["deutan", "Deuteranopia", "no green cones"],
  ["tritan", "Tritanopia", "no blue cones"],
];

function renderVision() {
  const base = state.swatches.map(rgbOf);
  $("#vision").innerHTML = VISIONS.map(([k, name, sub]) => {
    const sim = base.map((rgb) => simulate(rgb, k));
    let worst = null;
    for (let a = 0; a < N; a++) for (let b = a + 1; b < N; b++) {
      const d = deltaEOK(sim[a], sim[b]);
      if (!worst || d < worst.d) worst = { a, b, d };
    }
    const hard = worst.d < 0.05;
    const note = hard
      ? `Swatches ${worst.a + 1} and ${worst.b + 1} are hard to tell apart (ΔEok ${worst.d.toFixed(3)}).`
      : `Closest pair is ${worst.a + 1} and ${worst.b + 1} at ΔEok ${worst.d.toFixed(3)}.`;
    return `<div class="vrow">
      <div class="vname">${name}<small>${sub}</small></div>
      <div class="strip" role="img" aria-label="${name} simulation: ${sim.map(rgbToHex).join(", ")}">${sim.map((c) => `<span style="background:${rgbToHex(c)}"></span>`).join("")}</div>
      <p class="vnote${hard ? " warn" : ""}">${note}</p>
    </div>`;
  }).join("");
}

/* ---------- export ---------- */
function exportText(fmt) {
  const nm = names();
  const hexes = state.swatches.map(hexOf);
  if (fmt === "css") {
    return ":root {\n" + state.swatches.map((s, i) =>
      `  --${nm[i]}: ${hexes[i]};\n  --${nm[i]}-oklch: ${okStr(s)};`).join("\n") + "\n}\n";
  }
  if (fmt === "tailwind") {
    const body = nm.map((n, i) => `          "${n}": "${hexes[i]}",`).join("\n");
    return `/** @type {import('tailwindcss').Config} */\nmodule.exports = {\n  theme: {\n    extend: {\n      colors: {\n        varnika: {\n${body}\n        },\n      },\n    },\n  },\n};\n`;
  }
  return JSON.stringify({
    harmony: state.mode,
    colors: state.swatches.map((s, i) => ({
      name: nm[i], hex: hexes[i],
      oklch: { l: +s.l.toFixed(4), c: +s.c.toFixed(4), h: +s.h.toFixed(2) },
      rgb: rgbOf(s),
    })),
  }, null, 2) + "\n";
}

function renderExport() {
  document.querySelectorAll(".tabs [role=tab]").forEach((b) => {
    const on = b.dataset.fmt === state.fmt;
    b.setAttribute("aria-selected", String(on));
    b.tabIndex = on ? 0 : -1;
  });
  $("#export-out").setAttribute("aria-labelledby", `tab-${state.fmt}`);
  $("#export-out").textContent = exportText(state.fmt);
}

/* ---------- render ---------- */
function render(opts = {}) {
  document.querySelectorAll(".modes [role=radio]").forEach((b) => {
    const on = b.dataset.mode === state.mode;
    b.setAttribute("aria-checked", String(on));
    b.tabIndex = on ? 0 : -1;
  });
  renderPalette(opts.keepSliders);
  renderMatrix();
  renderVision();
  renderExport();
  writeHash();
}

/* ---------- events ---------- */
function setMode(m) {
  state.mode = m;
  regenerate();
  render();
}

function arrowNav(container, selector, onPick) {
  container.addEventListener("keydown", (e) => {
    if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(e.key)) return;
    const items = [...container.querySelectorAll(selector)];
    const i = items.indexOf(document.activeElement);
    if (i < 0) return;
    e.preventDefault();
    const d = e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 1;
    const next = items[(i + d + items.length) % items.length];
    next.focus();
    onPick(next);
  });
}

document.querySelectorAll(".modes [role=radio]").forEach((b) => b.addEventListener("click", () => setMode(b.dataset.mode)));
arrowNav($(".modes"), "[role=radio]", (b) => setMode(b.dataset.mode));
document.querySelectorAll(".tabs [role=tab]").forEach((b) => b.addEventListener("click", () => { state.fmt = b.dataset.fmt; renderExport(); }));
arrowNav($(".tabs"), "[role=tab]", (b) => { state.fmt = b.dataset.fmt; renderExport(); });

$("#shuffle").addEventListener("click", () => { regenerate(); render(); });
$("#share").addEventListener("click", () => copy(location.href, "link"));
$("#copy-export").addEventListener("click", () => copy($("#export-out").textContent, state.fmt.toUpperCase()));
$("#download-export").addEventListener("click", () => {
  const ext = { css: "css", tailwind: "js", json: "json" }[state.fmt];
  const name = state.fmt === "tailwind" ? "tailwind.config.js" : `palette.${ext}`;
  const blob = new Blob([exportText(state.fmt)], { type: "text/plain" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
});

document.addEventListener("keydown", (e) => {
  if (e.code !== "Space" || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
  const t = document.activeElement;
  if (t && t.closest("button, input, textarea, select, a, [contenteditable]")) return;
  e.preventDefault();
  regenerate();
  render();
});

window.addEventListener("hashchange", () => { if (readHash()) render(); });

/* ---------- theme ---------- */
const root = document.documentElement;
try { const t = localStorage.getItem("varnika-theme"); if (t) root.dataset.theme = t; } catch { /* storage unavailable */ }
$("#theme").addEventListener("click", () => {
  const dark = root.dataset.theme ? root.dataset.theme === "dark" : matchMedia("(prefers-color-scheme: dark)").matches;
  root.dataset.theme = dark ? "light" : "dark";
  try { localStorage.setItem("varnika-theme", root.dataset.theme); } catch { /* ignore */ }
});

/* ---------- boot ---------- */
buildPalette();
if (!readHash()) regenerate();
render();
})();

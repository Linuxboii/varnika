(function (root) {
"use strict";

const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const toLin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const toGam = (c) => (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055);

function oklchToLinear(L, C, H) {
  const h = (H * Math.PI) / 180;
  const a = C * Math.cos(h), b = C * Math.sin(h);
  const l_ = L + 0.3963377774 * a + 0.2158037573 * b;
  const m_ = L - 0.1055613458 * a - 0.0638541728 * b;
  const s_ = L - 0.0894841775 * a - 1.291485548 * b;
  const l = l_ ** 3, m = m_ ** 3, s = s_ ** 3;
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
}

function linearToOklab([r, g, b]) {
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

const inGamut = (lin) => lin.every((v) => v >= -1e-5 && v <= 1 + 1e-5);

/** Reduce chroma until the colour fits in sRGB (keeps L and H). */
function fitGamut(L, C, H) {
  L = clamp(L, 0, 1);
  if (inGamut(oklchToLinear(L, C, H))) return { l: L, c: C, h: H };
  let lo = 0, hi = C;
  for (let i = 0; i < 24; i++) {
    const mid = (lo + hi) / 2;
    if (inGamut(oklchToLinear(L, mid, H))) lo = mid; else hi = mid;
  }
  return { l: L, c: lo, h: H };
}

function oklchToRgb(L, C, H) {
  return oklchToLinear(L, C, H).map((v) => Math.round(clamp(toGam(clamp(v, 0, 1)), 0, 1) * 255));
}

const rgbToHex = (rgb) => "#" + rgb.map((v) => v.toString(16).padStart(2, "0")).join("");

function hexToRgb(hex) {
  let h = String(hex).trim().replace(/^#/, "");
  if (/^[0-9a-f]{3}$/i.test(h)) h = h.split("").map((c) => c + c).join("");
  if (!/^[0-9a-f]{6}$/i.test(h)) return null;
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
}

function rgbToOklch(rgb) {
  const [L, a, b] = linearToOklab(rgb.map((v) => toLin(v / 255)));
  const C = Math.hypot(a, b);
  let H = (Math.atan2(b, a) * 180) / Math.PI;
  if (H < 0) H += 360;
  return { l: L, c: C < 1e-4 ? 0 : C, h: C < 1e-4 ? 0 : H };
}

function luminance(rgb) {
  const [r, g, b] = rgb.map((v) => toLin(v / 255));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function wcagRatio(fg, bg) {
  const a = luminance(fg), b = luminance(bg);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

function wcagLevel(ratio) {
  if (ratio >= 7) return "AAA";
  if (ratio >= 4.5) return "AA";
  if (ratio >= 3) return "AA18";
  return "Fail";
}

/** APCA-W3 0.0.98G-style lightness contrast. Positive = dark text on light bg. */
function apca(textRgb, bgRgb) {
  const y = (rgb) => {
    const [r, g, b] = rgb.map((v) => (v / 255) ** 2.4);
    let Y = 0.2126729 * r + 0.7151522 * g + 0.072175 * b;
    if (Y < 0.022) Y += (0.022 - Y) ** 1.414;
    return Y;
  };
  const Yt = y(textRgb), Yb = y(bgRgb);
  if (Math.abs(Yb - Yt) < 0.0005) return 0;
  let Lc;
  if (Yb > Yt) {
    const S = (Yb ** 0.56 - Yt ** 0.57) * 1.14;
    Lc = S < 0.1 ? 0 : S - 0.027;
  } else {
    const S = (Yb ** 0.65 - Yt ** 0.62) * 1.14;
    Lc = S > -0.1 ? 0 : S + 0.027;
  }
  return Lc * 100;
}

// Machado, Oliveira & Fernandes (2009), severity 1.0, applied in linear RGB.
const CVD = {
  protan: [[0.152286, 1.052583, -0.204868], [0.114503, 0.786281, 0.099216], [-0.003882, -0.048116, 1.051998]],
  deutan: [[0.367322, 0.860646, -0.227968], [0.280085, 0.672501, 0.047413], [-0.01182, 0.04294, 0.968881]],
  tritan: [[1.255528, -0.076749, -0.178779], [-0.078411, 0.930809, 0.147602], [0.004733, 0.691367, 0.3039]],
};

function simulate(rgb, kind) {
  const m = CVD[kind];
  if (!m) return rgb;
  const lin = rgb.map((v) => toLin(v / 255));
  return m.map((row) => {
    const v = row[0] * lin[0] + row[1] * lin[1] + row[2] * lin[2];
    return Math.round(clamp(toGam(clamp(v, 0, 1)), 0, 1) * 255);
  });
}

/** Euclidean distance in OKLab. ~0.02 is a just-noticeable difference. */
function deltaEOK(a, b) {
  const A = linearToOklab(a.map((v) => toLin(v / 255)));
  const B = linearToOklab(b.map((v) => toLin(v / 255)));
  return Math.hypot(A[0] - B[0], A[1] - B[1], A[2] - B[2]);
}

const HUES = [
  [0, "pink"], [20, "rose"], [35, "red"], [55, "vermilion"], [70, "orange"], [85, "amber"], [100, "yellow"],
  [118, "lime"], [140, "green"], [165, "jade"], [185, "teal"], [210, "cyan"], [235, "sky"], [255, "blue"],
  [280, "indigo"], [300, "violet"], [320, "purple"], [340, "magenta"], [360, "pink"],
];

function colourName({ l, c, h }) {
  const tone = l > 0.85 ? "pale " : l < 0.35 ? "deep " : "";
  if (c < 0.03) return l > 0.9 ? "white" : l < 0.2 ? "black" : tone + "grey";
  let best = HUES[0], d = 999;
  for (const e of HUES) { const dd = Math.abs(e[0] - h); if (dd < d) { d = dd; best = e; } }
  return tone + best[1];
}

// Harmony templates: hue offset, lightness, chroma factor.
const HARMONIES = {
  analogous: [[-40, 0.86, 0.45], [-20, 0.72, 0.85], [0, 0.6, 1], [20, 0.47, 0.9], [40, 0.33, 0.7]],
  complementary: [[0, 0.9, 0.3], [0, 0.66, 1], [0, 0.38, 0.75], [180, 0.72, 0.95], [180, 0.5, 0.85]],
  triadic: [[0, 0.62, 1], [120, 0.7, 0.95], [240, 0.56, 0.95], [0, 0.92, 0.25], [240, 0.28, 0.5]],
  tetradic: [[0, 0.64, 1], [90, 0.74, 0.9], [180, 0.6, 0.9], [270, 0.52, 0.95], [0, 0.24, 0.3]],
  monochrome: [[0, 0.94, 0.25], [0, 0.8, 0.6], [0, 0.64, 1], [0, 0.47, 0.9], [0, 0.3, 0.6]],
};

function makeSwatch(mode, i, baseH, baseC, jitter = 0) {
  const [dh, L, cf] = HARMONIES[mode][i];
  const h = (((baseH + dh) % 360) + 360) % 360;
  const l = clamp(L + jitter, 0.08, 0.97);
  return fitGamut(l, baseC * cf, h);
}

const api = {
  clamp, oklchToLinear, linearToOklab, fitGamut, oklchToRgb, rgbToHex, hexToRgb, rgbToOklch,
  luminance, wcagRatio, wcagLevel, apca, CVD, simulate, deltaEOK, colourName, HARMONIES, makeSwatch,
};
if (typeof module !== "undefined" && module.exports) module.exports = api;
root.Varnika = api;
})(typeof globalThis !== "undefined" ? globalThis : this);

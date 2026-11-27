# Varnika

A palette studio that builds colour harmonies in OKLCH and tells you, honestly, whether they work.

## The name

*Varnika* (वर्णिका) is Sanskrit for pigment, paint or colouring, from *varna* (वर्ण), colour. A palette is a tray of pigments; this one mixes them in OKLCH and checks that they work together.

## Features

- Five harmonies generated in OKLCH: analogous, complementary, triadic, tetradic and monochrome. Lightness steps are perceptual, so a "60%" swatch looks equally light whatever its hue.
- Gamut mapping that lowers chroma (never shifts hue) until a colour fits in sRGB.
- Lock any swatch and press **Space** to reshuffle the rest. Locked swatches anchor the harmony, so the new colours still relate to them.
- Per-swatch L / C / H sliders for fine tuning.
- Contrast matrix of every swatch against every other swatch plus white and black: WCAG 2.x ratio, pass level (AAA, AA, AA18 large text, Fail) and an APCA-style Lc value.
- Colour-vision simulation for protanopia, deuteranopia and tritanopia (Machado et al. 2009). Each row reports the closest pair of swatches in OKLab and warns when two become hard to tell apart.
- Export as CSS custom properties (hex plus `oklch()`), a Tailwind `theme.extend.colors` block, or JSON. Copy or download.
- The URL hash always holds the current palette, so copying the address shares it exactly.
- Light and dark interface, keyboard operable, respects `prefers-reduced-motion`.

No build step, no dependencies. `color.js` holds the colour math and also works under Node (`require("./color.js")`).

## Run locally

Open `index.html` in a browser, or serve the folder:

```sh
python -m http.server 8000
# then visit http://localhost:8000
```

The site is static and GitHub Pages ready: push the folder and enable Pages on the main branch.

## Usage

1. Pick a harmony in the top bar.
2. Press **Space** (or the Shuffle button) until something catches your eye.
3. Lock the swatches you like and keep shuffling.
4. Check the contrast matrix for text pairs, and the colour-vision rows for swatches that collapse together.
5. Copy the export you need.

Sharing a palette is just a link:

```
index.html#analogous/9ddeea-36b3e5-2784d5-3e53a6-362866/00100
```

The three parts are the harmony, the five hex values and the lock flags.

That palette exports to CSS as:

```css
:root {
  --pale-cyan: #9ddeea;
  --pale-cyan-oklch: oklch(86.1% 0.067 210.3);
  --sky: #36b3e5;
  --sky-oklch: oklch(72.1% 0.128 229.8);
  --blue: #2784d5;
  --blue-oklch: oklch(60.1% 0.149 249.6);
  --indigo: #3e53a6;
  --indigo-oklch: oklch(47.1% 0.135 269.9);
  --deep-indigo: #362866;
  --deep-indigo-oklch: oklch(32.9% 0.104 289.8);
}
```

The contrast matrix reports, for example, *Text 1 on 3: 2.63:1, Fail, Lc -44.0*: pale cyan text on the mid blue is not readable as body copy.

Using the math directly:

```sh
$ node -e "const V=require('./color.js'); console.log(V.rgbToHex(V.oklchToRgb(0.6, 0.15, 250)))"
#2784d5
```

## A note on APCA

The Lc figure follows the published APCA-W3 0.0.98G constants. It is shown as guidance next to the WCAG 2.x ratio, which is still the standard most audits check against.

## License

MIT, see [LICENSE](LICENSE).

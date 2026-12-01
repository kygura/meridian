// Builds the map's label glyphs (MapLibre SDF .pbf ranges) from the app's own fonts,
// so labels on the globe use the same type as the rest of Meridian.
//
// Output: public/fonts/<stack>/<start>-<end>.pbf, served at /fonts/... by Vite and Vercel.
// Three stacks:
//   meridian-serif  city names (the default build).
//   meridian-mono   country names, ocean names and graticule degree labels. JetBrains Mono
//                   Medium, ranges 0-255 and 256-511 only (Basic Latin, Latin-1, Latin
//                   Extended-A), no fallbacks.
//   meridian-serif-italic  ocean and sea names ("Atlantic Ocean", "Bay of Bengal"). Instrument
//                   Serif Italic, ranges 0-255 and 256-511 only, no fallbacks.
// STACK=serif|mono|italic picks one; with STACK unset only meridian-serif is built, so the
// serif output is unchanged. Each stack's directory is wiped and rewritten when it is built.
//
// meridian-serif: only ranges that city names need are written: English names (data/worldcities.csv) and
// native names (data/native-names.json), plus Basic Latin and, when Arabic appears, the
// Arabic presentation forms the RTL plugin shapes into. Chinese, Japanese and Korean are
// left out: MapLibre draws those with the device's fonts (localIdeographFontFamily).
// The main font's gaps are filled from Noto fallbacks, first match wins: Noto Serif
// (Vietnamese letters like "Đồng Hới", Greek, Cyrillic), then Arabic, Hebrew, Georgian,
// Armenian and Ethiopic.
//
// One-off tool; its dependencies aren't part of the app:
//   mkdir -p /tmp/glyph-tools && cd /tmp/glyph-tools && npm i fontnik@0.7.7 @mapbox/glyph-pbf-composite@0.0.3
//   GLYPH_TOOLS=/tmp/glyph-tools FONTS_DIR=/path/to/ttfs node scripts/build-map-glyphs.mjs            # serif
//   GLYPH_TOOLS=/tmp/glyph-tools FONTS_DIR=/path/to/ttfs STACK=mono node scripts/build-map-glyphs.mjs  # mono
//   GLYPH_TOOLS=/tmp/glyph-tools FONTS_DIR=/path/to/ttfs STACK=italic node scripts/build-map-glyphs.mjs  # serif italic
//
// FONTS_DIR holds the .ttf files named below, from github.com/google/fonts (SIL OFL 1.1).
// fontnik can't use a variable font's other weights, so JetBrainsMono-Medium.ttf is a static
// wght=500 instance of ofl/jetbrainsmono/JetBrainsMono[wght].ttf, made with fonttools:
//   pip install fonttools && fonttools varLib.instancer "JetBrainsMono[wght].ttf" wght=500 -o JetBrainsMono-Medium.ttf
// InstrumentSerif-Italic.ttf is ofl/instrumentserif/InstrumentSerif-Italic.ttf as is.

import { createRequire } from "module";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "fs";
import { join, resolve } from "path";

const root = process.cwd();
const toolsDir = process.env.GLYPH_TOOLS;
const fontsDir = process.env.FONTS_DIR;
if (!toolsDir || !fontsDir) {
  console.error("Set GLYPH_TOOLS (with fontnik and @mapbox/glyph-pbf-composite installed) and FONTS_DIR.");
  process.exit(1);
}
const req = createRequire(join(resolve(toolsDir), "noop.js"));
const fontnik = req("fontnik");
const { combine } = req("@mapbox/glyph-pbf-composite");

/** Stack name (what "text-font" asks for) → main font, then fallback. */
const STACKS = {
  "meridian-serif": [
    "InstrumentSerif-Regular.ttf",
    "NotoSerif[wdth,wght].ttf",
    "NotoNaskhArabic[wght].ttf",
    "NotoSerifHebrew[wdth,wght].ttf",
    "NotoSerifGeorgian[wdth,wght].ttf",
    "NotoSerifArmenian[wdth,wght].ttf",
    "NotoSerifEthiopic[wdth,wght].ttf",
  ],
  "meridian-mono": ["JetBrainsMono-Medium.ttf"],
  "meridian-serif-italic": ["InstrumentSerif-Italic.ttf"],
};

/** Ranges (start code points) each stack gets. Stacks not listed use the city-name ranges below. */
const FIXED_RANGES = { "meridian-mono": [0, 256], "meridian-serif-italic": [0, 256] };

/** STACK value → stack name, for the ones that aren't just `meridian-<STACK>`. */
const STACK_NAMES = { italic: "meridian-serif-italic" };

const only = process.env.STACK ? (STACK_NAMES[process.env.STACK] ?? `meridian-${process.env.STACK}`) : "meridian-serif";
if (!STACKS[only]) {
  console.error(`Unknown STACK "${process.env.STACK}"; use serif, mono or italic.`);
  process.exit(1);
}

// Ranges the labels can need: every character in a city name, plus Basic Latin and Latin-1.
const english = readFileSync(join(root, "data/worldcities.csv"), "utf8")
  .split("\n")
  .slice(1)
  .map((l) => l.split(",")[0].replace(/"/g, ""));
const native = Object.values(JSON.parse(readFileSync(join(root, "data/native-names.json"), "utf8")).names);
const LOCAL = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}\u3000-\u303f\uff00-\uffef]/u;
const starts = new Set([0]);
for (const n of [...english, ...native])
  for (const ch of n) if (!LOCAL.test(ch)) starts.add(Math.floor(ch.codePointAt(0) / 256) * 256);
if (native.some((n) => /\p{Script=Arabic}/u.test(n))) {
  // Presentation forms A (U+FB50–FDFF) and B (U+FE70–FEFF), which the RTL plugin shapes into.
  for (let r = 0xfb00; r <= 0xfe00; r += 256) starts.add(r);
}

const range = (font, start) =>
  new Promise((ok, fail) => fontnik.range({ font, start, end: start + 255 }, (e, pbf) => (e ? fail(e) : ok(pbf))));

const outRoot = join(root, "public/fonts");
for (const [stack, files] of Object.entries(STACKS)) {
  if (stack !== only) continue;
  const stackStarts = FIXED_RANGES[stack] ?? [...starts].sort((a, b) => a - b);
  const fonts = files.map((f) => readFileSync(join(fontsDir, f)));
  const dir = join(outRoot, stack);
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  for (const start of stackStarts) {
    // combine() keeps the first font's glyph when both have one, so the fallback only fills gaps.
    const pbfs = await Promise.all(fonts.map((f) => range(f, start)));
    writeFileSync(join(dir, `${start}-${start + 255}.pbf`), combine(pbfs, stack));
  }
  console.log(`${stack}: ${stackStarts.length} ranges`);
}

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { classColor, contrastRatio, frameColors, mix, qualityColor, THEME } from "../shared/colors.js";
import { CLASSES } from "../shared/gamedata.js";

const SURFACES = ["ground", "panel", "panel2"] as const;
/** The bars of styles.css shine on their upper half: where the first line of text stands, a tenth of white lies on them. */
const shining = (bar: string) => mix("#ffffff", bar, 0.1);
const reads = (name: string, text: string, surface: string, least = 4.5) => {
  const ratio = contrastRatio(text, surface);
  assert.ok(ratio >= least, `${name}: ${ratio.toFixed(2)}:1`);
};

test("contrastRatio and mix match known values", () => {
  assert.equal(Math.round(contrastRatio("#000000", "#ffffff") * 100) / 100, 21);
  assert.equal(contrastRatio("#777777", "#777777"), 1);
  assert.equal(mix("#ffffff", "#000000", 0.5), "#808080");
  assert.equal(mix("#ff0000", "#0000ff", 0.1), "#1a00e6");
});

test("text tokens stay readable on every surface", () => {
  for (const text of ["ink", "dim", "gold", "gain", "loss", "warn"] as const) {
    for (const surface of SURFACES) reads(`${text} on ${surface}`, THEME[text], THEME[surface]);
  }
});

test("what lies on a bar, a button or parchment reads too, and the edge of a field shows", () => {
  for (const bar of ["xp", "meter", "skill", "done"] as const) reads(`ink on ${bar}`, THEME.ink, shining(THEME[bar]));
  reads("gold on a button", THEME.gold, THEME.button);
  reads("quill on parchment", THEME.quill, THEME.parchment, 7);
  for (const surface of SURFACES) reads(`bronze on ${surface}`, THEME.bronze, THEME[surface], 3);
});

test("raiders in their class colour and items in their quality colour read on every surface", () => {
  const qualities = ["POOR", "COMMON", "UNCOMMON", "RARE", "EPIC", "LEGENDARY", "ARTIFACT", "HEIRLOOM"] as const;
  const colors = [...Object.keys(CLASSES).map((id) => [`class ${id}`, classColor(Number(id))]), ...qualities.map((q) => [q, qualityColor(q)])];
  assert.equal(new Set(colors.map(([, c]) => c)).size, colors.length - 1, "all different, but priests and common items are both white");
  for (const [name, color] of colors) {
    for (const surface of [...SURFACES, "tooltip"] as const) reads(`${name} on ${surface}`, color, THEME[surface]);
  }
});

test("a raid frame keeps its class's hue, and white reads on its full and its empty part", () => {
  for (const id of Object.keys(CLASSES)) {
    const { full, empty } = frameColors(Number(id));
    reads(`class ${id}, full`, "#ffffff", shining(full));
    reads(`class ${id}, empty`, "#ffffff", empty);
    assert.ok(contrastRatio(full, empty) >= 1.5, `class ${id}: the two parts look alike`);
  }
  assert.equal(new Set(Object.keys(CLASSES).map((id) => frameColors(Number(id)).full)).size, Object.keys(CLASSES).length);
});

test("styles.css tokens match THEME", () => {
  const css = readFileSync(new URL("../web/src/styles.css", import.meta.url), "utf8");
  const found = Object.fromEntries([...css.matchAll(/--color-([a-z0-9-]+):\s*(#[0-9a-f]{6})/gi)].map((m) => [m[1].replace("-", ""), m[2].toLowerCase()]));
  assert.deepEqual(found, THEME);
});

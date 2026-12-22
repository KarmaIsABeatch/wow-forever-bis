import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { classColor, contrastRatio, mix, qualityColor, THEME } from "../shared/colors.js";
import { CLASSES } from "../shared/gamedata.js";

test("contrastRatio and mix match known values", () => {
  assert.equal(Math.round(contrastRatio("#000000", "#ffffff") * 100) / 100, 21);
  assert.equal(contrastRatio("#777777", "#777777"), 1);
  assert.equal(mix("#ffffff", "#000000", 0.5), "#808080");
  assert.equal(mix("#ff0000", "#0000ff", 0.1), "#1a00e6");
});

test("text tokens stay readable on every surface", () => {
  for (const text of ["moonlight", "haze", "moonwell", "moon", "gain", "loss", "warn"] as const) {
    for (const surface of ["night", "panel", "panel2"] as const) {
      const ratio = contrastRatio(THEME[text], THEME[surface]);
      assert.ok(ratio >= 4.5, `${text} on ${surface}: ${ratio.toFixed(2)}:1`);
    }
  }
});

test("raiders in their class colour and items in their quality colour read on every surface", () => {
  const qualities = ["POOR", "COMMON", "UNCOMMON", "RARE", "EPIC", "LEGENDARY", "ARTIFACT", "HEIRLOOM"] as const;
  const colors = [...Object.keys(CLASSES).map((id) => [`class ${id}`, classColor(Number(id))]), ...qualities.map((q) => [q, qualityColor(q)])];
  assert.equal(new Set(colors.map(([, c]) => c)).size, colors.length - 1, "all different, but priests and common items are both white");
  for (const [name, color] of colors) {
    for (const surface of ["night", "panel", "panel2", "tooltip"] as const) {
      const ratio = contrastRatio(color, THEME[surface]);
      assert.ok(ratio >= 4.5, `${name} on ${surface}: ${ratio.toFixed(2)}:1`);
    }
  }
});

test("styles.css tokens match THEME", () => {
  const css = readFileSync(new URL("../web/src/styles.css", import.meta.url), "utf8");
  const found = Object.fromEntries([...css.matchAll(/--color-([a-z0-9-]+):\s*(#[0-9a-f]{6})/gi)].map((m) => [m[1].replace("-", ""), m[2].toLowerCase()]));
  assert.deepEqual(found, THEME);
});

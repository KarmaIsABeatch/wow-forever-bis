import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { contrastRatio, mix, parseColor, THEME, tileBackground } from "../shared/colors.js";

test("contrastRatio and mix match known values", () => {
  assert.equal(Math.round(contrastRatio("#000000", "#ffffff") * 100) / 100, 21);
  assert.equal(contrastRatio("#777777", "#777777"), 1);
  assert.equal(mix("#ffffff", "#000000", 0.5), "#808080");
  assert.equal(mix("#ff0000", "#0000ff", 0.1), "#1a00e6");
});

test("parse tiers stay readable on tiles", () => {
  for (const p of [10, 30, 60, 80, 96, 99, 100]) {
    const ratio = contrastRatio(parseColor(p), tileBackground(p));
    assert.ok(ratio >= 4.5, `parse ${p}: ${ratio.toFixed(2)}:1`);
  }
});

test("text tokens stay readable on every surface", () => {
  for (const text of ["moonlight", "haze", "moonwell", "gain", "loss", "warn"] as const) {
    for (const surface of ["night", "panel", "panel2"] as const) {
      const ratio = contrastRatio(THEME[text], THEME[surface]);
      assert.ok(ratio >= 4.5, `${text} on ${surface}: ${ratio.toFixed(2)}:1`);
    }
  }
});

test("styles.css tokens match THEME", () => {
  const css = readFileSync(new URL("../web/src/styles.css", import.meta.url), "utf8");
  const found = Object.fromEntries([...css.matchAll(/--color-([a-z0-9-]+):\s*(#[0-9a-f]{6})/gi)].map((m) => [m[1].replace("-", ""), m[2].toLowerCase()]));
  assert.deepEqual(found, THEME);
});

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { classColor, COMMON, contrastRatio, frameColors, mix, qualityColor, THEMES } from "../shared/colors.js";
import { CLASSES } from "../shared/gamedata.js";

const css = readFileSync(new URL("../web/src/theme.css", import.meta.url), "utf8");
/** What a set of theme.css says, from its selector to the closing brace. */
const block = (selector: string) => css.slice(css.indexOf(`${selector} {`)).split("\n}")[0];
const FACTIONS = Object.entries(THEMES);
const QUALITIES = ["POOR", "COMMON", "UNCOMMON", "RARE", "EPIC", "LEGENDARY", "ARTIFACT", "HEIRLOOM"] as const;
const classes = Object.keys(CLASSES).map((id) => [`class ${id}`, classColor(Number(id))] as const);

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

test("theme.css and shared/colors.ts name the same colours", () => {
  const found = (selector: string) =>
    Object.fromEntries([...block(selector).matchAll(/^\s+--([a-z0-9-]+): (#[0-9a-f]{6});/gm)].map((m) => [m[1].replace(/-(\w)/g, (_, c: string) => c.toUpperCase()), m[2]]));
  for (const [faction, theme] of FACTIONS) assert.deepEqual(found(`[data-faction="${faction}"]`), theme);
  assert.deepEqual(found(":root"), COMMON);
});

test("both factions set the same names, so no page is left half dressed", () => {
  const names = (faction: string) => [...block(`[data-faction="${faction}"]`).matchAll(/^\s+(--[a-z0-9-]+):/gm)].map((m) => m[1]);
  assert.deepEqual(names("horde"), names("alliance"));
});

test("the owner's colours are the ones worn", () => {
  const { alliance, horde } = THEMES;
  assert.deepEqual([horde.ground, horde.banner, horde.ink, horde.trim], ["#231512", "#8e1b1b", "#eadcc3", "#c9a66b"]);
  assert.deepEqual([alliance.ground, alliance.banner, alliance.ink, alliance.trim], ["#14203a", "#1d4c9a", "#eef1f6", "#e3bc5a"]);
  assert.deepEqual([COMMON.item, qualityColor("RARE"), qualityColor("EPIC")], ["#1c1b1a", "#3d95f5", "#bc6bf5"]);
});

test("texts read on every surface of their faction", () => {
  for (const [faction, theme] of FACTIONS) {
    for (const surface of ["ground", "panel", "panel2"] as const) {
      for (const text of ["ink", "dim", "trim"] as const) reads(`${faction}: ${text} on ${surface}`, theme[text], theme[surface]);
      for (const text of ["star", "gain", "loss", "warn"] as const) reads(`${faction}: ${text} on ${surface}`, COMMON[text], theme[surface]);
    }
    for (const cloth of ["banner", "bannerLit"] as const) reads(`${faction}: ink on ${cloth}`, theme.ink, theme[cloth]);
    // The menu lies on the beam: on its lightest stone or grain too
    for (const [, hex] of block(`[data-faction="${faction}"]`).match(/--beam: .*/)![0].matchAll(/%23([0-9a-f]{6})/g)) {
      for (const text of ["ink", "trim"] as const) reads(`${faction}: ${text} on the beam's #${hex}`, theme[text], `#${hex}`);
    }
  }
});

test("texts, raiders and items read on the neutral dark that items lie on", () => {
  const texts = (["itemInk", "itemDim", "star", "gain", "loss", "warn"] as const).map((k) => [k, COMMON[k]] as const);
  for (const [name, color] of [...texts, ...classes, ...QUALITIES.map((q) => [q, qualityColor(q)] as const)]) {
    for (const surface of ["item", "item2"] as const) reads(`${name} on ${surface}`, color, COMMON[surface]);
  }
});

test("raiders in their class colour read on the page and its panels", () => {
  for (const [faction, theme] of FACTIONS) {
    for (const [name, color] of classes) for (const surface of ["ground", "panel"] as const) reads(`${faction}: ${name} on ${surface}`, color, theme[surface]);
  }
});

test("no two classes and no two qualities look alike", () => {
  assert.equal(new Set(classes.map(([, c]) => c)).size, classes.length);
  assert.equal(new Set(QUALITIES.map(qualityColor)).size, QUALITIES.length);
});

test("the edge of a button, a field and a slot shows", () => {
  for (const [faction, theme] of FACTIONS) reads(`${faction}: edge on the page`, theme.edgeColor, theme.ground, 3);
});

test("a raid frame keeps its class's hue, and white reads on its full and its empty part", () => {
  for (const id of Object.keys(CLASSES)) {
    const { full, empty } = frameColors(Number(id));
    reads(`class ${id}, full`, "#ffffff", full);
    reads(`class ${id}, empty`, "#ffffff", empty);
    assert.ok(contrastRatio(full, empty) >= 1.5, `class ${id}: the two parts look alike`);
  }
  assert.equal(new Set(Object.keys(CLASSES).map((id) => frameColors(Number(id)).full)).size, Object.keys(CLASSES).length);
});

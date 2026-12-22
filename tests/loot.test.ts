import { test } from "node:test";
import assert from "node:assert/strict";
import { completeTokens, mergeLoot, type LootOverlay } from "../sync/loot.js";
import type { LootConfig } from "../sync/atlasloot.js";

const l = (s: string) => ({ en: s, fr: s });
const base: LootConfig = {
  raids: [{ id: "r", name: l("Raid"), size: 20, bosses: [{ id: "a", name: l("A"), items: [1, 2] }, { id: "b", name: l("B"), items: [3] }, { id: "z", name: l("Z"), items: [] }] }],
  tokens: { "100": { "1": [11] } },
  items: { "1": { name: "Old Helm", slot: "Head, Plate", quality: 4 } },
};

test("the overlay adds bosses, items and names, and sets the order", () => {
  const overlay: LootOverlay = {
    raids: [{ id: "r", bosses: [{ id: "c", name: { en: "C", fr: "Cé" }, items: [9] }, { id: "b" }, { id: "a", items: [4], removeItems: [2] }] }],
    items: { "9": { name: "New Helm", slot: "Head, Plate" }, "4": { name: "Old Sword", slot: "One-Hand, Sword", quality: 3 } },
  };
  const { raids, items } = mergeLoot(base, overlay);
  assert.deepEqual(raids[0].bosses.map((b) => b.id), ["c", "b", "a", "z"]);
  assert.deepEqual(raids[0].bosses[2].items, [1, 4]);
  assert.equal(raids[0].bosses[0].name.fr, "Cé");
  assert.deepEqual(items!["9"], { name: "New Helm", slot: "Head, Plate", quality: 4 });
  assert.equal(items!["4"].quality, 3);
  assert.equal(items!["1"].name, "Old Helm");
  assert.deepEqual(base.raids[0].bosses[0].items, [1, 2], "the imported lists are left alone");
});

test("overlay tokens accept one id or a list", () => {
  const { tokens } = mergeLoot(base, { raids: [], tokens: { "200": { "1": 21, "2": [22, 23] } } });
  assert.deepEqual(tokens["200"], { "1": [21], "2": [22, 23] });
  assert.deepEqual(tokens["100"], { "1": [11] });
});

test("tokens learn the pieces seen in the game, by set name and slot", () => {
  const items = { "279034": { name: "Corrupted Gloves of the Warden", slot: "Tier Token", quality: 4 } };
  const out = completeTokens({ "279034": { "8": [280451] } }, items, [
    { id: 280893, name: "Wildstalker's Gloves", inventoryType: "HAND", itemLevel: 70 },
    { id: 280451, name: "Manaflare Gloves", inventoryType: "HAND", itemLevel: 70 },
    { id: 280895, name: "Wildstalker's Leggings", inventoryType: "LEGS", itemLevel: 72 },
    { id: 273900, name: "Wildstalker's Grips", inventoryType: "HAND", itemLevel: 60 }, // the dungeon version
    { id: 280875, name: "Grimstitch Gloves", inventoryType: "HAND", itemLevel: 70 }, // another token's class
  ]);
  assert.deepEqual(out["279034"], { "3": [280893], "8": [280451] });
});

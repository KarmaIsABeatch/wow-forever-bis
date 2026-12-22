import { test } from "node:test";
import assert from "node:assert/strict";
import { addStubs } from "../sync/stubs.js";
import { catalog, item, NOW } from "./fixtures.js";

const logItem = (name: string, inventoryType = "HEAD") => ({ name, quality: "EPIC" as const, inventoryType, itemLevel: 66 });

test("an item no API describes still gets a name and a slot", () => {
  const known = item(10, "HEAD", { stats: { STRENGTH: 9 }, itemLevel: undefined });
  const items = catalog(known);
  const errors: string[] = [];
  addStubs(items, {
    loot: { raids: [], tokens: {}, items: { "20": { name: "Boss Helm", slot: "Head, Plate", quality: 4 } } },
    topGear: { specs: {}, items: { "10": logItem("Item 10"), "30": logItem("Logs Helm"), "31": logItem("Rarely worn") } },
    fromLogs: new Set([10, 30]),
    guides: { "warrior-arms": { file: "a.json", slots: { weapons: [40] }, names: { "40": "Guide Axe" } } },
    manualItems: [],
  }, NOW, errors);
  assert.deepEqual([...items.values()].map((i) => [i.id, i.name.en, i.inventoryType, i.statsUnknown ?? false]), [
    [10, "Item 10", "HEAD", false], [30, "Logs Helm", "HEAD", true], [20, "Boss Helm", "HEAD", true], [40, "Guide Axe", "TWOHWEAPON", true],
  ]);
  assert.equal(items.get(10)!.itemLevel, 66, "the logs know levels Blizzard's gear answers lack");
  assert.deepEqual(errors, []);
});

test("what an officer typed in beats a name-only record, never real stats", () => {
  const items = catalog(item(10, "HEAD", { stats: { STRENGTH: 9 } }), item(20, "HEAD", { origin: "logs", statsUnknown: true, icon: "i.jpg" }));
  addStubs(items, {
    loot: { raids: [], tokens: {}, items: { "20": { name: "Boss Helm", slot: "Head, Plate", quality: 4 } } },
    topGear: { specs: {}, items: {} }, fromLogs: new Set(), guides: {},
    manualItems: [{ id: 10, stats: { STRENGTH: 1 } }, { id: 20, inventoryType: "HEAD", stats: { STRENGTH: 12 } }],
  }, NOW, []);
  assert.deepEqual(items.get(10)!.stats, { STRENGTH: 9 });
  assert.deepEqual([items.get(20)!.origin, items.get(20)!.stats, items.get(20)!.icon], ["manual", { STRENGTH: 12 }, "i.jpg"]);
});

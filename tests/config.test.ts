/** Reads the real config: every spec has a complete BiS list, and every item on it can be named and found. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { mergeLoot, TIER_SETS, tokenGroup, type LootOverlay } from "../sync/loot.js";
import { allLists, readGuides } from "../sync/guides.js";
import type { LootConfig } from "../sync/atlasloot.js";
import { canEquip } from "../shared/gamedata.js";
import type { CatalogItem, ItemSource, SlotGroup, WeightsFile } from "../shared/types.js";

const ROOT = path.resolve(import.meta.dirname, "..");
const json = <T>(f: string) => JSON.parse(readFileSync(path.join(ROOT, f), "utf8")) as T;
const weights = json<WeightsFile>("config/stat-weights.json");
const loot = mergeLoot(json<LootConfig>("config/loot-atlasloot.json"), json<LootOverlay>("config/loot.json"));
const sources = json<{ items: Record<string, ItemSource> }>("config/item-sources.json").items;
const catalog = new Map(json<CatalogItem[]>("data/catalog.json").map((i) => [i.id, i]));
const errors: string[] = [];
const guides = await readGuides(path.join(ROOT, "config/bis"), errors);

const COUNT: Record<SlotGroup, [min: number, max: number]> = {
  head: [1, 1], neck: [1, 1], shoulder: [1, 1], back: [1, 1], chest: [1, 1], wrist: [1, 1], hands: [1, 1], waist: [1, 1], legs: [1, 1], feet: [1, 1],
  finger: [2, 2], trinket: [2, 2], weapons: [1, 2], ranged: [1, 1],
};
const bossItems = loot.raids.flatMap((r) => r.bosses.flatMap((b) => b.items));
const pieces = new Set(Object.values(loot.tokens).flatMap((m) => Object.values(m).flat()));

test("every spec has a BiS list from a guide", () => {
  assert.deepEqual(errors, []);
  assert.deepEqual(Object.keys(guides).sort(), Object.keys(weights.specs).sort());
  for (const [spec, g] of Object.entries(guides)) {
    assert.match(g.source?.url ?? "", /^https:\/\/www\.icy-veins\.com\/wow-forever\/[a-z0-9-]+$/, spec);
    assert.match(g.source?.updated ?? "", /^20\d\d-\d\d-\d\d$/, spec);
  }
});

test("each class can equip what its guides list", () => {
  const wrong = Object.entries(guides).flatMap(([spec, g]) =>
    allLists(g).flatMap((l) => Object.values(l.slots).flat()).map((id) => catalog.get(id))
      .filter((i) => i && !i.statsUnknown && !canEquip(weights.specs[spec].classId, i)).map((i) => `${spec}: ${i!.name.en}`));
  assert.deepEqual([...new Set(wrong)], []);
});

test("every list fills its slots", () => {
  for (const [spec, g] of Object.entries(guides))
    for (const list of allLists(g))
      for (const [slot, [min, max]] of Object.entries(COUNT) as [SlotGroup, [number, number]][]) {
        const ids = list.slots[slot] ?? [];
        assert.ok(ids.length >= min && ids.length <= max && new Set(ids).size === ids.length, `${spec} ${list.name.en} ${slot}: ${ids}`);
      }
});

test("every BiS item has a name and says where it comes from", () => {
  const missing = new Set<string>();
  for (const [spec, g] of Object.entries(guides))
    for (const list of allLists(g))
      for (const id of Object.values(list.slots).flat() as number[]) {
        if (!g.names?.[id]) missing.add(`${spec}: no name for ${id}`);
        if (!bossItems.includes(id) && !pieces.has(id) && !sources[id]) missing.add(`${spec}: no source for ${id} ${g.names?.[id]}`);
      }
  assert.deepEqual([...missing], []);
});

test("every number on a BiS list is the item the guide names", () => {
  const wrong = Object.entries(guides).flatMap(([spec, g]) => Object.entries(g.names ?? {}).flatMap(([id, name]) => {
    const known = catalog.get(Number(id));
    return known && known.origin !== "guide" && known.name.en !== name ? [`${spec}: ${id} is "${known.name.en}", not "${name}"`] : [];
  }));
  assert.deepEqual(wrong, []);
});

test("every new raid item has a name and a slot the site understands", () => {
  const known = (id: number) => catalog.has(id) || !!loot.items?.[id];
  assert.deepEqual(bossItems.filter((id) => !known(id)), []);
});

test("tier tokens: 18 of them, each for its three classes", () => {
  const tokens = bossItems.filter((id) => loot.items?.[id]?.slot === "Tier Token");
  assert.equal(new Set(tokens).size, 18);
  for (const id of tokens) {
    const group = tokenGroup(loot.items![id].name);
    assert.ok(group, loot.items![id].name);
    for (const cls of Object.keys(loot.tokens[id] ?? {})) assert.ok(group.classes.includes(Number(cls)), `${loot.items![id].name}: class ${cls}`);
  }
});

test("a tier piece on a BiS list can be had from a token of the right class", () => {
  for (const [spec, g] of Object.entries(guides)) {
    const cls = weights.specs[spec].classId;
    for (const list of allLists(g))
      for (const id of Object.values(list.slots).flat() as number[])
        if (TIER_SETS[cls].test(g.names![id])) assert.ok(Object.values(loot.tokens).some((m) => m[cls]?.includes(id)), `${spec}: ${id} ${g.names![id]}`);
  }
});

test("no raid item is on two bosses, unless they share it", () => {
  const shared = new Set([278971]); // Gloves of Distant Self: the last three bosses of Barrow Deeps
  const twice = bossItems.filter((id, i) => bossItems.indexOf(id) !== i && !shared.has(id));
  assert.deepEqual(twice, []);
});

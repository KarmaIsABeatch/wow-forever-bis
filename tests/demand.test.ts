import { test } from "node:test";
import assert from "node:assert/strict";
import { bossDemand, mostWanted, raidBis, rankedByLevel, sortLoot, statsMissing, targetsFor } from "../shared/demand.js";
import type { Candidate, DemandFile, Item, LootRaid, UpgradeEntry } from "../shared/types.js";

const l = (s: string) => ({ en: s, fr: s });
const LOOT: LootRaid[] = [{
  id: "raid", name: l("Raid"), size: 20,
  bosses: [
    { id: "first", name: l("First"), items: [{ itemId: 1 }, { itemId: 2 }] },
    { id: "second", name: l("Second"), items: [{ itemId: 3 }, { itemId: 9, tokenFor: { "1": [4], "8": [5] } }] },
    { id: "third", name: l("Third"), items: [] },
  ],
}];
const want = (c: number, bis: boolean, extra: Partial<Candidate> = {}): Candidate => ({ c, bis, gain: 1, replaces: [], ...extra });
const DEMAND: DemandFile = {
  "1": { want: [want(1, true), want(2, true), want(3, false)], worn: [] },
  "2": { want: [want(1, true)], worn: [] },
  "3": { want: [want(3, false)], worn: [] },
  "4": { want: [want(1, true)], worn: [] },
  "5": { want: [want(2, true)], worn: [] },
  "9": { want: [want(1, true, { piece: 4 }), want(2, true, { piece: 5 })], worn: [] },
  "7": { want: [want(1, true)], worn: [] },
};

test("each boss counts the BiS pieces it holds for us, and for how many raiders", () => {
  assert.deepEqual(bossDemand(LOOT, DEMAND), [
    { raid: "raid", boss: "first", bis: 3, raiders: 2 },
    { raid: "raid", boss: "second", bis: 2, raiders: 2 },
    { raid: "raid", boss: "third", bis: 0, raiders: 0 },
  ]);
});

test("a raid counts an item once, whichever of its bosses drop it", () => {
  const shared: LootRaid = { ...LOOT[0], bosses: [...LOOT[0].bosses, { id: "fourth", name: l("Fourth"), items: [{ itemId: 1 }] }] };
  assert.equal(raidBis(LOOT[0], DEMAND), 5);
  assert.equal(raidBis(shared, DEMAND), 5);
});

test("a boss's loot: wanted, stats not known yet, no gain for anyone", () => {
  const item = (id: number, extra: Partial<Item> = {}) => [String(id), { id, ...extra } as Item] as const;
  const items = Object.fromEntries([
    item(1), item(2), item(3), item(20, { statsUnknown: true }), item(21), item(22, { spellPowerUnknown: true }), item(23), item(24), item(25, { statsUnknown: true }), item(26, { statsUnknown: true }),
  ]);
  const entries = [21, 3, 20, 2, 22, 1].map((itemId) => ({ itemId }));
  const tokens = [{ itemId: 23, tokenFor: { "1": [21, 25] } }, { itemId: 24, tokenFor: { "1": [21] } }];
  assert.deepEqual(sortLoot([...entries, ...tokens], DEMAND, items), { wanted: [1, 2, 3], unknown: [20, 22, 23], nobody: [21, 24] });
  assert.deepEqual(sortLoot([{ itemId: 26 }], { "26": { want: [want(1, true, { gain: null })], worn: [] } }, items).wanted, [26], "on a BiS list: we know who wants it");
});

test("an item, or a token by one of its pieces, whose stats aren't all known", () => {
  const items = Object.fromEntries([{ id: 1 }, { id: 2, statsUnknown: true }, { id: 3, spellPowerUnknown: true }].map((i) => [String(i.id), i as Item]));
  assert.deepEqual([{ itemId: 1 }, { itemId: 2 }, { itemId: 3 }, { itemId: 99 }].map((e) => statsMissing(e, items)), [false, true, true, true]);
  assert.deepEqual([[1], [1, 2]].map((ids) => statsMissing({ itemId: 1, tokenFor: { "1": ids } }, items)), [false, true]);
});

test("gains nobody can tell are ranked by item level, except an off hand that waits for a one-hander", () => {
  const items = Object.fromEntries([{ id: 1, inventoryType: "HEAD" }, { id: 2, inventoryType: "SHIELD" }, { id: 3, inventoryType: "SHIELD", statsUnknown: true }].map((i) => [String(i.id), i as Item]));
  const no = (extra: Partial<Candidate> = {}) => want(1, true, { gain: null, ...extra });
  assert.equal(rankedByLevel(1, [want(1, true), want(2, false)], items), false);
  assert.equal(rankedByLevel(1, [want(1, true), no({ replaces: [7] })], items), true);
  assert.equal(rankedByLevel(2, [no()], items), false, "they hold a two-hander");
  assert.equal(rankedByLevel(2, [no({ replaces: [7] })], items), true, "what they wear can't be compared");
  assert.equal(rankedByLevel(3, [no()], items), true, "stats unknown");
  assert.equal(rankedByLevel(9, [no({ piece: 2 })], items), false, "a token goes by the piece they take");
});

test("most wanted: items by how many lack them, a token counted once and not again as its pieces", () => {
  assert.deepEqual(mostWanted(LOOT, DEMAND, 3), [{ itemId: 1, count: 2 }, { itemId: 9, count: 2 }, { itemId: 2, count: 1 }]);
});

test("bosses worth the trip for one raider: most BiS first, then upgrades, each item once per boss", () => {
  const raid = (boss: string) => ({ type: "raid" as const, raid: "raid", boss });
  const item = (id: number, ...sources: Item["sources"] & object) => [String(id), { id, sources } as unknown as Item] as const;
  const items = Object.fromEntries([item(1, raid("first")), item(2, raid("first")), item(3, raid("second")), item(4, raid("second")), item(5, { type: "crafted" }), item(6, raid("first"), raid("second")), item(8, { type: "raid", raid: "raid" })]);
  const wish = (itemId: number, isBis: boolean): UpgradeEntry => ({ itemId, isBis, slot: "head", gain: 1, replaces: [] });
  assert.deepEqual(targetsFor([wish(4, true), wish(1, true), wish(6, true), wish(3, false), wish(2, false), wish(5, true), wish(8, true)], items), [
    { raid: "raid", boss: "second", bis: [4, 6], upgrades: [3] },
    { raid: "raid", boss: "first", bis: [1, 6], upgrades: [2] },
  ]);
});

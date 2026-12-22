import { test } from "node:test";
import assert from "node:assert/strict";
import { bossDemand, mostWanted, targetsFor } from "../shared/demand.js";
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

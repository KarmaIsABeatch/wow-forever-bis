import { test } from "node:test";
import assert from "node:assert/strict";
import { listedBy, slotStatus, topShares } from "../shared/lists.js";
import type { BisFile, RosterEntry, TopGearFile } from "../shared/types.js";

const l = (s: string) => ({ en: s, fr: s });
const BIS: BisFile = {
  "warrior-protection": {
    classId: 1, name: l("Protection"), role: "tank",
    lists: [{ name: l("Balanced"), slots: [{ slot: "head", itemId: 1 }, { slot: "finger_1", itemId: 2 }] }, { name: l("Threat"), slots: [{ slot: "head", itemId: 3 }, { slot: "finger_1", itemId: 2 }] }],
  },
  "mage-fire": { classId: 8, name: l("Fire"), role: "dps", lists: [{ name: l("Full raid"), slots: [{ slot: "finger_2", itemId: 2 }] }] },
  "mage-frost": { classId: 8, name: l("Frost"), role: "dps", lists: [] },
};

test("which specs list an item; a second list is named, the main one goes without saying", () => {
  assert.deepEqual(listedBy(2, BIS), [{ spec: "warrior-protection" }, { spec: "mage-fire" }]);
  assert.deepEqual(listedBy(3, BIS), [{ spec: "warrior-protection", list: l("Threat") }]);
  assert.deepEqual(listedBy(9, BIS), []);
});

test("which specs' top players wear an item, biggest share first", () => {
  const spec = (players: number, slots: TopGearFile["specs"][string]["slots"]) => ({ players, encounters: [], fetchedAt: "", slots });
  const top: TopGearFile = {
    generatedAt: "", source: { name: "", url: "" },
    specs: { "mage-fire": spec(100, { finger: [{ id: 2, n: 30 }] }), "mage-frost": spec(50, { finger: [{ id: 2, n: 40 }, { id: 1, n: 3 }] }), "warrior-arms": spec(80, { head: [{ id: 1, n: 80 }] }) },
  };
  assert.deepEqual(topShares(2, top), [{ spec: "mage-frost", share: 80 }, { spec: "mage-fire", share: 30 }]);
  assert.deepEqual(topShares(7, top), []);
});

test("how many of our raiders of a spec wear a piece of its list", () => {
  const raider = (id: number, specKey: string) => ({ id, specKey }) as RosterEntry;
  const roster = [raider(1, "mage-fire"), raider(2, "mage-fire"), raider(3, "mage-frost")];
  assert.deepEqual(slotStatus(2, "mage-fire", roster, { "2": { want: [], worn: [2, 3] } }), { worn: [2], missing: [1] });
  assert.deepEqual(slotStatus(5, "mage-fire", roster, {}), { worn: [], missing: [1, 2] });
});

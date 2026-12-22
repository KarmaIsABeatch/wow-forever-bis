import { test } from "node:test";
import assert from "node:assert/strict";
import { statDiff, topFor } from "../shared/compare.js";
import type { TopGearSpec } from "../shared/types.js";
import { item } from "./fixtures.js";

test("what a swap changes: gains first, then losses, equal stats left out", () => {
  const worn = item(1, "MAINHAND", { stats: { STAMINA: 10, STRENGTH: 12, SPIRIT: 4 }, armor: 100, weapon: { min: 1, max: 2, speed: 2, dps: 40.5 } });
  const other = item(2, "MAINHAND", { stats: { STAMINA: 10, STRENGTH: 20, HIT_RATING: 10 }, armor: 90, weapon: { min: 1, max: 2, speed: 2, dps: 45 } });
  assert.deepEqual(statDiff([worn], other), [
    { stat: "HIT_RATING", diff: 10 }, { stat: "STRENGTH", diff: 8 }, { stat: "WEAPON_DPS", diff: 4.5 },
    { stat: "SPIRIT", diff: -4 }, { stat: "ARMOR", diff: -10 },
  ]);
});

test("an empty slot loses nothing; a two-hander costs both weapons", () => {
  const axe = item(3, "TWOHWEAPON", { stats: { STRENGTH: 30 } });
  assert.deepEqual(statDiff([], axe), [{ stat: "STRENGTH", diff: 30 }]);
  assert.deepEqual(statDiff([item(4, "WEAPON", { stats: { STRENGTH: 12 } }), item(5, "SHIELD", { stats: { STAMINA: 9 }, armor: 2000 })], axe), [
    { stat: "STRENGTH", diff: 18 }, { stat: "STAMINA", diff: -9 }, { stat: "ARMOR", diff: -2000 },
  ]);
});

test("unknown stats on either side: no comparison", () => {
  assert.equal(statDiff([item(1, "HEAD", { stats: { STRENGTH: 1 } })], item(2, "HEAD", { statsUnknown: true })), null);
  assert.equal(statDiff([item(1, "HEAD", { statsUnknown: true })], item(2, "HEAD", { stats: { STRENGTH: 1 } })), null);
});

test("top players' pieces for a slot, as shares; each hand gets what it can hold", () => {
  const top: TopGearSpec = {
    players: 200, encounters: [1], fetchedAt: "",
    slots: { finger: [{ id: 1, n: 150 }, { id: 2, n: 21 }], weapons: [{ id: 3, n: 100 }, { id: 4, n: 80 }, { id: 5, n: 40 }, { id: 6, n: 20 }] },
  };
  const items = { 1: item(1, "FINGER"), 2: item(2, "FINGER"), 3: item(3, "TWOHWEAPON"), 4: item(4, "SHIELD"), 5: item(5, "WEAPON"), 6: item(6, "WEAPONMAINHAND") };
  const ids = (slot: Parameters<typeof topFor>[0]) => topFor(slot, top, items).map((x) => x.id);
  assert.deepEqual(topFor("finger_2", top, items), [{ id: 1, share: 75 }, { id: 2, share: 11 }]);
  assert.deepEqual(ids("main_hand"), [3, 5, 6]);
  assert.deepEqual(ids("off_hand"), [4, 5]);
  assert.deepEqual(ids("head"), []);
  assert.deepEqual(topFor("head", undefined, items), []);
});

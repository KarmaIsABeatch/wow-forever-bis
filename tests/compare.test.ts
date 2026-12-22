import { test } from "node:test";
import assert from "node:assert/strict";
import { othersFor, statDiff, topFor } from "../shared/compare.js";
import type { EquipSlot, SlotGroup, TopGearSpec, UpgradeEntry } from "../shared/types.js";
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

test("a slot shows what would take the place of what it holds, not what replaces the other ring or hand", () => {
  const items = Object.fromEntries([
    ...[1, 2, 10, 11, 12, 13].map((id) => item(id, "FINGER")), item(3, "WEAPON"), item(4, "SHIELD"), item(14, "TWOHWEAPON"), item(15, "WEAPON"), item(16, "SHIELD"), item(17, "HEAD"), item(18, "TRINKET"),
  ].map((i) => [i.id, i]));
  const wish = (itemId: number, slot: SlotGroup, ...replaces: number[]): UpgradeEntry => ({ itemId, slot, gain: 1, replaces, isBis: false });
  const wishlist = [wish(10, "finger", 2), wish(11, "finger", 1), wish(12, "finger", 2), wish(14, "weapons", 3, 4), wish(15, "weapons", 3), wish(16, "weapons", 4), wish(17, "head"), wish(18, "trinket")];
  const gear = (Object.entries({ finger_1: 1, finger_2: 2, main_hand: 3, off_hand: 4, trinket_1: 5 }) as [EquipSlot, number][]).map(([slot, itemId]) => ({ slot, itemId }));
  const ids = (slot: EquipSlot, target?: number) => othersFor(slot, { gear, wishlist }, items, target).map((w) => w.itemId);
  assert.deepEqual(ids("finger_1"), [11]);
  assert.deepEqual(ids("finger_2"), [10, 12]);
  assert.deepEqual(ids("finger_2", 10), [12], "the BiS piece has its own place");
  assert.deepEqual(ids("main_hand"), [14, 15]);
  assert.deepEqual(ids("off_hand"), [16]);
  assert.deepEqual([ids("head"), ids("trinket_1"), ids("trinket_2")], [[17], [], [18]], "an empty slot takes what replaces nothing");
});

test("a worn weapon without its spell power: no comparison either", () => {
  assert.equal(statDiff([item(1, "WEAPON", { stats: { INTELLECT: 1 }, spellPowerUnknown: true })], item(2, "WEAPON", { stats: { SPELL_POWER: 98 } })), null);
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

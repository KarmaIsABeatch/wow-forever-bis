import { test } from "node:test";
import assert from "node:assert/strict";
import { effectLines } from "../sync/catalog.js";
import { item } from "./fixtures.js";

const lines = (...en: string[]) => en.map((s) => ({ en: s, fr: s }));
const kept = (stats: Record<string, number>, ...en: string[]) => effectLines(item(1, "HEAD", { stats, spells: lines(...en) })).map((l) => l.en);

test("effect lines that only repeat the stats are dropped, real effects stay", () => {
  assert.deepEqual(kept({ HIT_RATING: 11, SPELL_POWER: 98 },
    "Equip: Improves your chance to hit by 1.1%.",
    "Equip: Increases damage and healing done by magical spells and effects by up to 98.",
    "Use: Restores 200 mana. (3 Min Cooldown)",
    "Chance on hit: Sends a shadowy bolt at the enemy causing 110 to 140 Shadow damage.",
  ), ["Use: Restores 200 mana. (3 Min Cooldown)", "Chance on hit: Sends a shadowy bolt at the enemy causing 110 to 140 Shadow damage."]);
  assert.deepEqual(kept({ SPELL_HEALING_DONE: 40, SPELL_DAMAGE_DONE: 13, HASTE_RATING: 20 },
    "Equip: Increases healing done by up to 40 and damage done by up to 13 for all magical spells and effects.",
    "Equip: Increases your attack speed and casting speed by 2.0%."), []);
  assert.deepEqual(kept({ ATTACK_POWER_VS_UNDEAD: 51, HEALTH_REGEN: 9, SPELL_PENETRATION: 5 },
    "Equip: +51 Attack Power against Undead.", "Equip: Restores 9 Health per 5 sec.", "Equip: Your spells pierce 5 Magical Resistance."), []);
});

test("a stat line the stats list doesn't have, or one that says more, stays", () => {
  assert.deepEqual(kept({}, "Equip: Increases damage done to Undead by magical spells and effects by up to 46.  Allows the acquisition of Scourgestones."),
    ["Equip: Increases damage done to Undead by magical spells and effects by up to 46.  Allows the acquisition of Scourgestones."]);
  assert.deepEqual(kept({}, "Equip: +51 Attack Power against Undead."), ["Equip: +51 Attack Power against Undead."]);
  assert.deepEqual(kept({ HIT_RATING: 10 }, "Equip: Improves your chance to hit by 1%. Also glows in the dark."), ["Equip: Improves your chance to hit by 1%. Also glows in the dark."]);
});

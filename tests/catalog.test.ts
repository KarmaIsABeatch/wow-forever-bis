import { test } from "node:test";
import assert from "node:assert/strict";
import { completeWorn, effectLines, itemFromPayload, parseEquipText } from "../sync/catalog.js";
import { readAddonExport } from "../sync/addon-import.js";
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

// ---- Spell power on weapons: Blizzard's answers leave it out, the in-game export has it ----------------

const STAFF = { itemClass: 2, itemSubclass: 10, stats: { INTELLECT: 32, CRIT_RATING: 21, BONUS_STAT_SPELL_DAMAGE_VS_DEMON: 26 } };

test("a worn weapon takes the stats Blizzard leaves out from the in-game export", () => {
  const exported = item(1, "TWOHWEAPON", { origin: "addon", itemLevel: 70, classes: [5], stats: { INTELLECT: 32, CRIT_RATING: 21, SPELL_HEALING_DONE: 184, SPELL_DAMAGE_DONE: 61, SPELL_DAMAGE_VS_DEMON: 26 } });
  const worn = completeWorn(item(1, "TWOHWEAPON", { ...STAFF, itemLevel: undefined }), exported);
  assert.deepEqual(worn.stats, { INTELLECT: 32, CRIT_RATING: 21, BONUS_STAT_SPELL_DAMAGE_VS_DEMON: 26, SPELL_HEALING_DONE: 184, SPELL_DAMAGE_DONE: 61 }, "each stat once");
  assert.deepEqual([worn.itemLevel, worn.classes, worn.spellPowerUnknown, worn.origin], [70, [5], undefined, "equipment"]);
});

test("without the export, a caster weapon says that its spell power is unknown", () => {
  assert.equal(completeWorn(item(1, "TWOHWEAPON", STAFF), undefined).spellPowerUnknown, true);
  assert.equal(completeWorn(item(2, "WEAPON", { itemClass: 2, stats: { STAMINA: 10, SPIRIT: 10 } }), undefined).spellPowerUnknown, true);
  assert.equal(completeWorn(item(3, "WEAPON", { itemClass: 2, stats: {} }), undefined).spellPowerUnknown, undefined, "a weapon without caster stats is just a weapon");
  assert.equal(completeWorn(item(4, "TWOHWEAPON", { itemClass: 2, stats: { INTELLECT: 24, AGILITY: 25 } }), undefined).spellPowerUnknown, undefined);
  assert.equal(completeWorn(item(5, "RANGEDRIGHT", { itemClass: 2, itemSubclass: 19, stats: { INTELLECT: 5 } }), undefined).spellPowerUnknown, undefined, "Blizzard does list it on wands");
  assert.equal(completeWorn(item(6, "HOLDABLE", { stats: { INTELLECT: 5 } }), undefined).spellPowerUnknown, undefined);
  // The export came later: the mark goes away
  const marked = item(1, "TWOHWEAPON", { ...STAFF, spellPowerUnknown: true });
  assert.equal("spellPowerUnknown" in completeWorn(marked, item(1, "TWOHWEAPON", { stats: {} })), false);
});

test("an effect line gives its general bonus, not the one with a condition", () => {
  assert.deepEqual(parseEquipText(["Equip: Increases spell damage and healing by up to 18. Grants an additional 18 spell damage against Demons."]), { SPELL_POWER: 18 });
  assert.deepEqual(parseEquipText(["Equip: Increases healing done by up to 184 and damage done by up to 61 for all magical spells and effects."]), { SPELL_HEALING_DONE: 184, SPELL_DAMAGE_DONE: 61 });
  assert.deepEqual(parseEquipText(["Equip: Increases healing done by up to 18 and damage done by up to 6 for all magical spells and effects while in Snowy areas."]), {});
  assert.deepEqual(parseEquipText(["Equip: +78 Attack Power against Undead.  Allows the acquisition of Scourgestones on behalf of the Argent Dawn."]), {});
  assert.deepEqual(parseEquipText(["Equip: +14 Attack Power. This effect is tripled in Forest and Grassland areas."]), { ATTACK_POWER: 14 });
});

test("a line whose stat was read stays when it says more", () => {
  const seal = itemFromPayload({ item: { id: 7 }, inventory_type: { type: "TRINKET" }, spells: [{ description: "Equip: Increases spell damage and healing by up to 18. Grants an additional 18 spell damage against Demons." }] }, "equipment");
  assert.deepEqual(seal.stats, { SPELL_POWER: 18 });
  assert.equal(effectLines(seal).length, 1);
});

test("the in-game export: stats, level and type, and an item it says nothing about has unknown stats", () => {
  const lua = `MinuitBisExportDB = { ["locale"] = "enUS", ["finishedAt"] = 1766000000, ["items"] = {
    [1] = { ["name"] = "Healing Staff", ["equipLoc"] = "INVTYPE_2HWEAPON", ["ilvl"] = 70, ["quality"] = 4, ["classID"] = 2, ["subclassID"] = 10, ["reqLevel"] = 60,
      ["stats"] = { ["ITEM_MOD_INTELLECT_SHORT"] = 32, ["ITEM_MOD_SPELL_HEALING_DONE_SHORT"] = 184, ["ITEM_MOD_DAMAGE_PER_SECOND_SHORT"] = 49.84 },
      ["tooltip"] = { "Healing Staff", "Speed 3.30", "Classes: Priest, Druid" } },
    [2] = { ["name"] = "Totem", ["equipLoc"] = "INVTYPE_RELIC", ["ilvl"] = 65, ["quality"] = 3, ["classID"] = 4, ["subclassID"] = 9, ["stats"] = {}, ["tooltip"] = { "Totem" } },
    [3] = { ["name"] = "Token", ["equipLoc"] = "INVTYPE_NON_EQUIP_IGNORE", ["ilvl"] = 70, ["quality"] = 4, ["classID"] = 15, ["subclassID"] = 0 },
    [4] = { ["name"] = "Idol", ["equipLoc"] = "INVTYPE_RELIC", ["ilvl"] = 65, ["quality"] = 3, ["classID"] = 4, ["subclassID"] = 8, ["tooltip"] = { "Idol", "Equip: Your Rejuvenation heals for 10 more." } },
  } }`;
  const items = readAddonExport(lua)!.items;
  const staff = items.get(1)!;
  assert.deepEqual([staff.inventoryType, staff.itemLevel, staff.stats, staff.weapon, staff.classes], ["TWOHWEAPON", 70, { INTELLECT: 32, SPELL_HEALING_DONE: 184 }, { min: 0, max: 0, speed: 3.3, dps: 49.8 }, [5, 11]]);
  assert.deepEqual([1, 2, 3, 4].map((id) => !!items.get(id)!.statsUnknown), [false, true, false, false]);
});

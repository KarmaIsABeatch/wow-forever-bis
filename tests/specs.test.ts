/** Dual specialization: which of a raider's two talent setups the site goes by. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildSite } from "../sync/build.js";
import type { EquipSlot, TalentSetup, WeightsFile } from "../shared/types.js";
import { catalog, input, item, raider } from "./fixtures.js";

const l = (s: string) => ({ en: s, fr: s });
const spec = (classId: number, name: string, role: "tank" | "healer" | "dps", stat: string) => ({ classId, name: l(name), role, weights: { [stat]: 1 } });
const weights: WeightsFile = {
  provisional: false,
  specs: {
    "warrior-arms": spec(1, "Arms", "dps", "STRENGTH"),
    "warrior-fury": { ...spec(1, "Fury", "dps", "STRENGTH"), caps: { HIT: { cap: 9, after: 0 } } },
    "warrior-protection": { ...spec(1, "Protection", "tank", "DEFENSE_SKILL_RATING"), weights: { DEFENSE_SKILL_RATING: 1, STRENGTH: 0.5 } },
    "shaman-elemental": spec(7, "Elemental", "dps", "SPELL_POWER"),
    "shaman-enhancement": spec(7, "Enhancement", "dps", "STRENGTH"),
    "shaman-restoration": spec(7, "Restoration", "healer", "SPELL_HEALING_DONE"),
  },
};
const setup = (tree: string, points = 41, hit = 0): TalentSetup => ({
  talentPoints: [{ name: l(tree), points }], talents: { found: true, names: [`${tree} talent`], hit: { any: hit, spell: 0, physical: 0 } },
});

const SLOTS: EquipSlot[] = ["head", "shoulder", "chest", "hands", "legs", "feet"];
const TYPES = ["HEAD", "SHOULDER", "CHEST", "HAND", "LEGS", "FEET"];
/** Six pieces with the same stats; the last ones can differ. */
function gear(stats: Record<string, number>, last: Record<string, number>[] = []) {
  const items = TYPES.map((t, i) => item(10 + i, t, { stats: last[i - TYPES.length + last.length] ?? stats }));
  return { items, worn: Object.fromEntries(SLOTS.map((s, i) => [s, 10 + i])) };
}
const HEALING = gear({ INTELLECT: 9, SPELL_HEALING_DONE: 22, SPELL_DAMAGE_DONE: 7 });
const SPELLS = gear({ INTELLECT: 9, SPELL_POWER: 15 });
const WEAPONS = gear({ STRENGTH: 15, STAMINA: 9 });
const TANKING = gear({ STRENGTH: 9, STAMINA: 20, DEFENSE_SKILL_RATING: 12 });

function build(classId: number, worn: ReturnType<typeof gear>, active: TalentSetup, second?: TalentSetup, override?: string) {
  const out = buildSite(input({
    weights, catalog: catalog(...worn.items), raiders: [raider(1, classId, worn.worn, { ...active, ...(second ? { second } : {}) })],
    specOverrides: override ? { "test-1": override } : {},
  }));
  return { ...out, character: out.characters[0] };
}

test("with two setups, the gear says which one they play", () => {
  const plays = (classId: number, worn: ReturnType<typeof gear>, active: string, second: string) => {
    const { character, notes } = build(classId, worn, setup(active), setup(second));
    assert.deepEqual(notes, [], `${active}, then ${second}`);
    assert.equal(character.talentPoints[0].name.en, weights.specs[character.specKey].name.en);
    return character.specKey;
  };
  assert.equal(plays(7, HEALING, "Enhancement", "Restoration"), "shaman-restoration");
  assert.equal(plays(7, HEALING, "Restoration", "Enhancement"), "shaman-restoration");
  assert.equal(plays(7, HEALING, "Elemental", "Restoration"), "shaman-restoration");
  const bonusArmor = gear({ SPELL_HEALING_DONE: 22, SPELL_DAMAGE_DONE: 7 }, [{ SPELL_HEALING_DONE: 22, EXTRA_ARMOR: 140 }]);
  assert.equal(plays(7, bonusArmor, "Elemental", "Restoration"), "shaman-restoration", "bonus armor doesn't make a healer a tank");
  assert.equal(plays(7, SPELLS, "Restoration", "Elemental"), "shaman-elemental");
  assert.equal(plays(7, WEAPONS, "Restoration", "Enhancement"), "shaman-enhancement");
  assert.equal(plays(1, TANKING, "Fury", "Protection"), "warrior-protection");
  assert.equal(plays(1, WEAPONS, "Protection", "Arms"), "warrior-arms");
});

test("gear that suits both setups, or neither clearly, leaves it to the active talents", () => {
  const plays = (classId: number, worn: ReturnType<typeof gear>, active: string, second: string) => build(classId, worn, setup(active), setup(second)).character.specKey;
  assert.equal(plays(1, WEAPONS, "Arms", "Fury"), "warrior-arms");
  assert.equal(plays(1, WEAPONS, "Fury", "Arms"), "warrior-fury");
  const someDefense = gear({ STRENGTH: 15 }, [{ DEFENSE_SKILL_RATING: 16 }, { DEFENSE_SKILL_RATING: 16 }]);
  assert.equal(plays(1, someDefense, "Fury", "Protection"), "warrior-fury", "a fighter with a few tank pieces");
  assert.equal(plays(1, someDefense, "Protection", "Fury"), "warrior-protection", "a tank who is just starting");
  const half = gear({ SPELL_POWER: 15 }, Array(3).fill({ SPELL_HEALING_DONE: 22, SPELL_DAMAGE_DONE: 7 }));
  assert.equal(plays(7, half, "Elemental", "Restoration"), "shaman-elemental");
  assert.equal(plays(7, half, "Restoration", "Elemental"), "shaman-restoration");
  assert.equal(plays(7, { items: HEALING.items, worn: { head: 10, chest: 12 } }, "Enhancement", "Restoration"), "shaman-enhancement", "two pieces say nothing");
});

test("the talents of the setup they play are the ones that count", () => {
  const { character } = build(1, WEAPONS, setup("Protection", 31, 0), setup("Fury", 34, 3));
  assert.equal(character.specKey, "warrior-fury");
  assert.deepEqual(character.talentPoints, [{ name: l("Fury"), points: 34 }]);
  assert.equal(character.caps?.find((c) => c.group === "HIT")?.talent, 3);
});

test("the officers' choice comes first, with the talents of that setup", () => {
  const { character } = build(1, WEAPONS, setup("Arms", 33, 0), setup("Fury", 34, 3), "warrior-fury");
  assert.deepEqual([character.specKey, character.specSource, character.talentPoints[0].points], ["warrior-fury", "override", 34]);
  const other = build(1, WEAPONS, setup("Arms", 33), setup("Fury", 34), "warrior-protection").character;
  assert.deepEqual([other.specKey, other.talentPoints[0].points], ["warrior-protection", 33], "neither setup is that spec");
});

test("the other spec is told, unless it is the same one", () => {
  assert.equal(build(7, HEALING, setup("Enhancement"), setup("Restoration")).character.otherSpec, "shaman-enhancement");
  assert.equal(build(7, HEALING, setup("Restoration"), setup("Enhancement")).character.otherSpec, "shaman-enhancement");
  assert.equal("otherSpec" in build(7, HEALING, setup("Restoration", 41), setup("Restoration", 38)).character, false);
  assert.equal("otherSpec" in build(7, HEALING, setup("Restoration")).character, false);
});

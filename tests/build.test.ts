import { test } from "node:test";
import assert from "node:assert/strict";
import { buildSite } from "../sync/build.js";
import type { Guide } from "../sync/guides.js";
import { boss, catalog, daysAgo, input, item, NOW, raider, WEIGHTS } from "./fixtures.js";

const PLATE = { itemSubclass: 4 };
const LEATHER = { itemSubclass: 2 };
const arms = (slots: Guide["slots"], extra: Partial<Guide> = {}): Record<string, Guide> => ({ "warrior-arms": { file: "warrior-arms.json", slots, names: {}, ...extra } });

test("BiS follows the guide, whatever the armor type", () => {
  const out = buildSite(input({
    raiders: [raider(1, 1, { head: 10 })],
    catalog: catalog(
      item(10, "HEAD", { ...PLATE, stats: { STRENGTH: 10 } }),
      item(11, "HEAD", { ...LEATHER, stats: { STRENGTH: 5 } }),
      item(12, "HEAD", { ...LEATHER, stats: { STRENGTH: 90 } }),
      item(20, "LEGS", { ...PLATE, stats: { STRENGTH: 3 } }),
      item(21, "LEGS", { ...LEATHER, stats: { STRENGTH: 90 } }),
    ),
    guides: arms({ head: [11] }),
  }));
  const bis = Object.fromEntries(out.characters[0].bis.map((b) => [b.slot, b]));
  assert.deepEqual(bis.head, { slot: "head", itemId: 11, worn: false, curated: true });
  assert.deepEqual(bis.legs, { slot: "legs", itemId: 20, worn: false, curated: false }, "without a guide pick, plate only");
  assert.ok(!out.characters[0].wishlist.some((w) => w.itemId === 12 || w.itemId === 21), "no leather outside the list");
});

test("gain is the share of the whole gear", () => {
  const out = buildSite(input({
    raiders: [raider(1, 1, { head: 10, chest: 30 })],
    catalog: catalog(
      item(10, "HEAD", { ...PLATE, stats: { STRENGTH: 20 } }),
      item(30, "CHEST", { ...PLATE, stats: { STRENGTH: 80 } }),
      item(11, "HEAD", { ...PLATE, stats: { STRENGTH: 25 } }),
    ),
    loot: { raids: [boss("b", [11])], tokens: {}, items: {} },
  }));
  assert.deepEqual(out.demand["11"].want, [{ c: 1, gain: 5, bis: true, replaces: [10] }]);
  assert.equal(out.characters[0].wishlist[0].gain, 5);
});

test("unknown stats give no gain", () => {
  const out = buildSite(input({
    raiders: [raider(1, 1, { head: 10 }), raider(2, 1, { head: 10 })],
    catalog: catalog(item(10, "HEAD", { ...PLATE, stats: { STRENGTH: 100 } }), item(11, "HEAD", { ...PLATE, statsUnknown: true })),
    loot: { raids: [boss("b", [11])], tokens: {}, items: {} },
    guides: arms({ head: [11] }),
  }));
  assert.deepEqual(out.demand["11"].want.map((w) => [w.c, w.gain, w.bis]), [[1, null, true], [2, null, true]]);
  assert.deepEqual(out.characters[0].wishlist, [{ itemId: 11, slot: "head", gain: null, replaces: [10], isBis: true }]);
  assert.equal(JSON.stringify(out).includes("NaN"), false);
});

test("unknown stats: the lowest item level in the slot comes first", () => {
  const out = buildSite(input({
    raiders: [raider(4, 1, { head: 13 }), raider(5, 1, { head: 10 }), raider(6, 1, { head: 12 }), raider(7, 1, {})],
    catalog: catalog(
      item(10, "HEAD", { ...PLATE, itemLevel: 66 }), item(12, "HEAD", { ...PLATE, itemLevel: 58 }), item(13, "HEAD", { ...PLATE, itemLevel: undefined }),
      item(11, "HEAD", { ...PLATE, statsUnknown: true }),
    ),
    loot: { raids: [boss("b", [11])], tokens: {}, items: {} },
    guides: arms({ head: [11] }),
  }));
  assert.deepEqual(out.demand["11"].want.map((w) => w.c), [7, 6, 5, 4], "an empty slot first, a level nobody knows last");
});

test("a weapon whose spell power nobody knows: no gain is claimed, those who wear it come last", () => {
  const weapon = (id: number, itemLevel: number, stats: Record<string, number>, extra = {}) => item(id, "WEAPONMAINHAND", { itemClass: 2, itemSubclass: 15, itemLevel, stats, ...extra });
  const mage = { ...WEIGHTS.specs["mage-fire"], weights: { INTELLECT: 1, SPELL_POWER: 1 } };
  const out = buildSite(input({
    raiders: [raider(1, 8, { main_hand: 70 }), raider(2, 8, { main_hand: 71 }), raider(3, 8, { main_hand: 72 }), raider(4, 8, { main_hand: 73 })],
    catalog: catalog(
      weapon(70, 62, { INTELLECT: 5 }, { spellPowerUnknown: true }), weapon(71, 66, { INTELLECT: 20, SPELL_POWER: 60 }),
      weapon(72, 70, { INTELLECT: 9 }, { spellPowerUnknown: true }), weapon(73, 58, { INTELLECT: 5 }, { spellPowerUnknown: true }),
      weapon(75, 70, { INTELLECT: 10, SPELL_POWER: 90 }), weapon(76, 70, { INTELLECT: 60 }), weapon(79, 70, { SPELL_POWER: 500 }),
    ),
    loot: { raids: [boss("b", [75, 76, 79])], tokens: {}, items: {} },
    guides: { "mage-fire": { file: "b", slots: { weapons: [79] } } },
    weights: { ...WEIGHTS, specs: { ...WEIGHTS.specs, "mage-fire": mage } },
  }));
  assert.deepEqual(out.demand["75"].want.map((w) => [w.c, w.gain]), [[2, 25], [4, null], [1, null]], "same item level (raider 3): not an upgrade we can see");
  assert.deepEqual(out.demand["79"].want.map((w) => [w.c, w.gain, w.bis]), [[2, 525, true], [4, null, true], [1, null, true], [3, null, true]]);
  assert.equal(out.demand["76"], undefined, "without spell power it says nothing to a caster we can't compare");
  assert.deepEqual(out.characters[0].wishlist.map((w) => [w.itemId, w.gain]), [[79, null], [75, null], [71, null]], "the highest item level first");
  assert.equal(out.items["70"].spellPowerUnknown, true, "the pages can say so");
});

test("a caster's piece is offered to the specs that count its spell bonus, a fighter's piece to fighters", () => {
  const specs = {
    "warrior-arms": { ...WEIGHTS.specs["warrior-arms"], weights: { STRENGTH: 1, INTELLECT: 1 } },
    "mage-fire": { ...WEIGHTS.specs["mage-fire"], weights: { INTELLECT: 1, SPELL_POWER: 1 } },
  };
  const ring = (id: number, stats: Record<string, number>, extra = {}) => item(id, "FINGER", { stats, ...extra });
  const out = (guides = {}) => buildSite(input({
    raiders: [raider(1, 1, { finger_1: 40, finger_2: 40 }), raider(2, 8, { finger_1: 40, finger_2: 40 })], weights: { ...WEIGHTS, specs }, guides,
    catalog: catalog(ring(40, { INTELLECT: 1 }), ring(50, { INTELLECT: 5, SPELL_POWER: 9 }), ring(51, { INTELLECT: 5, SPELL_HEALING_DONE: 9, SPELL_DAMAGE_DONE: 3 }), ring(52, { INTELLECT: 5, STRENGTH: 9 }), ring(53, { INTELLECT: 5, STRENGTH: 9, SPELL_POWER: 2 }), ring(54, { INTELLECT: 5 })),
    loot: { raids: [boss("b", [50, 51, 52, 53, 54])], tokens: {}, items: {} },
  })).demand;
  const who = (d: ReturnType<typeof out>) => [50, 51, 52, 53, 54].map((id) => (d[id]?.want ?? []).map((w) => w.c).sort());
  assert.deepEqual(who(out()), [[2], [], [1], [1, 2], [1, 2]]);
  assert.deepEqual(who(out(arms({ finger: [50, 51] })))[0], [1, 2], "a guide's list goes first");
});

test("a worn BiS piece stays: nothing else is offered in its place", () => {
  const ring = (id: number, STRENGTH: number) => item(id, "FINGER", { stats: { STRENGTH } });
  const out = buildSite(input({
    raiders: [raider(1, 1, { head: 11, finger_1: 40, finger_2: 41 }), raider(2, 1, { finger_1: 41, finger_2: 42 }), raider(3, 1, { finger_1: 40, finger_2: 50 })],
    catalog: catalog(
      item(11, "HEAD", { ...PLATE, stats: { STRENGTH: 10 } }), item(12, "HEAD", { ...PLATE, stats: { STRENGTH: 90 } }),
      ring(40, 10), ring(41, 20), ring(42, 5), ring(50, 30), ring(51, 25), ring(52, 15),
    ),
    loot: { raids: [boss("b", [12, 50, 51, 52])], tokens: {}, items: {} },
    guides: arms({ head: [11], finger: [40, 50] }),
  }));
  assert.deepEqual(out.demand["12"].want.map((w) => w.c), [2, 3], "raider 1 wears the BiS helm");
  const replaced = (id: string) => Object.fromEntries(out.demand[id].want.map((w) => [w.c, w.replaces]));
  assert.deepEqual(replaced("50"), { 1: [41], 2: [42] }, "the BiS ring goes in the place of the other one, even a stronger one");
  assert.deepEqual(replaced("51"), { 1: [41], 2: [42] });
  assert.deepEqual(replaced("52"), { 2: [42] }, "worse than the ring raider 1 can give up");
});

test("a worn BiS weapon stays, the other hand can change", () => {
  const sword = (id: number, STRENGTH: number, type = "WEAPON") => item(id, type, { itemClass: 2, itemSubclass: type === "TWOHWEAPON" ? 8 : 7, stats: { STRENGTH } });
  const out = buildSite(input({
    raiders: [raider(1, 1, { main_hand: 60, off_hand: 61 })],
    catalog: catalog(sword(60, 10), sword(61, 12), sword(62, 40), sword(63, 90, "TWOHWEAPON"), sword(64, 20)),
    loot: { raids: [boss("b", [62, 63, 64])], tokens: {}, items: {} },
    guides: arms({ weapons: [60, 64] }),
  }));
  assert.deepEqual(out.demand["62"].want.map((w) => w.replaces), [[61]]);
  assert.deepEqual(out.demand["64"].want.map((w) => [w.bis, w.replaces]), [[true, [61]]]);
  assert.equal(out.demand["63"], undefined, "a two-hander would take the BiS sword away");
});

test("gear of another spec than the talents: BiS only, no gains, and the officers are told", () => {
  const heal = (id: number, type: string) => item(id, type, { ...PLATE, itemLevel: 60 + (id % 10), stats: { INTELLECT: 9, SPELL_HEALING_DONE: 20 } });
  const out = buildSite(input({
    raiders: [raider(1, 1, { head: 11, chest: 12, legs: 13, feet: 14 }), raider(2, 1, { head: 20, chest: 12, legs: 13, feet: 21 })],
    catalog: catalog(
      heal(11, "HEAD"), heal(12, "CHEST"), heal(13, "LEGS"), heal(14, "FEET"), item(20, "HEAD", { ...PLATE, stats: { STRENGTH: 10 } }), item(21, "FEET", { ...PLATE, stats: { STRENGTH: 10 } }),
      item(30, "HEAD", { ...PLATE, stats: { STRENGTH: 30 } }), item(31, "HEAD", { ...PLATE, stats: { STRENGTH: 25 } }),
    ),
    loot: { raids: [boss("b", [30, 31])], tokens: {}, items: {} },
    guides: arms({ head: [30] }),
  }));
  assert.deepEqual(out.demand["30"].want.map((w) => [w.c, w.gain]), [[2, 100], [1, null]]);
  assert.deepEqual(out.demand["31"].want.map((w) => w.c), [2]);
  assert.deepEqual(out.characters.map((c) => !!c.otherSpecGear), [true, false]);
  assert.deepEqual(out.notes, ["Character 1 wears the gear of another spec than their talents: their gains aren't shown. If they play another spec, set it in config/guild.json (specOverrides)"]);
});

test("equal raiders keep the same order from one run to the next", () => {
  const raiders = [3, 1, 2].map((id) => raider(id, 1, { head: 10 }));
  const items = catalog(item(10, "HEAD", { ...PLATE, stats: { STRENGTH: 10 } }), item(12, "HEAD", { ...PLATE, stats: { STRENGTH: 20 } }), item(11, "HEAD", { ...PLATE, stats: { STRENGTH: 20 } }), item(13, "HEAD", { ...PLATE, stats: { STRENGTH: 40 } }));
  const out = buildSite(input({ raiders, catalog: items, loot: { raids: [boss("b", [11, 12])], tokens: {}, items: {} }, guides: arms({ head: [13] }) }));
  assert.deepEqual(out.demand["11"].want.map((w) => w.c), [1, 2, 3]);
  assert.deepEqual(out.characters[0].wishlist.map((w) => w.itemId), [13, 11, 12]);
});

test("a guide's weapon is worn by the spec, even of a type we would not suggest", () => {
  const dagger = item(70, "WEAPON", { itemClass: 2, itemSubclass: 15, stats: { INTELLECT: 5 } });
  const out = buildSite(input({
    raiders: [raider(1, 8, { main_hand: 70 })],
    catalog: catalog(dagger, item(71, "WEAPON", { itemClass: 2, itemSubclass: 0, statsUnknown: true })),
    loot: { raids: [boss("b", [71])], tokens: {}, items: {} },
    guides: { "mage-fire": { file: "b", slots: { weapons: [71] } } },
  }));
  assert.deepEqual(out.demand["71"].want, [{ c: 1, gain: null, bis: true, replaces: [70] }]);
});

test("who wants an item: BiS first, then the biggest gain", () => {
  const out = buildSite(input({
    raiders: [raider(1, 1, { head: 10 }), raider(2, 8, { finger_1: 41 }), raider(3, 8, { finger_1: 40 })],
    catalog: catalog(
      item(10, "HEAD", { ...PLATE, stats: { STRENGTH: 100 } }),
      item(40, "FINGER", { stats: { INTELLECT: 10 } }), item(41, "FINGER", { stats: { INTELLECT: 20 } }),
      item(50, "FINGER", { stats: { INTELLECT: 30, STRENGTH: 1, SPELL_POWER: 1 } }), item(51, "FINGER", { stats: { STRENGTH: 60 } }), item(52, "FINGER", { stats: { STRENGTH: 70 } }),
    ),
    loot: { raids: [boss("b", [50])], tokens: {}, items: {} },
    guides: { "warrior-arms": { file: "a", slots: { finger: [50, 51] } }, "mage-fire": { file: "b", slots: { finger: [40, 41] } } },
  }));
  assert.deepEqual(out.demand["50"].want.map((w) => w.c), [1, 3, 2]);
});

test("a token goes to the classes that lack the piece", () => {
  const out = buildSite(input({
    raiders: [raider(1, 1, { head: 10 }), raider(2, 8, { head: 80 }), raider(3, 1, { head: 11 })],
    catalog: catalog(
      item(10, "HEAD", { ...PLATE, stats: { STRENGTH: 10 } }), item(80, "HEAD", { itemSubclass: 1, stats: { INTELLECT: 10 } }),
      item(11, "HEAD", { ...PLATE, classes: [1], stats: { STRENGTH: 20 } }), item(12, "HEAD", { ...PLATE, classes: [1], stats: { STRENGTH: 15 } }),
      item(99, "NON_EQUIP", { itemClass: 15 }),
    ),
    loot: { raids: [boss("b", [99])], tokens: { "99": { "1": [11, 12] } }, items: {} },
  }));
  assert.deepEqual(out.demand["99"], { want: [{ c: 1, gain: 100, bis: true, piece: 11, replaces: [10] }], worn: [3] });
  assert.deepEqual(out.loot[0].bosses[0].items, [{ itemId: 99, tokenFor: { "1": [11, 12] } }]);
  assert.deepEqual(out.items["11"].sources, [{ type: "raid", raid: "raid", boss: "b" }]);
});

test("stale raiders are still ranked", () => {
  const out = buildSite(input({
    raiders: [raider(1, 1, { head: 10 }, { stale: true, updatedAt: daysAgo(3) })],
    catalog: catalog(item(10, "HEAD", { ...PLATE, stats: { STRENGTH: 10 } }), item(11, "HEAD", { ...PLATE, stats: { STRENGTH: 20 } })),
    loot: { raids: [boss("b", [11])], tokens: {}, items: {} },
  }));
  assert.equal(out.demand["11"].want[0].c, 1);
  assert.equal(out.roster[0].stale, true);
  assert.equal(out.roster[0].updatedAt, daysAgo(3));
});

test("BiS lists carry every list of the guide", () => {
  const out = buildSite(input({
    catalog: catalog(item(1, "FINGER"), item(2, "FINGER"), item(3, "TWOHWEAPON", { itemClass: 2, itemSubclass: 8 }), item(4, "WEAPON", { itemClass: 2 }), item(5, "SHIELD", { itemSubclass: 6 })),
    guides: arms({ finger: [1, 2], weapons: [3] }, { name: { en: "Balanced", fr: "Équilibrée" }, otherLists: [{ name: { en: "Threat", fr: "Menace" }, slots: { weapons: [4, 5] } }] }),
  }));
  const spec = out.bis["warrior-arms"];
  assert.deepEqual(spec.lists, [
    { name: { en: "Balanced", fr: "Équilibrée" }, slots: [{ slot: "finger_1", itemId: 1 }, { slot: "finger_2", itemId: 2 }, { slot: "main_hand", itemId: 3 }] },
    { name: { en: "Threat", fr: "Menace" }, slots: [{ slot: "main_hand", itemId: 4 }, { slot: "off_hand", itemId: 5 }] },
  ]);
  assert.deepEqual(out.bis["mage-fire"].lists, []);
  assert.ok(out.items["5"], "items of the other lists are published too");
});

test("the items file holds what pages use, without the sync's own fields", () => {
  const out = buildSite(input({
    raiders: [raider(1, 1, { head: 10 })],
    catalog: catalog(item(10, "HEAD", { ...PLATE, stats: { STRENGTH: 10 } }), item(11, "HEAD", { ...PLATE, stats: { STRENGTH: 20 } }), item(77, "FEET", { itemSubclass: 1 })),
    sources: { "11": { type: "crafted", note: "Smith" } },
  }));
  assert.deepEqual(Object.keys(out.items), ["10", "11"]);
  assert.deepEqual(out.items["11"].sources, [{ type: "crafted", note: "Smith" }]);
  assert.ok(!("origin" in out.items["10"]) && !("updatedAt" in out.items["10"]));
});

test("news: epics and BiS pieces seen after the first day", () => {
  const gear = { head: 10, chest: 30, feet: 60 } as const;
  const items = catalog(
    item(10, "HEAD", PLATE), item(30, "CHEST", { ...PLATE, quality: "RARE" }), item(60, "FEET", { ...PLATE, quality: "RARE", stats: { STRENGTH: 1 } }),
    item(11, "HEAD", PLATE), item(31, "CHEST", PLATE), // their BiS head and chest, not worn
  );
  const history = { since: daysAgo(30), gear: { "1": { "10": daysAgo(2), "60": daysAgo(20) }, "2": { "10": "" } }, days: [] };
  const out = buildSite(input({ raiders: [raider(1, 1, gear), raider(2, 1, { head: 10 })], catalog: items, history, guides: arms({ head: [11], chest: [31], feet: [60] }) }));
  assert.deepEqual(out.news.items, [{ c: 1, item: 10, at: daysAgo(2), bis: false }, { c: 1, item: 60, at: daysAgo(20), bis: true }], "the rare chest seen today is not news");
  assert.equal(out.history.gear["1"]["30"], NOW);
  assert.deepEqual(out.roster.map((r) => [r.id, r.recent]), [[1, 1], [2, 0]], "recent = the last 14 days");
  assert.equal(out.news.since, daysAgo(30));
});

test("the roster sums up each raider and today joins the progress line", () => {
  const out = buildSite(input({
    raiders: [raider(1, 1, { head: 10, legs: 20 })],
    catalog: catalog(item(10, "HEAD", { ...PLATE, itemLevel: 60, stats: { STRENGTH: 10 } }), item(20, "LEGS", { ...PLATE, itemLevel: 71 }), item(11, "HEAD", { ...PLATE, stats: { STRENGTH: 20 } })),
    guides: arms({ head: [11], legs: [20] }),
  }));
  const [r] = out.roster;
  assert.deepEqual([r.ilvl, r.bisWorn, r.bisTotal, r.next, r.role, r.specKey], [65.5, 1, 2, [11], "dps", "warrior-arms"]);
  assert.deepEqual(out.news.days, [{ d: "2026-12-22", ilvl: 65.5, bis: 1, total: 2, raiders: 1 }]);
});

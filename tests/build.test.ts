import { test } from "node:test";
import assert from "node:assert/strict";
import { buildSite } from "../sync/build.js";
import type { Guide } from "../sync/guides.js";
import { boss, catalog, daysAgo, input, item, NOW, raider } from "./fixtures.js";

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
      item(50, "FINGER", { stats: { INTELLECT: 30, STRENGTH: 1 } }), item(51, "FINGER", { stats: { STRENGTH: 60 } }), item(52, "FINGER", { stats: { STRENGTH: 70 } }),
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

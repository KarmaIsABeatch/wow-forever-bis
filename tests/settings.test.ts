/** Mistakes in the settings files: said in plain words, never a broken page, never a name in the public log. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { readGuides } from "../sync/guides.js";
import { knownLoot } from "../sync/loot.js";
import { brokenLine } from "../sync/json.js";
import { buildSite } from "../sync/build.js";
import { fetchGuild } from "../sync/fetch.js";
import { boss, catalog, input, item, raider, WEIGHTS } from "./fixtures.js";

async function folder(files: Record<string, unknown>): Promise<string> {
  const dir = await mkdtemp(path.join(tmpdir(), "bis-"));
  for (const [name, content] of Object.entries(files)) await writeFile(path.join(dir, name), typeof content === "string" ? content : JSON.stringify(content));
  return dir;
}

test("a slot or a spec that doesn't exist is left out and reported", async () => {
  const errors: string[] = [];
  const dir = await folder({
    "warrior-arms.json": { slots: { head: [1], hand: [2], finger: [3, "4"] }, otherLists: [{ name: { en: "Threat", fr: "Menace" }, slots: { neck: [5], ring: [6] } }] },
    "warrior-arm.json": { slots: { head: [1] } },
  });
  const guides = await readGuides(dir, errors, Object.keys(WEIGHTS.specs));
  assert.deepEqual(Object.keys(guides), ["warrior-arms"]);
  assert.deepEqual(guides["warrior-arms"].slots, { head: [1], finger: [3] });
  assert.deepEqual(guides["warrior-arms"].otherLists![0].slots, { neck: [5] });
  assert.deepEqual(errors, [
    'config/bis/warrior-arm.json: there is no spec "warrior-arm", so the file is not used',
    'config/bis/warrior-arms.json: "hand" is not a slot, so its items are left out (slots: head, neck, shoulder, back, chest, wrist, hands, waist, legs, feet, finger, trinket, weapons, ranged)',
    'config/bis/warrior-arms.json: finger: "4" is not an item number',
    'config/bis/warrior-arms.json: "ring" is not a slot, so its items are left out (slots: head, neck, shoulder, back, chest, wrist, hands, waist, legs, feet, finger, trinket, weapons, ranged)',
  ]);
});

test("a boss item nobody can name is left out and reported", () => {
  const errors: string[] = [];
  const loot = knownLoot({ raids: [boss("onyxia", [10, 12345])], tokens: {}, items: {} }, (id) => id === 10, errors);
  assert.deepEqual(loot.raids[0].bosses[0].items, [10]);
  assert.deepEqual(errors, ['config/loot.json: item 12345 of "onyxia" is unknown, so it is left out. Give its name and slot under "items"']);
});

test("a spec forced on nobody, or one their class doesn't have, is reported without a name", () => {
  const build = (specOverrides: Record<string, string>) => buildSite(input({
    raiders: [raider(1, 1, { head: 10 })], catalog: catalog(item(10, "HEAD", { itemSubclass: 4, stats: { STRENGTH: 1 } })), specOverrides,
  })).notes;
  assert.deepEqual(build({ "test-1": "warrior-arms" }), []);
  assert.deepEqual(build({ "test-1": "mage-fire" }), ['config/guild.json: specOverrides gives character 1 the spec "mage-fire", which their class doesn\'t have']);
  assert.deepEqual(build({ "tset-1": "warrior-arms" }), ["config/guild.json: 1 name in specOverrides is not one of the raiders"]);
});

test("an excluded name that is not in the guild is reported without the name", async () => {
  const ok = (data: unknown) => ({ ok: true, status: 200, data, url: "" });
  const none = async () => ({ ok: false, status: 404, data: null, url: "" });
  const read = await fetchGuild(
    { guild: none, guildRoster: async () => ok({ members: [{ rank: 1, character: { slug: "ana-test", level: 60 } }] }), character: none, characterEquipment: none, characterSpecializations: none, characterMedia: none },
    { region: "eu", guildName: "T", guildSlug: "t", raiderRanks: [1], minLevel: 60, extraRaiders: [], excludeRaiders: ["ana-tset", "bob"], specOverrides: {} }, [], "2026-12-22T12:00:00.000Z");
  assert.ok(read.ok);
  assert.ok(read.errors.includes("config/guild.json: 2 names in excludeRaiders are not in the guild"), read.errors.join("; "));
});

test("a typo in a settings file is found by its line, without quoting the file", () => {
  assert.equal(brokenLine('{\n "a": 1,\n "b": [1, 2]\n}\n'), null);
  assert.equal(brokenLine('{\n "a": 1\n "b": 2\n}'), 3, "a comma is missing before line 3");
  assert.equal(brokenLine('{\n "a": ["ana-test],\n "b": 2\n}'), 2);
  assert.equal(brokenLine('{\n "a": [1, 2,\n "b": 2\n}'), 3);
  assert.equal(brokenLine('{\n "a": tset,\n "b": 2\n}'), 2);
  assert.equal(brokenLine('{\n "a": 1\n'), 2, "the end is missing");
});

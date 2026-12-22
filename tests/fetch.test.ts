import { test } from "node:test";
import assert from "node:assert/strict";
import { fetchGuild, pickRaiders, readRaider, type GuildApi, type GuildConfig } from "../sync/fetch.js";
import { NOW, raider } from "./fixtures.js";

const CFG: GuildConfig = {
  region: "eu", guildName: "Test", guildSlug: "test", raiderRanks: [0, 3], minLevel: 60,
  extraRaiders: ["Alt-Guest"], excludeRaiders: ["Bank-Alt"], specOverrides: {},
};
const member = (slug: string, rank: number, level = 60) => ({ rank, character: { slug, level, playable_class: { id: 1 } } });
const ok = (data: unknown) => ({ ok: true, status: 200, data, url: "" });
const fail = (status: number) => ({ ok: false, status, data: null, url: "" });
const loc = (s: string) => ({ en_GB: s, fr_FR: `${s} (fr)` });

const PROFILE = { id: 7, name: "Ana", surname: "Test", level: 60, character_class: { id: 1, name: loc("Warrior") } };
const EQUIPMENT = {
  equipped_items: [
    { slot: { type: "HEAD" }, item: { id: 10 }, name: loc("Helm"), enchantments: [{ enchantment_slot: { type: "PERMANENT" }, display_string: loc("+8 Strength") }] },
    { slot: { type: "SHIRT" }, item: { id: 99 }, name: loc("Shirt") },
    { slot: { type: "FINGER_1" }, item: { id: 40 }, name: loc("Ring") },
  ],
};
const SPECS = {
  specialization_groups: [
    { is_active: false, specializations: [{ specialization_name: loc("Fury"), spent_points: 51 }] },
    { is_active: true, specializations: [{ specialization_name: loc("Arms"), spent_points: 31, talents: [{ talent: { name: loc("Deflection") }, talent_rank: 5 }] }] },
  ],
};
const MEDIA = { assets: [{ key: "avatar", value: "https://example.test/avatar.jpg" }, { key: "main-raw", value: "https://example.test/main-raw.png" }] };

/** Blizzard, answering for a guild of three: one raider reads fine, one fails, one is too low a level to raid. */
function api(over: Partial<GuildApi> = {}): GuildApi {
  return {
    guild: async () => ok({ name: "Test guild", member_count: 3 }),
    guildRoster: async () => ok({ members: [member("ana-test", 0), member("bob-test", 3), member("cat-test", 3, 41)] }),
    character: async (slug) => (slug === "ana-test" ? ok(PROFILE) : fail(404)),
    characterEquipment: async (slug) => (slug === "ana-test" ? ok(EQUIPMENT) : fail(404)),
    characterSpecializations: async () => ok(SPECS),
    characterMedia: async () => ok(MEDIA),
    ...over,
  };
}

test("every max-level member of a raider rank raids, plus and minus the officers' exceptions", () => {
  const members = [member("Ana-Test", 0), member("bob-test", 5), member("low-test", 3, 42), member("bank-alt", 3), member("alt-guest", 9)];
  const { raiders, others } = pickRaiders(members, CFG);
  assert.deepEqual(raiders, [{ slug: "ana-test", rank: 0 }, { slug: "alt-guest", rank: 9 }]);
  assert.deepEqual(others, ["bob-test", "bank-alt"], "their gear still teaches us item stats");
});

test("a raider is read from Blizzard's answers: gear, active talents, portrait", () => {
  const r = readRaider({ slug: "ana-test", rank: 0 }, { profile: PROFILE, equipment: EQUIPMENT, specs: SPECS, media: MEDIA }, NOW);
  assert.deepEqual(r.gear, [{ slot: "head", itemId: 10, enchant: { en: "+8 Strength", fr: "+8 Strength (fr)" } }, { slot: "finger_1", itemId: 40 }]);
  assert.deepEqual(r.talentPoints, [{ name: { en: "Arms", fr: "Arms (fr)" }, points: 31 }]);
  assert.deepEqual(r.talents.names, ["Deflection"]);
  assert.deepEqual(r.second?.talentPoints, [{ name: { en: "Fury", fr: "Fury (fr)" }, points: 51 }], "the talents they switch to with dual specialization");
  assert.deepEqual([r.id, r.name, r.surname, r.classId, r.avatar, r.updatedAt, r.stale], [7, "Ana", "Test", 1, "https://example.test/avatar.jpg", NOW, false]);
  assert.equal(r.picture, "https://example.test/main-raw.png", "from head to foot");
});

test("a second setup without talents, or none at all, is no dual specialization", () => {
  const groups = (...second: unknown[]) => ({ specialization_groups: [SPECS.specialization_groups[1], ...second] });
  const read = (specs: unknown) => readRaider({ slug: "ana-test", rank: 0 }, { profile: PROFILE, equipment: EQUIPMENT, specs, media: MEDIA }, NOW);
  assert.equal("second" in read(groups()), false);
  assert.equal("second" in read(groups({ is_active: false, specializations: [{ specialization_name: loc("Fury"), spent_points: 0 }] })), false);
  assert.equal("second" in read(groups({ is_active: false })), false);
});

test("talents Blizzard doesn't answer stay as they were, the second setup too", async () => {
  const second = { talentPoints: [{ name: { en: "Fury", fr: "Fureur" }, points: 51 }], talents: { found: false, names: [], hit: { any: 0, spell: 0, physical: 0 } } };
  const known = raider(7, 1, { head: 11 }, { slug: "ana-test", second });
  const read = await fetchGuild(api({ characterSpecializations: async () => fail(503) }), { ...CFG, extraRaiders: [], excludeRaiders: [] }, [known], NOW);
  assert.ok(read.ok);
  assert.deepEqual(read.raiders.find((r) => r.id === 7)?.second, second);
});

test("a raider Blizzard can't read keeps what we knew, and no message names them", async () => {
  const known = raider(8, 1, { head: 11 }, { slug: "bob-test", updatedAt: "2026-12-20T00:00:00.000Z" });
  const read = await fetchGuild(api(), { ...CFG, extraRaiders: ["new-face"], excludeRaiders: [] }, [known], NOW);
  assert.ok(read.ok);
  assert.deepEqual(read.raiders.map((r) => [r.slug, r.stale, r.updatedAt]), [["ana-test", false, NOW], ["bob-test", true, "2026-12-20T00:00:00.000Z"]]);
  assert.deepEqual(read.errors, ["1 raider could not be read and has no earlier data (HTTP 404)"]);
  assert.equal(read.payloads.length, 1);
  assert.equal(read.name, "Test guild");
});

test("talents or portrait not answered: the raider keeps the earlier ones, and we say so", async () => {
  const before = raider(7, 1, { head: 11 }, { slug: "ana-test", talentPoints: [{ name: { en: "Fury", fr: "Fureur" }, points: 40 }], talents: { found: true, names: ["Cruelty"], hit: { any: 3, spell: 0, physical: 0 } }, avatar: "https://example.test/old.jpg", picture: "https://example.test/old.png" });
  const none = { ...CFG, extraRaiders: [], excludeRaiders: ["bob-test"] };
  const down = api({ characterSpecializations: async () => fail(500), characterMedia: async () => fail(500) });
  const read = await fetchGuild(down, none, [before], NOW);
  assert.ok(read.ok);
  const [r] = read.raiders;
  assert.deepEqual([r.talentPoints[0].name.en, r.talents.names, r.avatar, r.picture, r.stale], ["Fury", ["Cruelty"], "https://example.test/old.jpg", "https://example.test/old.png", false]);
  assert.deepEqual(r.gear.map((g) => g.itemId), [10, 40], "their gear is fresh");
  assert.deepEqual(read.errors, ["The talents of 1 raider could not be read: the site keeps the earlier ones (HTTP 500)"]);
  const first = await fetchGuild(down, none, [], NOW);
  assert.ok(first.ok);
  assert.deepEqual(first.errors, ["The talents of 1 raider could not be read and there are no earlier ones: their spec is a guess (HTTP 500)"]);
});

test("a renamed raider is still the same one", async () => {
  const known = raider(8, 1, { head: 11 }, { slug: "old-name" });
  const roster = { members: [{ rank: 3, character: { id: 8, slug: "new-name", level: 60 } }] };
  const read = await fetchGuild(api({ guildRoster: async () => ok(roster) }), { ...CFG, extraRaiders: [], excludeRaiders: [] }, [known], NOW);
  assert.ok(read.ok);
  assert.deepEqual(read.raiders.map((r) => [r.id, r.slug, r.stale]), [[8, "new-name", true]]);
  assert.deepEqual(read.errors, []);
});

test("half the raiders gone at once is Blizzard's mistake, not the guild's", async () => {
  const known = [1, 2, 3, 4, 5, 6, 7, 8].map((id) => raider(id, 1, {}, { slug: `r${id}` }));
  const some = (n: number) => api({ guildRoster: async () => ok({ members: known.slice(0, n).map((r) => member(r.slug, 3)) }) });
  const none = { ...CFG, extraRaiders: [] };
  assert.deepEqual(await fetchGuild(some(3), none, known, NOW), { ok: false, error: "Guild roster has only 3 of our 8 raiders. If that is right, delete data/raiders.json and run again" });
  assert.equal((await fetchGuild(some(4), none, known, NOW)).ok, true);
  const fewer = await fetchGuild(some(8), { ...none, raiderRanks: [0], extraRaiders: ["r1"] }, known, NOW);
  assert.deepEqual(fewer.ok && fewer.raiders.map((r) => r.slug), ["r1"], "officers can still choose fewer ranks");
});

test("no roster, or an empty one, is a failure: the site keeps its data", async () => {
  const down = await fetchGuild(api({ guildRoster: async () => fail(503) }), CFG, [], NOW);
  assert.deepEqual(down, { ok: false, error: "Guild roster failed (HTTP 503)" });
  const empty = await fetchGuild(api({ guildRoster: async () => ok({ members: [] }) }), CFG, [], NOW);
  assert.deepEqual(empty, { ok: false, error: "Guild roster has no raiders" });
});

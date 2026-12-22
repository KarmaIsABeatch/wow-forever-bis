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
const MEDIA = { assets: [{ key: "avatar", value: "https://example.test/avatar.jpg" }] };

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
  assert.deepEqual([r.id, r.name, r.surname, r.classId, r.avatar, r.updatedAt, r.stale], [7, "Ana", "Test", 1, "https://example.test/avatar.jpg", NOW, false]);
});

test("a raider Blizzard can't read keeps what we knew, and no message names them", async () => {
  const known = raider(8, 1, { head: 11 }, { slug: "bob-test", updatedAt: "2026-12-20T00:00:00.000Z" });
  const read = await fetchGuild(api(), { ...CFG, extraRaiders: ["new-face"] }, [known], NOW);
  assert.ok(read.ok);
  assert.deepEqual(read.raiders.map((r) => [r.slug, r.stale, r.updatedAt]), [["ana-test", false, NOW], ["bob-test", true, "2026-12-20T00:00:00.000Z"]]);
  assert.deepEqual(read.errors, ["1 raider could not be read and has no earlier data (HTTP 404)"]);
  assert.equal(read.payloads.length, 1);
  assert.equal(read.name, "Test guild");
});

test("no roster, or an empty one, is a failure: the site keeps its data", async () => {
  const down = await fetchGuild(api({ guildRoster: async () => fail(503) }), CFG, [], NOW);
  assert.deepEqual(down, { ok: false, error: "Guild roster failed (HTTP 503)" });
  const empty = await fetchGuild(api({ guildRoster: async () => ok({ members: [] }) }), { ...CFG, extraRaiders: [] }, [], NOW);
  assert.deepEqual(empty, { ok: false, error: "Guild roster has no raiders" });
});

/**
 * API spike: checks what the WoW Forever API really returns.
 *
 * - gets a token
 * - fetches the test character's profile, equipment, specializations, media, encounters
 * - follows the character's guild link to the guild + roster
 * - tests static item, item media and journal (dungeon journal / loot table) endpoints
 * - saves every raw response under samples/ and writes samples/SUMMARY.md
 *
 * Run: npm run spike   (needs BLIZZARD_CLIENT_ID / BLIZZARD_CLIENT_SECRET)
 * Env: TEST_CHAR_NAME, TEST_CHAR_SURNAME (any character), optional GUILD_NAME, ITEM_PROBE
 */
import { mkdir, writeFile } from "node:fs/promises";
import { BlizzardClient, type ApiResult } from "../sync/blizzard.js";

const OUT = "samples";
const name = process.env.TEST_CHAR_NAME ?? "";
const surname = process.env.TEST_CHAR_SURNAME ?? "";

const api = BlizzardClient.fromEnv();
const log: string[] = [];
const results: { label: string; status: number; url: string }[] = [];

type Json = any; // raw, unknown API shapes: exploring is the point of this script

async function save(label: string, r: ApiResult<Json>): Promise<Json | null> {
  results.push({ label, status: r.status, url: r.url });
  console.log(`${r.ok ? "OK " : "ERR"} ${r.status} ${label}`);
  await writeFile(
    `${OUT}/${label}.json`,
    JSON.stringify({ _status: r.status, _url: r.url, data: r.data }, null, 2),
  );
  return r.data;
}

/** Compact field tree: key -> type, nested up to `depth`, arrays show their first element. */
function shape(v: Json, depth = 4, indent = ""): string {
  if (v === null || v === undefined) return "null";
  if (Array.isArray(v)) {
    if (v.length === 0) return "[]";
    return `[${v.length}] of ` + shape(v[0], depth, indent);
  }
  if (typeof v !== "object") {
    const s = JSON.stringify(v);
    return `${typeof v}  e.g. ${s.length > 60 ? s.slice(0, 57) + "..." : s}`;
  }
  if (depth === 0) return "{...}";
  const keys = Object.keys(v);
  if (keys.length === 0) return "{}";
  return (
    "{\n" +
    keys.map((k) => `${indent}  ${k}: ${shape(v[k], depth - 1, indent + "  ")}`).join("\n") +
    `\n${indent}}`
  );
}

function has(v: Json, path: string): boolean {
  return path.split(".").reduce<Json>((o, k) => (o == null ? undefined : o[k]), v) !== undefined;
}

/** ITEM_PROBE="id,id": try each item in several static namespaces and the item search. */
async function probeItems(ids: number[]) {
  const nsList = [api.namespace("static"), ...(process.env.EXTRA_NAMESPACES ?? "").split(",").filter(Boolean)];
  const lines = ["# Item probe", "", "| Item | " + nsList.join(" | ") + " | search |", "|---|" + nsList.map(() => "---|").join("") + "---|"];
  for (const id of ids) {
    const cells: string[] = [];
    for (const ns of nsList) {
      const r = await api.getHref(`https://${api.region}.api.blizzard.com/data/wow/item/${id}?namespace=${ns}`);
      cells.push(String(r.status));
      if (r.ok) await writeFile(`${OUT}/probe-item-${id}-${ns}.json`, JSON.stringify(r.data, null, 2));
    }
    const s = await api.getHref(`https://${api.region}.api.blizzard.com/data/wow/search/item?namespace=${api.namespace("static")}&id=${id}&_pageSize=5`);
    cells.push(`${s.status}${s.ok ? ` (${(s.data as Json)?.results?.length ?? 0} results)` : ""}`);
    if (s.ok) await writeFile(`${OUT}/probe-search-${id}.json`, JSON.stringify(s.data, null, 2));
    lines.push(`| ${id} | ${cells.join(" | ")} |`);
  }
  await writeFile(`${OUT}/PROBE.md`, lines.join("\n") + "\n");
  console.log(lines.join("\n"));
}

async function main() {
  await mkdir(OUT, { recursive: true });
  if (!process.env.ITEM_PROBE && (!name || !surname)) throw new Error("Set TEST_CHAR_NAME and TEST_CHAR_SURNAME (first name and surname of any level-10+ character).");
  if (process.env.ITEM_PROBE) {
    await probeItems(process.env.ITEM_PROBE.split(",").map(Number).filter(Boolean));
    return;
  }
  const slug = BlizzardClient.characterSlug(name, surname);
  log.push(`# API spike results`, ``, `Run: ${new Date().toISOString()}  `);
  log.push(`Region: ${api.region}, test character: ${name} ${surname} (slug \`${slug}\`)`, ``);

  // ---- Character (all locales, plus fr_FR and en_GB once to compare) ----
  const profile = await save("character-profile", await api.character(slug));
  await save("character-profile.fr_FR", await api.character(slug, "fr_FR"));
  const equipment = await save("character-equipment", await api.characterEquipment(slug));
  await save("character-equipment.fr_FR", await api.characterEquipment(slug, "fr_FR"));
  await save("character-equipment.en_GB", await api.characterEquipment(slug, "en_GB"));
  const specs = await save("character-specializations", await api.characterSpecializations(slug));
  await save("character-media", await api.characterMedia(slug));
  await save("character-encounters", await api.characterEncounters(slug));

  // ---- Guild -------------------------------------------------------------
  let guildPath: string | null = null;
  if (profile?.guild?.key?.href) {
    guildPath = new URL(profile.guild.key.href).pathname;
  } else if (process.env.GUILD_NAME) {
    const g = process.env.GUILD_NAME.toLocaleLowerCase("fr-FR").replace(/\s+/g, "-");
    guildPath = `/data/wow/guild/${encodeURIComponent(g)}`;
  }
  let roster: Json = null;
  if (guildPath) {
    await save("guild", await api.guild(guildPath));
    roster = await save("guild-roster", await api.guildRoster(guildPath));
  }

  // ---- Static items: how many equipped items does static-forever know? ----
  const items: Json[] = equipment?.equipped_items ?? [];
  let staticHits = 0;
  let mediaHits = 0;
  const missing: string[] = [];
  for (const [i, it] of items.entries()) {
    const id = it?.item?.id;
    if (!id) continue;
    const r = await api.item(id);
    if (i === 0) await save(`static-item-${id}`, r);
    if (r.ok) staticHits++;
    else missing.push(`${id} (${typeof it.name === "string" ? it.name : it.name?.en_GB ?? "?"})`);
    const m = await api.itemMedia(id);
    if (i === 0) await save(`static-item-media-${id}`, m);
    if (m.ok) mediaHits++;
  }

  // ---- Journal (boss loot tables) ----------------------------------------
  const jIndex = await save("journal-instance-index", await api.journalInstanceIndex());
  const instances: Json[] = jIndex?.instances ?? [];
  const wanted = /barrow|hyjal|onyxia|tumul|cav|tertre/i;
  const raidInst = instances.filter((x) => wanted.test(JSON.stringify(x.name)));
  for (const inst of raidInst.slice(0, 3)) {
    const d = await save(`journal-instance-${inst.id}`, await api.journalInstance(inst.id));
    const enc = d?.encounters?.[0];
    if (enc?.id) await save(`journal-encounter-${enc.id}`, await api.journalEncounter(enc.id));
  }
  await save("playable-class-index", await api.playableClassIndex());

  // ---- Summary -----------------------------------------------------------
  log.push(`## Endpoints`, ``, `| Call | HTTP |`, `|---|---|`);
  for (const r of results) log.push(`| ${r.label} | ${r.status} |`);
  log.push(``);

  const first = items[0];
  log.push(`## Equipment`, ``);
  log.push(`Equipped items: ${items.length}`, ``);
  const checks: [string, (it: Json) => boolean][] = [
    ["item level (level.value)", (it) => has(it, "level.value")],
    ["quality", (it) => has(it, "quality")],
    ["slot", (it) => has(it, "slot")],
    ["stats[]", (it) => Array.isArray(it.stats) && it.stats.length > 0],
    ["armor", (it) => has(it, "armor")],
    ["weapon (dps/damage)", (it) => has(it, "weapon")],
    ["spells (Equip:/Use: text)", (it) => Array.isArray(it.spells)],
    ["enchantments", (it) => Array.isArray(it.enchantments)],
    ["sockets", (it) => Array.isArray(it.sockets)],
    ["set", (it) => has(it, "set")],
    ["requirements (class/level)", (it) => has(it, "requirements")],
    ["item_subclass (armor/weapon type)", (it) => has(it, "item_subclass")],
    ["inventory_type", (it) => has(it, "inventory_type")],
    ["media (icon link)", (it) => has(it, "media")],
    ["name localized as object", (it) => typeof it.name === "object" && it.name !== null],
  ];
  log.push(`| Field | Items that have it |`, `|---|---|`);
  for (const [label, fn] of checks) {
    log.push(`| ${label} | ${items.filter(fn).length}/${items.length} |`);
  }
  log.push(``);
  log.push(`static-forever item endpoint knew ${staticHits}/${items.length} equipped items; item media ${mediaHits}/${items.length}.`);
  if (missing.length) log.push(``, `Missing from static: ${missing.join(", ")}`);
  log.push(``, "Shape of the first equipped item:", "```", shape(first, 5), "```", ``);

  log.push(`## Profile`, "```", shape(profile, 2), "```", ``);
  log.push(`## Specializations`, "```", shape(specs, 5), "```", ``);
  if (roster) {
    const members: Json[] = roster.members ?? [];
    const ranks: Record<string, number> = {};
    for (const m of members) ranks[m.rank] = (ranks[m.rank] ?? 0) + 1;
    log.push(`## Guild roster`, ``, `Members: ${members.length}. Count per rank: ${JSON.stringify(ranks)}`, ``);
    log.push("First member:", "```", shape(members[0], 4), "```", ``);
  } else {
    log.push(`## Guild roster`, ``, `No guild link on the profile and no GUILD_NAME given.`, ``);
  }
  log.push(`## Journal`, ``, `journal-instance index lists ${instances.length} instances; raid name matches: ${raidInst.map((x) => JSON.stringify(x.name)).join(", ") || "none"}`, ``);
  log.push(`Total API requests: ${api.requestCount}`);

  await writeFile(`${OUT}/SUMMARY.md`, log.join("\n") + "\n");
  console.log(`\nWrote ${OUT}/SUMMARY.md (${api.requestCount} requests)`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

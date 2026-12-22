/** Temporary: what does Blizzard say about the spell power of caster weapons? Prints item facts only, never who wears them. */
import { readFileSync } from "node:fs";
import { BlizzardClient } from "../sync/blizzard.js";

type Json = any;
const api = BlizzardClient.fromEnv();
const guild = JSON.parse(readFileSync("config/guild.json", "utf8"));
const show = (label: string, it: Json) => {
  if (!it) return console.log(`${label}: nothing`);
  const { stats, spells, weapon } = it;
  const en = (v: Json): Json => (v && typeof v === "object" && "en_GB" in v ? v.en_GB : Array.isArray(v) ? v.map(en) : v && typeof v === "object" ? Object.fromEntries(Object.entries(v).filter(([k]) => k !== "key").map(([k, x]) => [k, en(x)])) : v);
  console.log(`${label} ${en(it.name)} keys=${Object.keys(it).join(",")}`);
  console.log(`   weapon=${JSON.stringify(en(weapon))}`);
  console.log(`   stats=${JSON.stringify((stats ?? []).map((s: Json) => [s.type?.type, s.value, en(s.display?.display_string)]))}`);
  console.log(`   spells=${JSON.stringify((spells ?? []).map((s: Json) => en(s.description)))}`);
};

const ids = [13964, 22383, 18321, 13360, 18491, 18717, 13161, 13249, 22332, 276632, 278454, 278664, 278209, 278668, 276404, 278223, 274998, 287034, 20035];
for (const id of ids) {
  const r = await api.item(id);
  if (!r.ok) console.log(`static ${id}: HTTP ${r.status}`);
  else {
    console.log(`static ${id}: top-level keys=${Object.keys(r.data as Json).join(",")}`);
    show(`static ${id}`, (r.data as Json).preview_item);
  }
}
const roster = await api.guildRoster(`/data/wow/guild/${encodeURIComponent(guild.guildSlug)}`);
const members: Json[] = (roster.data as Json)?.members ?? [];
console.log(`roster: member keys=${Object.keys(members[0] ?? {}).join(",")} character keys=${Object.keys(members[0]?.character ?? {}).join(",")}; ids are numbers: ${members.filter((m) => typeof m.character?.id === "number").length}/${members.length}`);
const seen = new Set<number>();
let sameId = 0, readable = 0;
for (const m of members.filter((x) => (x.character?.level ?? 0) >= 60)) {
  const slug = encodeURIComponent(String(m.character.slug ?? "").toLocaleLowerCase("fr-FR"));
  const eq = await api.characterEquipment(slug);
  if (!eq.ok) continue;
  readable++;
  if ((eq.data as Json).character?.id === m.character.id) sameId++;
  for (const it of (eq.data as Json).equipped_items ?? []) {
    if (!ids.includes(it.item?.id) || seen.has(it.item.id)) continue;
    seen.add(it.item.id);
    show(`worn ${it.item.id}`, it);
  }
}
console.log(`roster id = character id for ${sameId} of ${readable}`);

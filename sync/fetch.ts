/**
 * Everything the sync asks Blizzard: the guild's roster, each raider's gear and talents, item stats, icons.
 * The repository and its logs are public, so nothing here prints or returns a player's name in a message:
 * problems are reported as counts.
 */
import { itemFromPayload, l10n, mergeItem } from "./catalog.js";
import { readTalents } from "./specs.js";
import { equipSlotOf } from "../shared/gamedata.js";
import type { ApiResult, BlizzardClient } from "./blizzard.js";
import type { CatalogItem, RaiderInput, WornItem } from "../shared/types.js";

type Json = any; // Raw Blizzard payloads

/** config/guild.json */
export interface GuildConfig {
  region: string;
  guildName: string;
  guildSlug: string;
  raiderRanks: number[];
  minLevel: number;
  extraRaiders: string[];
  excludeRaiders: string[];
  specOverrides: Record<string, string>;
}

/** The part of the Blizzard client the guild needs. */
export type GuildApi = Pick<BlizzardClient, "guild" | "guildRoster" | "character" | "characterEquipment" | "characterSpecializations" | "characterMedia">;
export type ItemApi = Pick<BlizzardClient, "item" | "itemMedia">;

export interface GuildRead {
  ok: true;
  name?: string;
  memberCount: number;
  raiders: RaiderInput[];
  /** Equipment answers, other max-level members' included: the best source of item stats. */
  payloads: Json[];
  errors: string[];
}
export interface GuildFailure {
  ok: false;
  error: string;
}

/** Re-ask Blizzard daily for the items it didn't know. */
const ITEM_RETRY_DAYS = 1;
const PARALLEL = 4; // the client also spaces its calls

const lower = (slug: string) => slug.toLocaleLowerCase("fr-FR");

/** Runs tasks a few at a time, results in the order of the list. */
async function pool<T, R>(list: T[], fn: (x: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(list.length);
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(PARALLEL, list.length) }, async () => {
    while (next < list.length) {
      const i = next++;
      out[i] = await fn(list[i]);
    }
  }));
  return out;
}

/** Who raids: max-level members of the raider ranks, plus and minus the officers' exceptions. */
export function pickRaiders(members: Json[], cfg: GuildConfig): { raiders: { slug: string; rank: number }[]; others: string[] } {
  const slugOf = (m: Json) => lower(String(m.character.slug ?? `${m.character.name}-${m.character.surname}`));
  const exclude = new Set(cfg.excludeRaiders.map(lower));
  const ranks = new Map(members.map((m) => [slugOf(m), m.rank as number]));
  const maxLevel = members.filter((m) => (m.character.level ?? 0) >= cfg.minLevel).map(slugOf);
  const raiders = new Set(maxLevel.filter((s) => cfg.raiderRanks.includes(ranks.get(s)!) && !exclude.has(s)));
  for (const s of cfg.extraRaiders) raiders.add(lower(s));
  return {
    raiders: [...raiders].map((slug) => ({ slug, rank: ranks.get(slug) ?? 99 })),
    others: maxLevel.filter((s) => !raiders.has(s)),
  };
}

/** One raider, from Blizzard's four answers. */
export function readRaider(
  ref: { slug: string; rank: number },
  { profile: p, equipment, specs, media }: { profile: Json; equipment: Json; specs: Json | null; media: Json | null },
  now: string,
): RaiderInput {
  const gear: WornItem[] = [];
  for (const it of equipment.equipped_items ?? []) {
    const slot = equipSlotOf(it.slot?.type ?? "");
    if (!slot || !it.item?.id) continue;
    const enchant = it.enchantments?.find((e: Json) => e.enchantment_slot?.type === "PERMANENT") ?? it.enchantments?.[0];
    gear.push({ slot, itemId: it.item.id, ...(enchant?.display_string ? { enchant: l10n(enchant.display_string) } : {}) });
  }
  const groups: Json[] = specs?.specialization_groups ?? [];
  const active = groups.find((g) => g.is_active) ?? groups[0];
  const avatar = media?.assets?.find((a: Json) => a.key === "avatar")?.value;
  return {
    id: p.id, slug: ref.slug, name: p.name, surname: p.surname ?? "", level: p.level ?? 60, rank: ref.rank, classId: p.character_class?.id,
    talentPoints: (active?.specializations ?? []).map((s: Json) => ({ name: l10n(s.specialization_name ?? s.specialization?.name), points: s.spent_points ?? 0 })),
    talents: readTalents(active),
    gear, ...(avatar ? { avatar } : {}), updatedAt: now, stale: false,
  };
}

/** The roster and everyone's gear. A raider Blizzard can't read keeps what `previous` knew, marked stale. */
export async function fetchGuild(api: GuildApi, cfg: GuildConfig, previous: RaiderInput[], now: string): Promise<GuildRead | GuildFailure> {
  const guildPath = `/data/wow/guild/${encodeURIComponent(cfg.guildSlug)}`;
  const guild = await api.guild(guildPath);
  const roster = await api.guildRoster(guildPath);
  if (!roster.ok) return { ok: false, error: `Guild roster failed (HTTP ${roster.status})` };
  const members: Json[] = (roster.data as Json)?.members ?? [];
  const picked = pickRaiders(members, cfg);
  if (!picked.raiders.length) return { ok: false, error: "Guild roster has no raiders" };

  const payloads: Json[] = [];
  const unknown = new Map<number, number>(); // HTTP status -> raiders we know nothing about
  const read = await pool(picked.raiders, async (ref): Promise<RaiderInput | null> => {
    const slug = encodeURIComponent(ref.slug);
    const [profile, equipment] = [await api.character(slug), await api.characterEquipment(slug)] as ApiResult<Json>[];
    if (!profile.ok || !equipment.ok) {
      const known = previous.find((r) => r.slug === ref.slug);
      if (known) return { ...known, rank: ref.rank, stale: true };
      const status = profile.ok ? equipment.status : profile.status;
      unknown.set(status, (unknown.get(status) ?? 0) + 1);
      return null;
    }
    const specs = await api.characterSpecializations(slug);
    const media = await api.characterMedia(slug);
    payloads.push(equipment.data);
    return readRaider(ref, { profile: profile.data, equipment: equipment.data, specs: specs.data, media: media.data }, now);
  });
  await pool(picked.others, async (slug) => {
    const equipment = await api.characterEquipment(encodeURIComponent(slug));
    if (equipment.ok) payloads.push(equipment.data);
  });

  const raiders = read.filter((r): r is RaiderInput => r !== null);
  return {
    ok: true, raiders, payloads,
    name: (guild.data as Json)?.name, memberCount: (guild.data as Json)?.member_count ?? members.length,
    errors: [...unknown].map(([status, n]) => `${n} raider${n > 1 ? "s" : ""} could not be read and ${n > 1 ? "have" : "has"} no earlier data (HTTP ${status})`),
  };
}

/** Adds worn items to the catalog; returns their IDs. */
export function addWornItems(catalog: Map<number, CatalogItem>, payloads: Json[]): Set<number> {
  const worn = new Set<number>();
  for (const it of payloads.flatMap((p) => p.equipped_items ?? [])) {
    const item = itemFromPayload(it, "equipment");
    if (!item.id) continue;
    worn.add(item.id);
    catalog.set(item.id, mergeItem(catalog.get(item.id), item));
  }
  return worn;
}

/** Blizzard's item API, for the items whose stats or level we miss. It lacks most new Forever items. */
export async function fetchItems(api: ItemApi, catalog: Map<number, CatalogItem>, ids: Set<number>, misses: Record<string, string>, now: string): Promise<void> {
  const retryAfter = Date.parse(now) - ITEM_RETRY_DAYS * 86400_000;
  const need = [...ids].filter((id) => {
    const c = catalog.get(id);
    if (c && c.origin !== "manual" && !c.statsUnknown && c.itemLevel) return false;
    return !misses[id] || Date.parse(misses[id]) <= retryAfter;
  });
  await pool(need, async (id) => {
    const r = await api.item(id);
    if (!r.ok) {
      misses[id] = now;
      return;
    }
    delete misses[id];
    const d = r.data as Json;
    const old = catalog.get(id);
    if (!old || ["manual", "static", "atlasloot", "guide", "logs"].includes(old.origin)) {
      catalog.set(id, mergeItem(old, itemFromPayload({ ...d.preview_item, item: { id } }, "static", { itemLevel: d.level })));
    } else {
      old.itemLevel = d.level ?? old.itemLevel;
    }
  });
}

export async function fetchIcons(api: ItemApi, catalog: Map<number, CatalogItem>): Promise<void> {
  await pool([...catalog.values()].filter((i) => !i.icon), async (item) => {
    const r = await api.itemMedia(item.id);
    const icon = (r.data as Json)?.assets?.find((a: Json) => a.key === "icon")?.value;
    if (icon) item.icon = icon;
  });
}

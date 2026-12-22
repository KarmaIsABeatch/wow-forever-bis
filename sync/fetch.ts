/**
 * Everything the sync asks Blizzard: the guild's roster, each raider's gear and talents, item stats, icons.
 * The repository and its logs are public, so nothing here prints or returns a player's name in a message:
 * problems are reported as counts.
 */
import { itemFromPayload, l10n, mergeItem } from "./catalog.js";
import { readTalents } from "./specs.js";
import { equipSlotOf } from "../shared/gamedata.js";
import type { ApiResult, BlizzardClient } from "./blizzard.js";
import type { CatalogItem, RaiderInput, TalentSetup, WornItem } from "../shared/types.js";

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
/** Rank of a raider the officers added by name (extraRaiders) who isn't in the guild. */
const NOT_IN_GUILD = 99;

const lower = (slug: string) => slug.toLocaleLowerCase("fr-FR");
const answer = (status: number) => (status ? `HTTP ${status}` : "no answer");
const raidersText = (n: number) => `${n} raider${n > 1 ? "s" : ""}`;

/** Counts of raiders per HTTP status, for messages that never name anyone. */
class Tally {
  private readonly counts = new Map<number, number>();
  add(status: number) {
    this.counts.set(status, (this.counts.get(status) ?? 0) + 1);
  }
  messages(text: (n: number, status: string) => string): string[] {
    return [...this.counts].map(([status, n]) => text(n, answer(status)));
  }
}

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

const slugOf = (m: Json) => lower(String(m.character.slug ?? `${m.character.name}-${m.character.surname}`));

/** A raider to read. The id comes with the roster and survives a new name. */
export interface RaiderRef {
  slug: string;
  rank: number;
  id?: number;
}

/** Who raids: max-level members of the raider ranks, plus and minus the officers' exceptions. */
export function pickRaiders(members: Json[], cfg: GuildConfig): { raiders: RaiderRef[]; others: string[] } {
  const exclude = new Set(cfg.excludeRaiders.map(lower));
  const ranks = new Map(members.map((m) => [slugOf(m), m.rank as number]));
  const ids = new Map(members.map((m) => [slugOf(m), m.character.id as number | undefined]));
  const maxLevel = members.filter((m) => (m.character.level ?? 0) >= cfg.minLevel).map(slugOf);
  const raiders = new Set(maxLevel.filter((s) => cfg.raiderRanks.includes(ranks.get(s)!) && !exclude.has(s)));
  for (const s of cfg.extraRaiders) raiders.add(lower(s));
  return {
    raiders: [...raiders].map((slug) => ({ slug, rank: ranks.get(slug) ?? NOT_IN_GUILD, ...(ids.get(slug) ? { id: ids.get(slug) } : {}) })),
    others: maxLevel.filter((s) => !raiders.has(s)),
  };
}

const readSetup = (group: Json): TalentSetup => ({
  talentPoints: (group?.specializations ?? []).map((s: Json) => ({ name: l10n(s.specialization_name ?? s.specialization?.name), points: s.spent_points ?? 0 })),
  talents: readTalents(group),
});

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
  const second = groups.filter((g) => g !== active).map(readSetup).find((s) => s.talentPoints.some((t) => t.points > 0));
  const asset = (key: string): string | undefined => media?.assets?.find((a: Json) => a.key === key)?.value;
  const [avatar, picture] = [asset("avatar"), asset("main-raw")];
  return {
    id: p.id, slug: ref.slug, name: p.name, surname: p.surname ?? "", level: p.level ?? 60, rank: ref.rank, classId: p.character_class?.id,
    ...readSetup(active), ...(second ? { second } : {}),
    gear, ...(avatar ? { avatar } : {}), ...(picture ? { picture } : {}), updatedAt: now, stale: false,
  };
}

/**
 * The roster and everyone's gear. A raider Blizzard can't read keeps what `previous` knew, marked stale; talents
 * and portrait it doesn't answer stay as they were. A roster without most of the raiders we know is a failure.
 */
export async function fetchGuild(api: GuildApi, cfg: GuildConfig, previous: RaiderInput[], now: string): Promise<GuildRead | GuildFailure> {
  const guildPath = `/data/wow/guild/${encodeURIComponent(cfg.guildSlug)}`;
  const guild = await api.guild(guildPath);
  const roster = await api.guildRoster(guildPath);
  if (!roster.ok) return { ok: false, error: `Guild roster failed (${answer(roster.status)})` };
  const members: Json[] = (roster.data as Json)?.members ?? [];
  const picked = pickRaiders(members, cfg);
  if (!members.length || !picked.raiders.length) return { ok: false, error: "Guild roster has no raiders" };
  // Someone who changed name keeps their id; whoever has the name today comes second
  const knownAs = (ref: RaiderRef) => previous.find((r) => r.id === ref.id) ?? previous.find((r) => r.slug === ref.slug);
  const inGuild = previous.filter((r) => r.rank !== NOT_IN_GUILD);
  const present = inGuild.filter((r) => members.some((m) => m.character.id === r.id || slugOf(m) === r.slug)).length;
  if (present < inGuild.length / 2) {
    return { ok: false, error: `Guild roster has only ${present} of our ${inGuild.length} raiders. If that is right, delete data/raiders.json and run again` };
  }

  const payloads: Json[] = [];
  const [unread, noTalents, guessed] = [new Tally(), new Tally(), new Tally()];
  const read = await pool(picked.raiders, async (ref): Promise<RaiderInput | null> => {
    const slug = encodeURIComponent(ref.slug);
    const before = knownAs(ref);
    const [profile, equipment] = [await api.character(slug), await api.characterEquipment(slug)] as ApiResult<Json>[];
    if (!profile.ok || !equipment.ok) {
      if (before) return { ...before, slug: ref.slug, rank: ref.rank, stale: true };
      unread.add(profile.ok ? equipment.status : profile.status);
      return null;
    }
    const specs = await api.characterSpecializations(slug);
    const media = await api.characterMedia(slug);
    payloads.push(equipment.data);
    const r = readRaider(ref, { profile: profile.data, equipment: equipment.data, specs: specs.data, media: media.data }, now);
    if (!media.ok && before) Object.assign(r, { ...(before.avatar ? { avatar: before.avatar } : {}), ...(before.picture ? { picture: before.picture } : {}) });
    if (!specs.ok) {
      (before ? noTalents : guessed).add(specs.status);
      if (before) Object.assign(r, { talentPoints: before.talentPoints, talents: before.talents, ...(before.second ? { second: before.second } : {}) });
    }
    return r;
  });
  await pool(picked.others, async (slug) => {
    const equipment = await api.characterEquipment(encodeURIComponent(slug));
    if (equipment.ok) payloads.push(equipment.data);
  });

  const raiders = read.filter((r): r is RaiderInput => r !== null);
  const strangers = cfg.excludeRaiders.filter((s) => !members.some((m) => slugOf(m) === lower(s))).length;
  return {
    ok: true, raiders, payloads,
    name: (guild.data as Json)?.name, memberCount: (guild.data as Json)?.member_count ?? members.length,
    errors: [
      ...unread.messages((n, status) => `${raidersText(n)} could not be read and ${n > 1 ? "have" : "has"} no earlier data (${status})`),
      ...noTalents.messages((n, status) => `The talents of ${raidersText(n)} could not be read: the site keeps the earlier ones (${status})`),
      ...guessed.messages((n, status) => `The talents of ${raidersText(n)} could not be read and there are no earlier ones: their spec is a guess (${status})`),
      ...(strangers ? [`config/guild.json: ${strangers} name${strangers > 1 ? "s" : ""} in excludeRaiders ${strangers > 1 ? "are" : "is"} not in the guild`] : []),
    ],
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

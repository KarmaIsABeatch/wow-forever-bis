/**
 * Scoring, BiS and upgrade logic. Pure functions: no API calls, easy to test.
 *
 * Item score   = Σ(stat × weight) + armor × ARMOR + weapon DPS term + manual bonus (config/item-bonus.json)
 *                (a weapon held in the off hand uses OFFHAND_DPS when the spec sets it)
 * Upgrade gain = score(candidate) − score(what it would replace), then corrected for caps:
 *                hit / expertise / defense past the spec's cap count `after` × their weight
 *   rings/trinkets: replace the weaker one (or the one sharing a unique/limit category)
 *   weapons: 2H vs main-hand + off-hand; shield tanks keep a one-hand weapon and a shield
 *   a worn BiS piece stays: only the other ring, trinket or hand can change
 *   unknown when a weapon's spell power is missing and the spec counts it (see completeWorn)
 * Armor pieces are the class's own armor type (plate for warriors and paladins...), pieces with a spell bonus
 * go to specs that count it, fighters' pieces to fighters; except items of the spec's guide list or that top
 * players of the spec wear. Tanks also weigh the armor value (ARMOR).
 * BiS          = the spec's guide list (config/bis, e.g. Icy Veins) when there is one; the score fills
 *                the slots it leaves empty, and picks everything for specs without a list.
 */
import type {
  BisSlot, CapGroup, CatalogItem, EquipSlot, SlotGroup, UpgradeEntry,
} from "../shared/types.js";
import {
  CAP_STATS, STAT_ALIASES, canDualWield, canEquip, groupOfSlot, isFighterStat, isMainHandCapable, isOffHandOnly, isPreferredArmor,
  isSpellBonus, isTwoHand, slotGroupOf,
} from "../shared/gamedata.js";

export type Weights = Record<string, number>;
export type BonusTable = Record<string, Record<string, number>>; // itemId -> { all | specKey: bonus }
export type CuratedBis = Partial<Record<SlotGroup, number[]>>;
/** Score of an item for one character; `asOffHand` for a weapon held in the off hand. */
export type Scorer = (item: CatalogItem | undefined, asOffHand?: boolean) => number;

const QUALITY_RANK: Record<string, number> = { POOR: 0, COMMON: 1, UNCOMMON: 2, RARE: 3, EPIC: 4, LEGENDARY: 5, ARTIFACT: 6, HEIRLOOM: 2 };

/** Weight of a stat; old percent stats (HIT_PCT...) are read as rating points. */
export function weightOf(weights: Weights, stat: string): number {
  const w = weights[stat];
  if (w !== undefined) return w;
  const alias = STAT_ALIASES[stat];
  return alias ? (weights[alias[0]] ?? 0) * alias[1] : 0;
}

export function scoreItem(item: CatalogItem, weights: Weights, specKey: string, bonus: BonusTable = {}, asOffHand = false): number {
  let s = 0;
  for (const [stat, value] of Object.entries(item.stats)) s += value * weightOf(weights, stat);
  if (item.armor && weights.ARMOR) s += item.armor * weights.ARMOR;
  if (item.weapon) {
    const group = slotGroupOf(item.inventoryType);
    const w = group === "ranged" ? weights.RANGED_DPS ?? 0
      : asOffHand && weights.OFFHAND_DPS !== undefined ? weights.OFFHAND_DPS
      : weights.WEAPON_DPS ?? 0;
    s += item.weapon.dps * w;
  }
  const b = bonus[String(item.id)];
  if (b) s += b[specKey] ?? b.all ?? 0;
  return Math.round(s * 10) / 10;
}

/** One capped stat for one character. */
export interface CapState {
  group: CapGroup;
  cap: number;
  /** Share of the weight the stat keeps past the cap (0..1). */
  after: number;
  /** Total now: base + talents + equipped gear (in %, or defense skill). */
  current: number;
  /** Weight of 1% (or 1 defense skill). */
  perUnit: number;
}

/** Everything needed to evaluate items for one character. */
export interface CharContext {
  classId: number;
  level: number;
  specKey: string;
  weights: Weights;
  bonus: BonusTable;
  equipped: Partial<Record<EquipSlot, CatalogItem>>;
  caps?: CapState[];
  /** Tank who keeps a one-hand weapon and a shield (no two-handers, no other off-hands). */
  shield?: boolean;
  /** Items this spec can wear for sure: its guide lists them, or its top players wear them. */
  provenOk?: Set<number>;
  /** BiS pieces they wear: they stay. */
  keep?: Set<number>;
}

/** How much of a capped stat an item gives (in %, or defense skill). */
export function capAmount(item: CatalogItem | undefined, group: CapGroup): number {
  if (!item) return 0;
  let n = 0;
  for (const [stat, per] of Object.entries(CAP_STATS[group])) n += (item.stats[stat] ?? 0) * per;
  return n;
}

/** Weight of 1% (or 1 defense skill) of a capped stat, from the spec's weights. */
export function capUnitWeight(weights: Weights, group: CapGroup): number {
  const [stat, per] = Object.entries(CAP_STATS[group])[0];
  return weightOf(weights, stat) / per;
}

/**
 * Correction to add to a plain score difference when `add` replaces `remove`:
 * the part of a capped stat that ends up past the cap only counts `after` × its weight.
 */
export function capAdjust(ctx: CharContext, add: (CatalogItem | undefined)[], remove: (CatalogItem | undefined)[]): number {
  let adj = 0;
  for (const c of ctx.caps ?? []) {
    if (c.after >= 1 || !c.perUnit) continue;
    const a = add.reduce((n, it) => n + capAmount(it, c.group), 0);
    const r = remove.reduce((n, it) => n + capAmount(it, c.group), 0);
    if (!a && !r) continue;
    const f = (x: number) => Math.min(x, c.cap) + c.after * Math.max(x - c.cap, 0);
    const counted = f(c.current - r + a) - f(c.current);
    adj += c.perUnit * (counted - (a - r));
  }
  return adj;
}

const SIMPLE_SLOT: Partial<Record<SlotGroup, EquipSlot>> = {
  head: "head", neck: "neck", shoulder: "shoulder", back: "back", chest: "chest", wrist: "wrist",
  hands: "hands", waist: "waist", legs: "legs", feet: "feet", ranged: "ranged",
};

export function makeScorer(ctx: CharContext): Scorer {
  const cache = new Map<number, number>();
  const offHandWeight = ctx.weights.OFFHAND_DPS !== undefined;
  return (item, asOffHand = false) => {
    if (!item) return 0;
    const oh = asOffHand && offHandWeight && !!item.weapon;
    const key = oh ? -item.id : item.id;
    let v = cache.get(key);
    if (v === undefined) {
      v = scoreItem(item, ctx.weights, ctx.specKey, ctx.bonus, oh);
      cache.set(key, v);
    }
    return v;
  };
}

const countsSpells = (ctx: CharContext) => weightOf(ctx.weights, "SPELL_POWER") > 0 || weightOf(ctx.weights, "SPELL_HEALING_DONE") > 0;
const countsFights = (ctx: CharContext) => ["STRENGTH", "AGILITY", "ATTACK_POWER"].some((s) => weightOf(ctx.weights, s) > 0);

/** The spell bonus a caster takes the item for: its biggest one. */
const spellBonusOf = (item: CatalogItem): string | undefined =>
  Object.entries(item.stats).filter(([stat]) => isSpellBonus(stat)).sort((a, b) => b[1] - a[1])[0]?.[0];

/** Guild loot etiquette: no healing staff for a bear, no agility ring for a mage. */
function madeForSpec(ctx: CharContext, item: CatalogItem): boolean {
  if (item.spellPowerUnknown) return countsSpells(ctx);
  const spell = spellBonusOf(item);
  const fighter = Object.keys(item.stats).some(isFighterStat);
  if (spell && !fighter) return weightOf(ctx.weights, spell) > 0;
  return !!spell || !fighter || countsFights(ctx);
}

/**
 * Class, armor type, kind of stats and (for shield tanks) weapon rules. Armor pieces must be the class's own type
 * (guild loot etiquette), unless the guide lists the item or top players of the spec wear it (ctx.provenOk).
 */
export function fitsCharacter(ctx: CharContext, item: CatalogItem): boolean {
  if (!ctx.provenOk?.has(item.id) && !(canEquip(ctx.classId, item) && isPreferredArmor(ctx.classId, item) && madeForSpec(ctx, item))) return false;
  if (ctx.shield && slotGroupOf(item.inventoryType) === "weapons") {
    if (isTwoHand(item.inventoryType)) return false;
    if (isOffHandOnly(item.inventoryType) && item.inventoryType !== "SHIELD") return false;
  }
  return true;
}

export function isEligible(ctx: CharContext, item: CatalogItem): boolean {
  if (!slotGroupOf(item.inventoryType)) return false;
  if ((QUALITY_RANK[item.quality] ?? 0) < QUALITY_RANK.UNCOMMON) return false;
  if (item.requiredLevel && item.requiredLevel > Math.max(ctx.level, 60)) return false;
  return fitsCharacter(ctx, item);
}

function sameUniqueGroup(a: CatalogItem, b: CatalogItem): boolean {
  if (a.id === b.id) return !!(a.uniqueEquipped || a.limitCategory);
  return !!a.limitCategory && a.limitCategory === b.limitCategory;
}

type Held = [item: CatalogItem | undefined, asOffHand: boolean];

export interface Upgrade {
  /** Score difference; only a lower or upper bound when `unknown`. */
  gain: number;
  /** A weapon's spell power is missing, so the gain can't be told. */
  unknown: boolean;
  replaces: number[];
  slot: SlotGroup;
}

/**
 * Gain from equipping `item` compared to what the character wears now. `isBis`: a BiS piece they miss.
 * Returns null when the item doesn't fit any slot for this character, or could only replace a BiS piece.
 */
export function upgradeFor(ctx: CharContext, item: CatalogItem, score: Scorer = makeScorer(ctx), isBis = false): Upgrade | null {
  const group = slotGroupOf(item.inventoryType);
  if (!group || !fitsCharacter(ctx, item)) return null;
  const eq = ctx.equipped;
  const stays = (it: CatalogItem | undefined) => !!it && !!ctx.keep?.has(it.id);
  const swap = (add: Held[], remove: Held[]): Upgrade => {
    const [added, removed] = [add, remove].map((l) => l.map((h) => h[0]).filter((x): x is CatalogItem => !!x));
    const gain = add.reduce((n, [it, oh]) => n + score(it, oh), 0) - remove.reduce((n, [it, oh]) => n + score(it, oh), 0) + capAdjust(ctx, added, removed);
    return { gain: round(gain), unknown: countsSpells(ctx) && [...added, ...removed].some((i) => i.spellPowerUnknown), replaces: removed.map((i) => i.id), slot: group };
  };
  /** Already worn: we never suggest a second copy (the catalog can't tell how many they own). */
  const same = (): Upgrade => ({ gain: 0, unknown: false, replaces: [item.id], slot: group });

  const simple = SIMPLE_SLOT[group];
  if (simple) {
    const cur = eq[simple];
    if (cur?.id === item.id) return same();
    return stays(cur) && !isBis ? null : swap([[item, false]], [[cur, false]]);
  }

  if (group === "finger" || group === "trinket") {
    const held = [eq[`${group}_1` as EquipSlot], eq[`${group}_2` as EquipSlot]];
    if (held.some((x) => x?.id === item.id)) return same();
    // It replaces the one it conflicts with, else the one that isn't BiS, else the weaker one
    const conflict = held.find((x) => x && sameUniqueGroup(item, x));
    const free = held.filter((x) => !stays(x));
    const [a, b] = free.length ? free : held;
    const target = conflict ?? (free.length === 1 || score(a) <= score(b) ? a : b);
    return stays(target) && !isBis ? null : swap([[item, false]], [[target, false]]);
  }

  // Weapons
  const mh = eq.main_hand;
  const oh = eq.off_hand;
  const mhIs2H = !!mh && isTwoHand(mh.inventoryType);
  if (item.id === mh?.id || item.id === oh?.id) return same();
  const curOh: CatalogItem | undefined = mhIs2H ? undefined : oh;
  const asMain: [Held[], Held[]] = [[[item, false]], [[mh, false]]]; // a two-hander it replaces leaves the off hand empty
  const asOff: [Held[], Held[]] = [[[item, true]], [[oh, true]]];
  const dual = canDualWield(ctx.classId) && !mhIs2H;

  const ways: [Held[], Held[]][] = [];
  if (isTwoHand(item.inventoryType)) ways.push([[[item, false]], [[mh, false], [curOh, true]]]);
  else if (item.inventoryType === "WEAPONOFFHAND" ? dual : isOffHandOnly(item.inventoryType) && !mhIs2H) ways.push(asOff);
  else if (isMainHandCapable(item.inventoryType)) {
    ways.push(asMain);
    if (item.inventoryType === "WEAPON" && dual && !ctx.shield) ways.push(asOff);
  }
  const gentle = ways.filter(([, remove]) => !remove.some(([it]) => stays(it)));
  const options = (gentle.length || !isBis ? gentle : ways).map(([add, remove]) => swap(add, remove));
  return options.length ? options.reduce((x, y) => (y.gain > x.gain ? y : x)) : null;
}

/**
 * True when an unknown gain is still worth a place at the end of the list: a higher item level than what it
 * replaces, and a spell bonus the spec counts.
 */
function mayHelp(ctx: CharContext, item: CatalogItem, u: Upgrade): boolean {
  if (!u.unknown || u.gain <= 0) return false;
  const spell = spellBonusOf(item);
  const worn = Object.values(ctx.equipped).filter((i) => i && u.replaces.includes(i.id)).map((i) => i!.itemLevel ?? 0);
  return !!spell && weightOf(ctx.weights, spell) > 0 && (item.itemLevel ?? 0) > (worn.length ? Math.min(...worn) : 0);
}

/**
 * Pick BiS items per slot. The spec's guide list (config/bis) wins: its items are taken as they are,
 * even when we don't know their stats yet (`lookup` finds them in the whole catalog). Slots the guide
 * leaves empty, and specs without a guide list, get the best-scoring item of the pool.
 */
export function computeBis(
  ctx: CharContext,
  pool: CatalogItem[],
  guide: CuratedBis = {},
  score: Scorer = makeScorer(ctx),
  lookup: (id: number) => CatalogItem | undefined = (id) => pool.find((i) => i.id === id),
): BisSlot[] {
  const eligible = pool.filter((i) => isEligible(ctx, i));
  const byGroup = new Map<SlotGroup, CatalogItem[]>();
  for (const it of eligible) {
    const g = slotGroupOf(it.inventoryType)!;
    if (!byGroup.has(g)) byGroup.set(g, []);
    byGroup.get(g)!.push(it);
  }
  const eqIds = new Set(Object.values(ctx.equipped).map((i) => i?.id));
  // Best score first; on a tie, what the character already wears (no sidegrades)
  const byScore = (asOffHand = false) => (a: CatalogItem, b: CatalogItem) =>
    score(b, asOffHand) - score(a, asOffHand) || Number(eqIds.has(b.id)) - Number(eqIds.has(a.id));
  const ranked = (g: SlotGroup): CatalogItem[] => [...(byGroup.get(g) ?? [])].sort(byScore());
  const fromGuide = (g: SlotGroup): CatalogItem[] =>
    (guide[g] ?? []).map((id) => lookup(id)).filter((x): x is CatalogItem => !!x);

  const out: BisSlot[] = [];
  const push = (slot: EquipSlot, it: CatalogItem | undefined, curated: boolean) =>
    out.push({ slot, itemId: it?.id ?? null, worn: !!it && eqIds.has(it.id), curated: !!it && curated });

  for (const [g, slot] of Object.entries(SIMPLE_SLOT) as [SlotGroup, EquipSlot][]) {
    const pick = fromGuide(g)[0];
    push(slot, pick ?? ranked(g)[0], !!pick);
  }

  for (const g of ["finger", "trinket"] as const) {
    const listed = fromGuide(g);
    const r = ranked(g);
    const first = listed[0] ?? r[0];
    const second = listed[1] ?? (first ? r.find((i) => i !== first && !sameUniqueGroup(first, i)) : undefined);
    push(`${g}_1`, first, !!listed[0]);
    push(`${g}_2`, second, !!listed[1]);
  }

  // Weapons: the guide's main hand (+ off hand), else best 2H vs best main hand + best off hand
  const w = ranked("weapons");
  const dual = canDualWield(ctx.classId) && !ctx.shield;
  const mains = w.filter((i) => i.inventoryType === "WEAPON" || i.inventoryType === "WEAPONMAINHAND");
  const offs = (mainId?: number) =>
    w.filter((i) =>
      (isOffHandOnly(i.inventoryType) && (i.inventoryType !== "WEAPONOFFHAND" || dual)) ||
      (dual && i.inventoryType === "WEAPON" && (i.id !== mainId || !i.uniqueEquipped)),
    ).sort(byScore(true));
  const listed = fromGuide("weapons");
  if (listed.length) {
    const [mh, oh] = listed;
    push("main_hand", mh, true);
    if (!isTwoHand(mh.inventoryType)) {
      // A main hand we only know by name might be a two-hander: no off hand from the score then
      const fill = oh || mh.statsUnknown ? undefined : offs(mh.id).find((i) => i !== mh);
      push("off_hand", oh ?? fill, !!oh);
    }
  } else {
    const best2H = w.find((i) => isTwoHand(i.inventoryType));
    const bestMain = mains[0];
    // The catalog holds one record per item, so we never suggest two copies of the same weapon
    const ohOther = offs(bestMain?.id).find((i) => i !== bestMain);
    const pair = score(bestMain) + score(ohOther, true);
    if (best2H && score(best2H) >= pair) {
      push("main_hand", best2H, false);
    } else {
      push("main_hand", bestMain, false);
      push("off_hand", ohOther, false);
    }
  }
  return out;
}

/** Order of candidates and wishes: BiS first, then the biggest gain. An unknown gain counts as zero. */
export function byPriority(a: { bis: boolean; gain: number | null }, b: { bis: boolean; gain: number | null }): number {
  return Number(b.bis) - Number(a.bis) || (b.gain ?? 0) - (a.gain ?? 0);
}

/**
 * What a swap is worth to one raider, as shown on the site: the gain in % (null when it can't be told), or
 * nothing at all when it doesn't help. `share` turns a score difference into the gain; it gives null for a
 * raider whose gains mean nothing.
 */
export function worthOf(ctx: CharContext, item: CatalogItem, isBis: boolean, share: (gain: number) => number | null, score: Scorer): { gain: number | null; replaces: number[]; slot?: SlotGroup } | null {
  const u = upgradeFor(ctx, item, score, isBis);
  const gain = u && !item.statsUnknown && !u.unknown ? share(u.gain) : null;
  if (!isBis && !((gain ?? 0) > 0) && !(u && share(u.gain) !== null && mayHelp(ctx, item, u))) return null;
  return { gain, replaces: u?.replaces ?? [], slot: u?.slot };
}

/**
 * Everything worth getting: the BiS items the character doesn't wear, then the best upgrades of each
 * slot. Guide BiS items count even when our score rates them lower than what is worn, and those whose
 * gain can't be told are listed without one.
 */
export function computeWishlist(
  ctx: CharContext,
  pool: CatalogItem[],
  bis: BisSlot[],
  lookup: (id: number) => CatalogItem | undefined,
  share: (gain: number) => number | null,
  perSlot = 8,
  score: Scorer = makeScorer(ctx),
): UpgradeEntry[] {
  const worn = new Set(Object.values(ctx.equipped).map((i) => i?.id));
  const missing = new Set(bis.filter((b) => !b.worn && b.itemId !== null).map((b) => b.itemId!));
  const level = (e: UpgradeEntry) => lookup(e.itemId)?.itemLevel ?? 0;
  const order = (a: UpgradeEntry, b: UpgradeEntry) =>
    byPriority({ bis: a.isBis, gain: a.gain }, { bis: b.isBis, gain: b.gain }) || level(b) - level(a) || a.itemId - b.itemId;
  const out: UpgradeEntry[] = [];
  for (const id of missing) {
    const it = lookup(id);
    if (!it) continue;
    const { gain, replaces, slot } = worthOf(ctx, it, true, share, score)!;
    out.push({ itemId: id, slot: slot ?? groupOfSlot(bis.find((b) => b.itemId === id)!.slot), gain, replaces, isBis: true });
  }
  const others = new Map<SlotGroup, UpgradeEntry[]>();
  for (const it of pool) {
    if (worn.has(it.id) || missing.has(it.id) || !isEligible(ctx, it)) continue;
    const w = worthOf(ctx, it, false, share, score);
    if (!w?.slot) continue;
    if (!others.has(w.slot)) others.set(w.slot, []);
    others.get(w.slot)!.push({ itemId: it.id, slot: w.slot, gain: w.gain, replaces: w.replaces, isBis: false });
  }
  for (const list of others.values()) out.push(...list.sort(order).slice(0, perSlot));
  return out.sort(order);
}

const round = (n: number) => Math.round(n * 10) / 10;

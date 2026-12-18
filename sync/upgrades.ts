/**
 * Scoring, BiS and upgrade logic. Pure functions: no API calls, easy to test.
 *
 * Item score   = Σ(stat × weight) + armor × ARMOR + weapon DPS term + manual bonus (config/item-bonus.json)
 *                (a weapon held in the off hand uses OFFHAND_DPS when the spec sets it)
 * Upgrade gain = score(candidate) − score(what it would replace), then corrected for caps:
 *                hit / expertise / defense past the spec's cap count `after` × their weight
 *   rings/trinkets: replace the weaker one (or the one sharing a unique/limit category)
 *   weapons: 2H vs main-hand + off-hand; shield tanks keep a one-hand weapon and a shield
 * Armor pieces are the class's own armor type (plate for warriors and paladins...), except items that
 * top players of the spec wear (Warcraft Logs); tanks also weigh the armor value (ARMOR).
 */
import type {
  BisSlot, CapGroup, CatalogItem, EquipSlot, SlotGroup, UpgradeEntry,
} from "../shared/types.js";
import {
  CAP_STATS, STAT_ALIASES, canDualWield, canEquip, isMainHandCapable, isOffHandOnly, isPreferredArmor, isTwoHand, slotGroupOf,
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
  /** Items of another armor type that are fine anyway (top players of the spec wear them). */
  offTypeOk?: Set<number>;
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

/**
 * Class, armor type and (for shield tanks) weapon rules. Armor pieces must be the class's own type
 * (guild loot etiquette), unless top players of the spec wear that item (ctx.offTypeOk).
 */
export function fitsCharacter(ctx: CharContext, item: CatalogItem): boolean {
  if (!canEquip(ctx.classId, item)) return false;
  if (!isPreferredArmor(ctx.classId, item) && !ctx.offTypeOk?.has(item.id)) return false;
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

/**
 * Gain from equipping `item` compared to what the character wears now.
 * Returns null when the item doesn't fit any slot for this character.
 */
export function upgradeFor(ctx: CharContext, item: CatalogItem, score: Scorer = makeScorer(ctx)): { gain: number; replaces: number[]; slot: SlotGroup } | null {
  const group = slotGroupOf(item.inventoryType);
  if (!group || !fitsCharacter(ctx, item)) return null;
  const eq = ctx.equipped;
  const gainOf = (add: Held[], remove: Held[]) =>
    add.reduce((n, [it, oh]) => n + score(it, oh), 0) -
    remove.reduce((n, [it, oh]) => n + score(it, oh), 0) +
    capAdjust(ctx, add.map((h) => h[0]), remove.map((h) => h[0]));
  const ids = (list: (CatalogItem | undefined)[]) => list.filter((x): x is CatalogItem => !!x).map((x) => x.id);

  const simple = SIMPLE_SLOT[group];
  if (simple) {
    const cur = eq[simple];
    if (cur?.id === item.id) return { gain: 0, replaces: [cur.id], slot: group };
    return { gain: round(gainOf([[item, false]], [[cur, false]])), replaces: ids([cur]), slot: group };
  }

  if (group === "finger" || group === "trinket") {
    const a = eq[`${group}_1` as EquipSlot];
    const b = eq[`${group}_2` as EquipSlot];
    // Already wearing it: we never suggest a second copy (the catalog can't tell how many they own)
    if (a?.id === item.id || b?.id === item.id) return { gain: 0, replaces: [item.id], slot: group };
    // Must replace an item it conflicts with
    const conflict = [a, b].find((x) => x && sameUniqueGroup(item, x));
    const target = conflict ?? (score(a) <= score(b) ? a : b);
    return { gain: round(gainOf([[item, false]], [[target, false]])), replaces: ids([target]), slot: group };
  }

  // Weapons
  const mh = eq.main_hand;
  const oh = eq.off_hand;
  const mhIs2H = !!mh && isTwoHand(mh.inventoryType);
  if (item.id === mh?.id || item.id === oh?.id) return { gain: 0, replaces: [item.id], slot: group };
  const curOh: CatalogItem | undefined = mhIs2H ? undefined : oh;

  const options: { gain: number; replaces: number[] }[] = [];
  const option = (add: Held[], remove: Held[]) =>
    options.push({ gain: gainOf(add, remove), replaces: ids(remove.map((h) => h[0])) });
  if (isTwoHand(item.inventoryType)) {
    option([[item, false]], [[mh, false], [curOh, true]]);
  } else if (isOffHandOnly(item.inventoryType)) {
    if (!mhIs2H) option([[item, true]], [[oh, true]]);
  } else if (isMainHandCapable(item.inventoryType)) {
    // As main hand (a two-hander it replaces leaves the off hand empty)
    option([[item, false]], [[mh, false]]);
    // As off-hand for dual wielders (one-hand "WEAPON" only)
    if (item.inventoryType === "WEAPON" && canDualWield(ctx.classId) && !mhIs2H && !ctx.shield) {
      option([[item, true]], [[oh, true]]);
    }
  } else if (item.inventoryType === "WEAPONOFFHAND" && canDualWield(ctx.classId) && !mhIs2H) {
    option([[item, true]], [[oh, true]]);
  }
  if (!options.length) return null;
  const best = options.reduce((x, y) => (y.gain > x.gain ? y : x));
  return { gain: round(best.gain), replaces: best.replaces, slot: group };
}

/** Pick BiS items per slot from the pool, honouring a curated list when there is one. */
export function computeBis(ctx: CharContext, pool: CatalogItem[], curated: CuratedBis = {}, score: Scorer = makeScorer(ctx)): BisSlot[] {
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
  const ranked = (g: SlotGroup): { list: CatalogItem[]; curatedIds: Set<number> } => {
    const items = byGroup.get(g) ?? [];
    const sorted = [...items].sort(byScore());
    const list = curated[g] ?? [];
    const curatedItems = list.map((id) => items.find((i) => i.id === id)).filter((x): x is CatalogItem => !!x);
    const ids = new Set(curatedItems.map((i) => i.id));
    return { list: [...curatedItems, ...sorted.filter((i) => !ids.has(i.id))], curatedIds: ids };
  };
  const out: BisSlot[] = [];
  const push = (slot: EquipSlot, it: CatalogItem | undefined, curatedIds: Set<number>) =>
    out.push({
      slot, itemId: it?.id ?? null, score: it ? score(it, slot === "off_hand") : 0,
      owned: !!it && eqIds.has(it.id), curated: !!it && curatedIds.has(it.id),
    });

  for (const [g, slot] of Object.entries(SIMPLE_SLOT) as [SlotGroup, EquipSlot][]) {
    if (g === "ranged") continue;
    const r = ranked(g);
    push(slot, r.list[0], r.curatedIds);
  }

  for (const g of ["finger", "trinket"] as const) {
    const r = ranked(g);
    const first = r.list[0];
    const second = first ? r.list.find((i) => i !== first && !sameUniqueGroup(first, i)) : undefined;
    push(`${g}_1`, first, r.curatedIds);
    push(`${g}_2`, second, r.curatedIds);
  }

  // Weapons: best 2H vs best main-hand + best off-hand
  const w = ranked("weapons");
  const dual = canDualWield(ctx.classId) && !ctx.shield;
  const twoH = w.list.filter((i) => isTwoHand(i.inventoryType));
  const mains = w.list.filter((i) => i.inventoryType === "WEAPON" || i.inventoryType === "WEAPONMAINHAND");
  const offs = (mainId?: number) =>
    w.list.filter((i) =>
      (isOffHandOnly(i.inventoryType) && (i.inventoryType !== "WEAPONOFFHAND" || dual)) ||
      (dual && i.inventoryType === "WEAPON" && (i.id !== mainId || !i.uniqueEquipped)),
    );
  const curatedFirst = (curated.weapons?.length ?? 0) > 0 ? w.list[0] : undefined;
  let mhPick: CatalogItem | undefined;
  let ohPick: CatalogItem | undefined;
  if (curatedFirst) {
    mhPick = curatedFirst;
    ohPick = isTwoHand(curatedFirst.inventoryType) ? undefined : offs(curatedFirst.id).find((i) => i !== curatedFirst);
  } else {
    const best2H = twoH[0];
    const bestMain = mains[0];
    // The catalog holds one record per item, so we never suggest two copies of the same weapon
    const ohOther = offs(bestMain?.id).filter((i) => i !== bestMain).sort(byScore(true))[0];
    const pair = score(bestMain) + score(ohOther, true);
    if (best2H && score(best2H) >= pair) mhPick = best2H;
    else { mhPick = bestMain; ohPick = ohOther; }
  }
  push("main_hand", mhPick, w.curatedIds);
  if (!mhPick || !isTwoHand(mhPick.inventoryType)) push("off_hand", ohPick, w.curatedIds);

  const rr = ranked("ranged");
  push("ranged", rr.list[0], rr.curatedIds);
  return out;
}

export function bisCompletion(bis: BisSlot[]): number {
  const filled = bis.filter((b) => b.itemId !== null);
  if (!filled.length) return 0;
  return Math.round((filled.filter((b) => b.owned).length / filled.length) * 100);
}

/** Ranked list of upgrades from the pool. */
export function computeWishlist(ctx: CharContext, pool: CatalogItem[], bisIds: Set<number>, score: Scorer = makeScorer(ctx), limit = 60): UpgradeEntry[] {
  const out: UpgradeEntry[] = [];
  for (const it of pool) {
    if (!isEligible(ctx, it)) continue;
    const u = upgradeFor(ctx, it, score);
    if (!u || u.gain <= 0.5) continue;
    out.push({ itemId: it.id, slot: u.slot, gain: u.gain, replaces: u.replaces, isBis: bisIds.has(it.id) });
  }
  out.sort((a, b) => b.gain - a.gain);
  return out.slice(0, limit);
}

const round = (n: number) => Math.round(n * 10) / 10;

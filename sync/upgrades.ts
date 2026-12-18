/**
 * Scoring, BiS and upgrade logic. Pure functions: no API calls, easy to test.
 *
 * Item score   = Σ(stat × weight) + weapon DPS term + manual bonus (config/item-bonus.json)
 * Upgrade gain = score(candidate) − score(what it would replace)
 *   rings/trinkets: replace the weaker one (or the one sharing a unique/limit category)
 *   weapons: 2H vs main-hand + off-hand
 */
import type {
  BisSlot, CatalogItem, EquipSlot, SlotGroup, UpgradeEntry,
} from "../shared/types.js";
import {
  canDualWield, canEquip, isMainHandCapable, isOffHandOnly, isTwoHand, slotGroupOf,
} from "../shared/gamedata.js";

export type Weights = Record<string, number>;
export type BonusTable = Record<string, Record<string, number>>; // itemId -> { all | specKey: bonus }
export type CuratedBis = Partial<Record<SlotGroup, number[]>>;

const QUALITY_RANK: Record<string, number> = { POOR: 0, COMMON: 1, UNCOMMON: 2, RARE: 3, EPIC: 4, LEGENDARY: 5, ARTIFACT: 6, HEIRLOOM: 2 };

export function scoreItem(item: CatalogItem, weights: Weights, specKey: string, bonus: BonusTable = {}): number {
  let s = 0;
  for (const [stat, value] of Object.entries(item.stats)) s += value * (weights[stat] ?? 0);
  if (item.weapon) {
    const group = slotGroupOf(item.inventoryType);
    const w = group === "ranged" ? weights.RANGED_DPS ?? 0 : weights.WEAPON_DPS ?? 0;
    s += item.weapon.dps * w;
  }
  const b = bonus[String(item.id)];
  if (b) s += b[specKey] ?? b.all ?? 0;
  return Math.round(s * 10) / 10;
}

/** Everything needed to evaluate items for one character. */
export interface CharContext {
  classId: number;
  level: number;
  specKey: string;
  weights: Weights;
  bonus: BonusTable;
  equipped: Partial<Record<EquipSlot, CatalogItem>>;
}

const SIMPLE_SLOT: Partial<Record<SlotGroup, EquipSlot>> = {
  head: "head", neck: "neck", shoulder: "shoulder", back: "back", chest: "chest", wrist: "wrist",
  hands: "hands", waist: "waist", legs: "legs", feet: "feet", ranged: "ranged",
};

export function makeScorer(ctx: CharContext) {
  const cache = new Map<number, number>();
  return (item: CatalogItem | undefined): number => {
    if (!item) return 0;
    let v = cache.get(item.id);
    if (v === undefined) {
      v = scoreItem(item, ctx.weights, ctx.specKey, ctx.bonus);
      cache.set(item.id, v);
    }
    return v;
  };
}

export function isEligible(ctx: CharContext, item: CatalogItem): boolean {
  if (!slotGroupOf(item.inventoryType)) return false;
  if ((QUALITY_RANK[item.quality] ?? 0) < QUALITY_RANK.UNCOMMON) return false;
  if (item.requiredLevel && item.requiredLevel > Math.max(ctx.level, 60)) return false;
  return canEquip(ctx.classId, item);
}

function sameUniqueGroup(a: CatalogItem, b: CatalogItem): boolean {
  if (a.id === b.id) return !!(a.uniqueEquipped || a.limitCategory);
  return !!a.limitCategory && a.limitCategory === b.limitCategory;
}

/**
 * Gain from equipping `item` compared to what the character wears now.
 * Returns null when the item doesn't fit any slot for this character.
 */
export function upgradeFor(ctx: CharContext, item: CatalogItem, score = makeScorer(ctx)): { gain: number; replaces: number[]; slot: SlotGroup } | null {
  const group = slotGroupOf(item.inventoryType);
  if (!group || !canEquip(ctx.classId, item)) return null;
  const s = score(item);
  const eq = ctx.equipped;

  const simple = SIMPLE_SLOT[group];
  if (simple) {
    const cur = eq[simple];
    if (cur?.id === item.id) return { gain: 0, replaces: [cur.id], slot: group };
    return { gain: round(s - score(cur)), replaces: cur ? [cur.id] : [], slot: group };
  }

  if (group === "finger" || group === "trinket") {
    const a = eq[`${group}_1` as EquipSlot];
    const b = eq[`${group}_2` as EquipSlot];
    // Already wearing it: we never suggest a second copy (the catalog can't tell how many they own)
    if (a?.id === item.id || b?.id === item.id) return { gain: 0, replaces: [item.id], slot: group };
    // Must replace an item it conflicts with
    const conflict = [a, b].find((x) => x && sameUniqueGroup(item, x));
    const target = conflict ?? (score(a) <= score(b) ? a : b);
    return { gain: round(s - score(target)), replaces: target ? [target.id] : [], slot: group };
  }

  // Weapons
  const mh = eq.main_hand;
  const oh = eq.off_hand;
  const mhIs2H = !!mh && isTwoHand(mh.inventoryType);
  const curSet = score(mh) + (mhIs2H ? 0 : score(oh));
  const curIds = [mh?.id, mhIs2H ? undefined : oh?.id].filter((x): x is number => !!x);
  if (item.id === mh?.id || item.id === oh?.id) return { gain: 0, replaces: [item.id], slot: group };

  const options: { gain: number; replaces: number[] }[] = [];
  if (isTwoHand(item.inventoryType)) {
    options.push({ gain: s - curSet, replaces: curIds });
  } else if (isOffHandOnly(item.inventoryType)) {
    if (!mhIs2H) options.push({ gain: s + score(mh) - curSet, replaces: oh ? [oh.id] : [] });
  } else if (isMainHandCapable(item.inventoryType)) {
    // As main hand
    options.push({ gain: s + (mhIs2H ? 0 : score(oh)) - curSet, replaces: mh ? [mh.id] : [] });
    // As off-hand for dual wielders (one-hand "WEAPON" only)
    if (item.inventoryType === "WEAPON" && canDualWield(ctx.classId) && !mhIs2H) {
      options.push({ gain: s + score(mh) - curSet, replaces: oh ? [oh.id] : [] });
    }
  } else if (item.inventoryType === "WEAPONOFFHAND" && canDualWield(ctx.classId) && !mhIs2H) {
    options.push({ gain: s + score(mh) - curSet, replaces: oh ? [oh.id] : [] });
  }
  if (!options.length) return null;
  const best = options.reduce((x, y) => (y.gain > x.gain ? y : x));
  return { gain: round(best.gain), replaces: best.replaces, slot: group };
}

/** Pick BiS items per slot from the pool, honouring a curated list when there is one. */
export function computeBis(ctx: CharContext, pool: CatalogItem[], curated: CuratedBis = {}, score = makeScorer(ctx)): BisSlot[] {
  const eligible = pool.filter((i) => isEligible(ctx, i));
  const byGroup = new Map<SlotGroup, CatalogItem[]>();
  for (const it of eligible) {
    const g = slotGroupOf(it.inventoryType)!;
    if (!byGroup.has(g)) byGroup.set(g, []);
    byGroup.get(g)!.push(it);
  }
  const ranked = (g: SlotGroup): { list: CatalogItem[]; curatedIds: Set<number> } => {
    const items = byGroup.get(g) ?? [];
    const byScore = [...items].sort((a, b) => score(b) - score(a));
    const list = curated[g] ?? [];
    const curatedItems = list.map((id) => items.find((i) => i.id === id)).filter((x): x is CatalogItem => !!x);
    const ids = new Set(curatedItems.map((i) => i.id));
    return { list: [...curatedItems, ...byScore.filter((i) => !ids.has(i.id))], curatedIds: ids };
  };
  const eqIds = new Set(Object.values(ctx.equipped).map((i) => i?.id));
  const out: BisSlot[] = [];
  const push = (slot: EquipSlot, it: CatalogItem | undefined, curatedIds: Set<number>) =>
    out.push({ slot, itemId: it?.id ?? null, score: it ? score(it) : 0, owned: !!it && eqIds.has(it.id), curated: !!it && curatedIds.has(it.id) });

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
  const dual = canDualWield(ctx.classId);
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
    const ohOther = offs(bestMain?.id).find((i) => i !== bestMain);
    const pair = score(bestMain) + score(ohOther);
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
export function computeWishlist(ctx: CharContext, pool: CatalogItem[], bisIds: Set<number>, score = makeScorer(ctx), limit = 60): UpgradeEntry[] {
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

/** Items: icon, link with a tooltip like the game's, where they come from. */
import { useState, type ReactNode } from "react";
import { useI18n } from "../i18n";
import { href } from "../router";
import { findBoss, useSite } from "../site";
import { qualityColor } from "../../../shared/colors";
import { needsOneHander } from "../../../shared/demand";
import { CLASSES, slotGroupOf } from "../../../shared/gamedata";
import type { Candidate, Item, ItemSource } from "../../../shared/types";
import { Gain } from "./bits";
import { SlotGlyph } from "./icons";
import { Floating, useHover } from "./overlay";

/** What stands in for the icon of an item: the shape of its slot. */
function glyphOf(item: Item | undefined): string {
  if (item?.inventoryType === "SHIELD" || item?.inventoryType === "HOLDABLE" || item?.inventoryType === "WEAPONOFFHAND") return "off_hand";
  const group = item && slotGroupOf(item.inventoryType);
  return group === "weapons" ? "main_hand" : (group ?? "trinket");
}

/** The game's square icon, framed in the item's quality colour. `slot`: which shape to show where nothing is worn. */
export function ItemIcon({ item, slot, size = 40, className = "" }: { item?: Item; slot?: string; size?: number; className?: string }) {
  const [broken, setBroken] = useState<string>();
  return (
    <span className={`item-icon ${className}`} style={{ width: size, height: size, borderColor: item ? qualityColor(item.quality) : "var(--item-rule)" }}>
      {item?.icon && broken !== item.icon ? (
        <img src={item.icon} alt="" width={size} height={size} loading="lazy" decoding="async" onError={() => setBroken(item.icon)} />
      ) : (
        <SlotGlyph slot={slot ?? glyphOf(item)} size={Math.round(size * 0.62)} className="text-item-rule" />
      )}
    </span>
  );
}

/** "Head, plate", "Main hand, sword", "Trinket". */
export function useItemKind() {
  const { t } = useI18n();
  return (item: Item): string => {
    const group = slotGroupOf(item.inventoryType);
    if (!group) return t("kind.token");
    const slot = group === "weapons" || group === "ranged" ? t(`kind.${item.inventoryType}`) : t(`slot.${group}`);
    // A thrown weapon's kind says it all
    const known = item.itemClass === 2 ? !!item.subclassName.en && item.inventoryType !== "THROWN" : item.itemSubclass > 0 && item.itemSubclass !== 6 && item.inventoryType !== "CLOAK";
    return known ? `${slot}, ${t(`${item.itemClass === 2 ? "weapon" : "armor"}.${item.itemSubclass}`)}` : slot;
  };
}

// ---- Where it comes from -------------------------------------------------------

/** In words, and the boss page when there is one. `short` leaves out the raid. */
export function useSource() {
  const { t, pick } = useI18n();
  const { loot } = useSite();
  return (s: ItemSource, short = false): { text: string; to?: string } => {
    if (s.type === "raid") {
      const raid = loot.find((r) => r.id === s.raid);
      const found = findBoss(loot, s.raid, s.boss);
      if (!found) return { text: t("source.trash", { raid: pick(raid?.name) }), to: raid && href("loot", raid.id) };
      const boss = pick(found.boss.name);
      return { text: short ? boss : t("source.boss", { boss, raid: pick(found.raid.name) }), to: href("loot", found.raid.id, found.boss.id) };
    }
    const note = typeof s.note === "string" ? s.note : pick(s.note);
    if (!note) return { text: t(`source.${s.type}`) };
    return { text: s.type === "dungeon" ? note : t("source.with", { type: t(`source.${s.type}`), note }) };
  };
}

export function Sources({ item, short = false }: { item?: Item; short?: boolean }) {
  const { t } = useI18n();
  const describe = useSource();
  if (!item?.sources?.length) return <>{t("source.unknown")}</>;
  return (
    <>
      {item.sources.map((s, i) => {
        const { text, to } = describe(s, short);
        return (
          <span key={i}>
            {i ? t("list.or") : null}
            {to ? <a href={to} className="link">{text}</a> : text}
          </span>
        );
      })}
    </>
  );
}

// ---- Tooltip -------------------------------------------------------------------

const RATING = /_RATING$/;
/** Ratings that are not worth 1% per 10 points. */
const NOT_PERCENT = new Set(["DEFENSE_SKILL_RATING", "BLOCK_RATING"]);

export function useStatName() {
  const { t } = useI18n();
  /** A stat the game adds one day still gets a readable name. */
  const name = (key: string, raw: string) => (t(key) === key ? raw.toLowerCase().replaceAll("_", " ") : t(key));
  return (type: string): string => {
    const stat = type.replace(/^BONUS_STAT_/, "");
    const [what, foe] = stat.split("_VS_");
    return foe ? t("stat.against", { stat: name(`stat.${what}`, what), what: name(`creature.${foe}`, foe) }) : name(`stat.${stat}`, stat);
  };
}

/** The item as the game describes it. `bare`: without its name, kind and sources, where the page already shows them. */
export function ItemCard({ item, bare = false }: { item: Item; bare?: boolean }) {
  const { t, pick, num, pct } = useI18n();
  const kind = useItemKind();
  const statName = useStatName();
  const describe = useSource();
  const list = item.sources?.map((s) => describe(s).text) ?? [];
  return (
    <div className="space-y-0.5">
      {bare ? null : <div className="text-[1.0625rem] font-medium leading-tight" style={{ color: qualityColor(item.quality) }}>{pick(item.name)}</div>}
      {item.itemLevel ? <div className="text-dim">{t("item.level", { n: item.itemLevel })}</div> : null}
      {bare ? null : <div>{kind(item)}</div>}
      {item.weapon ? (
        <div className="text-dim first-letter:uppercase">
          {item.weapon.max ? <>{t("item.damage", { min: item.weapon.min, max: item.weapon.max })}, </> : null}{t("item.speed", { n: num(item.weapon.speed) })}
          <br />
          {t("item.dps", { n: item.weapon.dps })}
        </div>
      ) : null}
      {item.armor ? <div>{t("item.armor", { n: item.armor })}</div> : null}
      {Object.entries(item.stats).map(([stat, n]) => (
        <div key={stat}>
          +{num(n)} {statName(stat)}
          {RATING.test(stat) && !NOT_PERCENT.has(stat) ? <span className="text-dim"> ({pct(n / 10)})</span> : null}
        </div>
      ))}
      {item.statsUnknown ? <div className="pt-1 text-dim">{t("item.unknown")}</div> : null}
      {item.spellPowerUnknown ? <div data-no-spell-power className="pt-1 text-dim">{t("item.noSpellPower")}</div> : null}
      {item.spells?.map((s, i) => <div key={i} className="pt-1 text-gain">{pick(s)}</div>)}
      {item.classes?.length ? <div className="pt-1 text-dim">{t("item.classes", { list: item.classes.map((c) => pick(CLASSES[c]?.name)).join(", ") })}</div> : null}
      {item.uniqueEquipped || item.limitCategory ? <div className="text-dim">{t("item.unique")}</div> : null}
      {!bare && list.length ? <div className="pt-1.5 text-star">{list.join(t("list.or"))}</div> : null}
    </div>
  );
}

// ---- Link ------------------------------------------------------------------------

/** Icon and name, linked to the item's page. `children` go under the name. */
export function ItemLink({ id, size = 40, children, className = "" }: { id: number; size?: number; children?: ReactNode; className?: string }) {
  const { t } = useI18n();
  const { items } = useSite();
  const hover = useHover<HTMLAnchorElement>();
  const item = items[id];
  return (
    <div className={`flex min-w-0 items-center gap-3 ${className}`}>
      <a href={href("item", id)} className={`tap group/item flex items-center gap-3 rounded ${children ? "shrink-0" : "min-w-0"}`} {...hover.handlers}>
        <ItemIcon item={item} size={size} />
        {children ? null : <ItemName item={item} fallback={t("item.number", { n: String(id) })} />}
      </a>
      {children ? (
        <div className="min-w-0">
          <a href={href("item", id)} className="group/item block" {...hover.handlers}>
            <ItemName item={item} fallback={t("item.number", { n: String(id) })} />
          </a>
          <div className="text-[0.875rem] leading-snug text-dim">{children}</div>
        </div>
      ) : null}
      {hover.anchor && item ? <Floating anchor={hover.anchor} onClose={hover.close}><ItemCard item={item} /></Floating> : null}
    </div>
  );
}

/** The icon alone, where a name would take too much room. The name is in the tooltip and for screen readers. */
export function ItemMini({ id, size = 36 }: { id: number; size?: number }) {
  const { t, pick } = useI18n();
  const { items } = useSite();
  const hover = useHover<HTMLAnchorElement>();
  const item = items[id];
  return (
    <a href={href("item", id)} aria-label={item ? pick(item.name) : t("item.number", { n: String(id) })} className="tap inline-flex rounded" {...hover.handlers}>
      <ItemIcon item={item} size={size} />
      {hover.anchor && item ? <Floating anchor={hover.anchor} onClose={hover.close}><ItemCard item={item} /></Floating> : null}
    </a>
  );
}

/**
 * What a raider gets out of an item: the gain on their whole gear, or, when nobody can tell it yet, the item
 * level they wear there now. Nothing for a BiS piece that adds no stats: its mark says enough.
 */
export function Worth({ want, itemId, short = false }: { want: Candidate; itemId: number; short?: boolean }) {
  const { t } = useI18n();
  const { items } = useSite();
  if (want.gain !== null) return want.gain > 0 ? <Gain value={want.gain} /> : null;
  if (needsOneHander(want, items[want.piece ?? itemId])) return short ? null : <Gain value={null} offHand />;
  if (!want.replaces.length) return <span className="text-dim">{t("worth.empty")}</span>;
  const levels = want.replaces.map((id) => items[id]?.itemLevel).filter((n): n is number => !!n);
  const n = levels.length ? Math.min(...levels) : "?";
  return <span className="whitespace-nowrap text-dim" title={t("worth.worn", { n })}><span aria-hidden>{t("worth.level", { n })}</span><span className="sr-only">{t("worth.worn", { n })}</span></span>;
}

function ItemName({ item, fallback }: { item?: Item; fallback: string }) {
  const { pick } = useI18n();
  return (
    <span className="min-w-0 font-medium leading-snug underline-offset-4 group-hover/item:underline" style={{ color: qualityColor(item?.quality) }}>
      {item ? pick(item.name) : fallback}
    </span>
  );
}

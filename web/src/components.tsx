import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import type { CatalogItem, ItemSource, LootRaid } from "../../shared/types";
import { CLASSES, QUALITY_COLORS } from "../../shared/gamedata";
import { useI18n } from "./i18n";
import { useData } from "./data";

/** The game's quality colours; rare and epic are a touch lighter for text, so names stay readable on the night sky. */
const QUALITY_TEXT: Record<string, string> = { RARE: "#3d95f5", EPIC: "#b768ff" };
export const qualityColor = (q?: string) => QUALITY_COLORS[q ?? "COMMON"] ?? "#fff";
export const qualityText = (q?: string) => QUALITY_TEXT[q ?? ""] ?? qualityColor(q);
export const classColor = (id: number) => CLASSES[id]?.color ?? "#ccc";

export function useItems() {
  return useData<Record<string, CatalogItem>>("items.json");
}

export function statLabel(t: (k: string) => string, stat: string) {
  const key = `stat.${stat}`;
  const v = t(key);
  if (v !== key) return v;
  return stat.toLowerCase().replace(/_/g, " ").replace(/^\w/, (c) => c.toUpperCase());
}

/**
 * BiS completion as a moon phase: a new moon when nothing is in place yet, a full moon (with a halo)
 * when every BiS item is worn. It waxes from the right, like the moon over the northern hemisphere.
 */
export function Moon({ value, size = 22, label, className = "" }: { value: number; size?: number; label?: string; className?: string }) {
  const id = useId().replace(/:/g, "");
  const f = Math.max(0, Math.min(1, value / 100));
  const r = 10;
  const c = 12;
  const rx = r * Math.abs(1 - 2 * f);
  const lit = `M ${c} ${c - r} A ${r} ${r} 0 0 1 ${c} ${c + r} A ${rx} ${r} 0 0 ${f > 0.5 ? 1 : 0} ${c} ${c - r} Z`;
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} className={`shrink-0 ${className}`} role={label ? "img" : undefined} aria-label={label} aria-hidden={label ? undefined : true}>
      <defs>
        <radialGradient id={`moon-${id}`} cx="0.4" cy="0.38" r="0.75">
          <stop offset="0" stopColor="#fffaf0" />
          <stop offset="0.6" stopColor="var(--color-moon)" />
          <stop offset="1" stopColor="#d9c98f" />
        </radialGradient>
      </defs>
      {f >= 1 ? <circle cx={c} cy={c} r={r + 1.4} fill="none" stroke="var(--color-moon)" strokeOpacity="0.3" strokeWidth="0.8" /> : null}
      <circle cx={c} cy={c} r={r} fill="#252c5c" stroke="rgb(243 232 194 / 0.28)" strokeWidth="0.7" />
      {f > 0 ? <path d={lit} fill={`url(#moon-${id})`} /> : null}
    </svg>
  );
}

function ItemIcon({ item, size = 28 }: { item?: CatalogItem; size?: number }) {
  return (
    <span
      className="icon-frame inline-block shrink-0 overflow-hidden bg-black/60"
      style={{ width: size, height: size, borderColor: qualityColor(item?.quality) }}
    >
      {item?.icon ? (
        <img src={item.icon} alt="" width={size} height={size} loading="lazy" className="block" />
      ) : (
        <span className="block h-full w-full bg-linear-to-br from-dusk-2 to-night" />
      )}
    </span>
  );
}

export function ItemTooltipBody({ item, score, specName }: { item: CatalogItem; score?: number; specName?: string }) {
  const { t, pick } = useI18n();
  const sub = pick(item.subclassName);
  return (
    <div className="space-y-0.5 text-[14px] leading-snug">
      <div className="text-[16px] font-medium" style={{ color: qualityText(item.quality) }}>{pick(item.name)}</div>
      {item.itemLevel ? <div className="text-moon">{t("tooltip.ilvl", { n: item.itemLevel })}</div> : null}
      {item.uniqueEquipped || item.limitCategory ? <div>{item.limitCategory ?? t("tooltip.unique")}</div> : null}
      <div className="flex justify-between gap-6">
        <span>{t(`slot.${slotKey(item.inventoryType)}`)}</span>
        <span>{sub !== "Miscellaneous" && sub !== "Divers" ? sub : ""}</span>
      </div>
      {item.weapon ? (
        <>
          <div>{t("tooltip.damage", { min: item.weapon.min, max: item.weapon.max, speed: item.weapon.speed.toFixed(2) })}</div>
          <div>{t("tooltip.dps", { n: item.weapon.dps.toFixed(1) })}</div>
        </>
      ) : null}
      {item.armor ? <div>{t("tooltip.armor", { n: item.armor })}</div> : null}
      {Object.entries(item.stats).map(([k, v]) => (
        <div key={k} className={item.parsedStats?.includes(k) ? "text-haze" : "text-[#1eff00]"}>
          +{v} {statLabel(t, k)} {item.parsedStats?.includes(k) ? <span className="text-xs">{t("tooltip.parsed")}</span> : null}
        </div>
      ))}
      {item.statsUnknown ? <div className="max-w-64 text-[13px] italic text-haze">{t("loot.noStatsHint")}</div> : null}
      {item.requiredLevel ? <div>{t("tooltip.req", { n: item.requiredLevel })}</div> : null}
      {item.spells?.map((s, i) => (
        <div key={i} className="text-[#1eff00]">{pick(s)}</div>
      ))}
      {score !== undefined && specName ? (
        <div className="mt-1.5 border-t border-rule pt-1.5 text-moon">{t("tooltip.score", { spec: specName, n: score })}</div>
      ) : null}
    </div>
  );
}

function slotKey(inv: string): string {
  const m: Record<string, string> = {
    HEAD: "head", NECK: "neck", SHOULDER: "shoulder", CLOAK: "back", CHEST: "chest", ROBE: "chest", WRIST: "wrist",
    HAND: "hands", WAIST: "waist", LEGS: "legs", FEET: "feet", FINGER: "finger", TRINKET: "trinket",
    WEAPON: "weapons", TWOHWEAPON: "weapons", WEAPONMAINHAND: "main_hand", WEAPONOFFHAND: "off_hand",
    SHIELD: "off_hand", HOLDABLE: "off_hand", RANGED: "ranged", RANGEDRIGHT: "ranged", THROWN: "ranged", RELIC: "ranged",
  };
  return m[inv] ?? "weapons";
}

/** Item icon + coloured name with a hover (desktop) / tap (phone) tooltip. */
export function ItemLink({
  item, id, size = 28, showName = true, score, specName, className = "", focusable = true,
}: {
  item?: CatalogItem; id?: number; size?: number; showName?: boolean; score?: number; specName?: string; className?: string;
  /** False inside a link (roster rows): the row is the keyboard stop, not each icon. */
  focusable?: boolean;
}) {
  const { pick } = useI18n();
  const ref = useRef<HTMLSpanElement>(null);
  const [open, setOpen] = useState(false);
  const touch = useRef(false);
  if (!item) {
    return <span className="text-haze">{id ? `#${id}` : "—"}</span>;
  }
  return (
    <>
      <span
        ref={ref}
        tabIndex={focusable ? 0 : undefined}
        className={`inline-flex min-w-0 cursor-help items-center gap-2 rounded-sm ${className}`}
        onMouseEnter={() => !touch.current && setOpen(true)}
        onMouseLeave={() => !touch.current && setOpen(false)}
        onFocus={() => !touch.current && setOpen(true)}
        onBlur={() => setOpen(false)}
        onTouchStart={() => { touch.current = true; }}
        onClick={(e) => {
          if (touch.current) {
            e.preventDefault();
            e.stopPropagation();
            setOpen((o) => !o);
          }
        }}
      >
        <ItemIcon item={item} size={size} />
        {showName ? (
          <span className="truncate font-medium" style={{ color: qualityText(item.quality) }}>{pick(item.name)}</span>
        ) : (
          <span className="sr-only">{pick(item.name)}</span>
        )}
      </span>
      {open ? (
        <Floating anchor={ref.current} onClose={() => setOpen(false)}>
          <ItemTooltipBody item={item} score={score} specName={specName} />
        </Floating>
      ) : null}
    </>
  );
}

function Floating({ anchor, children, onClose }: { anchor: HTMLElement | null; children: ReactNode; onClose: () => void }) {
  const box = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null);
  const small = window.innerWidth < 640;
  useLayoutEffect(() => {
    if (small || !anchor || !box.current) return;
    const a = anchor.getBoundingClientRect();
    const b = box.current.getBoundingClientRect();
    let left = a.right + 10;
    if (left + b.width > window.innerWidth - 8) left = Math.max(8, a.left - b.width - 10);
    let top = a.top;
    if (top + b.height > window.innerHeight - 8) top = Math.max(8, window.innerHeight - b.height - 8);
    setPos({ left, top });
  }, [anchor, small]);
  useEffect(() => {
    if (!small) return;
    const close = () => onClose();
    window.addEventListener("scroll", close, { once: true });
    return () => window.removeEventListener("scroll", close);
  }, [small, onClose]);
  const style = small
    ? { left: 8, right: 8, bottom: 8 }
    : { left: pos?.left ?? -9999, top: pos?.top ?? -9999, maxWidth: 340 };
  return createPortal(
    <div ref={box} role="tooltip" className="tooltip pointer-events-auto fixed z-50 p-3" style={style} onClick={onClose}>
      {children}
    </div>,
    document.body,
  );
}

export function TimeAgo({ iso }: { iso: string }) {
  const { t, lang } = useI18n();
  const ms = Date.now() - Date.parse(iso);
  const min = Math.round(ms / 60000);
  const text = min < 2 ? t("time.justNow") : min < 60 ? t("time.minutes", { n: min }) : min < 48 * 60 ? t("time.hours", { n: Math.round(min / 60) }) : t("time.days", { n: Math.round(min / 1440) });
  return <time dateTime={iso} title={new Date(iso).toLocaleString(lang === "fr" ? "fr-FR" : "en-GB")}>{text}</time>;
}

export function StaleBadge() {
  const { t } = useI18n();
  return (
    <span title={t("common.staleHint")} className="rounded-sm bg-red-950/70 px-1.5 py-0.5 text-[12px] font-medium text-red-300">
      {t("common.stale")}
    </span>
  );
}

export function Loading() {
  const { t } = useI18n();
  return <div className="py-20 text-haze">{t("common.loading")}</div>;
}
export function LoadError() {
  const { t } = useI18n();
  return <div className="py-20 text-red-300">{t("common.error")}</div>;
}

/** Where an item comes from, in words: "Hyjal Summit, The Wild King", "Crafted"... */
export function useSourceLabel() {
  const { t, pick } = useI18n();
  const { data: loot } = useData<LootRaid[]>("loot.json");
  return (sources?: ItemSource[]): string => {
    if (!sources?.length) return t("source.unknown");
    const s = sources[0];
    if (s.type === "raid") {
      const raid = loot?.find((r) => r.id === s.raid);
      const boss = raid?.bosses.find((b) => b.id === s.boss);
      return [pick(raid?.name), pick(boss?.name)].filter(Boolean).join(", ") || t("source.raid");
    }
    return [t(`source.${s.type}`), s.note].filter(Boolean).join(", ");
  };
}

export function sourceType(sources?: ItemSource[]): string {
  return sources?.[0]?.type ?? "unknown";
}

/** "+42" in green for a known gain; nothing for no gain. */
export function Gain({ value, className = "" }: { value: number | null | undefined; className?: string }) {
  if (value === null || value === undefined || value <= 0) return null;
  return <span className={`tabular-nums text-gain ${className}`}>+{Math.round(value)}</span>;
}

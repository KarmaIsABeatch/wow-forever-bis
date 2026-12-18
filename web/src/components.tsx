import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import type { CatalogItem, ItemSource, LootRaid } from "../../shared/types";
import { CLASSES, QUALITY_COLORS } from "../../shared/gamedata";
import { useI18n } from "./i18n";
import { useData } from "./data";

export const qualityColor = (q?: string) => QUALITY_COLORS[q ?? "COMMON"] ?? "#fff";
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

function ItemIcon({ item, size = 28 }: { item?: CatalogItem; size?: number }) {
  return (
    <span
      className="icon-frame inline-block shrink-0 overflow-hidden bg-black/60"
      style={{ width: size, height: size, borderColor: qualityColor(item?.quality) }}
    >
      {item?.icon ? (
        <img src={item.icon} alt="" width={size} height={size} loading="lazy" className="block" />
      ) : (
        <span className="block h-full w-full bg-gradient-to-br from-slate-700 to-slate-900" />
      )}
    </span>
  );
}

export function ItemTooltipBody({ item, score, specName }: { item: CatalogItem; score?: number; specName?: string }) {
  const { t, pick } = useI18n();
  return (
    <div className="space-y-0.5 text-[13px] leading-snug">
      <div className="text-[15px] font-semibold" style={{ color: qualityColor(item.quality) }}>{pick(item.name)}</div>
      {item.itemLevel ? <div className="text-gold">{t("tooltip.ilvl", { n: item.itemLevel })}</div> : null}
      {item.uniqueEquipped || item.limitCategory ? <div>{item.limitCategory ?? t("tooltip.unique")}</div> : null}
      <div className="flex justify-between gap-6">
        <span>{t(`slot.${slotKey(item.inventoryType)}`)}</span>
        <span>{pick(item.subclassName) !== "Miscellaneous" && pick(item.subclassName) !== "Divers" ? pick(item.subclassName) : ""}</span>
      </div>
      {item.weapon ? (
        <>
          <div>{t("tooltip.damage", { min: item.weapon.min, max: item.weapon.max, speed: item.weapon.speed.toFixed(2) })}</div>
          <div>{t("tooltip.dps", { n: item.weapon.dps.toFixed(1) })}</div>
        </>
      ) : null}
      {item.armor ? <div>{t("tooltip.armor", { n: item.armor })}</div> : null}
      {Object.entries(item.stats).map(([k, v]) => (
        <div key={k} className={item.parsedStats?.includes(k) ? "text-muted" : "text-[#1eff00]"}>
          +{v} {statLabel(t, k)} {item.parsedStats?.includes(k) ? <span className="text-xs">{t("tooltip.parsed")}</span> : null}
        </div>
      ))}
      {item.statsUnknown ? <div className="max-w-64 text-xs italic text-muted">{t("loot.noStatsHint")}</div> : null}
      {item.requiredLevel ? <div>{t("tooltip.req", { n: item.requiredLevel })}</div> : null}
      {item.spells?.map((s, i) => (
        <div key={i} className="text-[#1eff00]">{pick(s)}</div>
      ))}
      {score !== undefined && specName ? (
        <div className="mt-1 border-t border-line pt-1 text-gold">{t("tooltip.score", { spec: specName, n: score })}</div>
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
  item, id, size = 28, showName = true, score, specName, className = "",
}: {
  item?: CatalogItem; id?: number; size?: number; showName?: boolean; score?: number; specName?: string; className?: string;
}) {
  const { pick } = useI18n();
  const ref = useRef<HTMLSpanElement>(null);
  const [open, setOpen] = useState(false);
  const touch = useRef(false);
  if (!item) {
    return <span className="text-muted">{id ? `#${id}` : "—"}</span>;
  }
  return (
    <>
      <span
        ref={ref}
        className={`inline-flex min-w-0 cursor-help items-center gap-2 ${className}`}
        onMouseEnter={() => !touch.current && setOpen(true)}
        onMouseLeave={() => !touch.current && setOpen(false)}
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
          <span className="truncate font-medium" style={{ color: qualityColor(item.quality) }}>{pick(item.name)}</span>
        ) : null}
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
    <div ref={box} className="tooltip pointer-events-auto fixed z-50 p-3" style={style} onClick={onClose}>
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

export function BisBar({ value }: { value: number }) {
  const color = value >= 80 ? "#1eff00" : value >= 50 ? "#e8b64c" : "#d9534f";
  return (
    <span className="inline-flex items-center gap-2">
      <span className="h-1.5 w-16 overflow-hidden rounded bg-black/50">
        <span className="block h-full rounded" style={{ width: `${value}%`, background: color }} />
      </span>
      <span className="tabular-nums text-sm">{value}%</span>
    </span>
  );
}

export function StaleBadge() {
  const { t } = useI18n();
  return (
    <span title={t("common.staleHint")} className="rounded bg-red-900/50 px-1.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-red-300">
      {t("common.stale")}
    </span>
  );
}

export function Loading() {
  const { t } = useI18n();
  return <div className="py-16 text-center text-muted">{t("common.loading")}</div>;
}
export function LoadError() {
  const { t } = useI18n();
  return <div className="py-16 text-center text-red-300">{t("common.error")}</div>;
}

/** Human label for where an item comes from. */
export function useSourceLabel() {
  const { t, pick } = useI18n();
  const { data: loot } = useData<LootRaid[]>("loot.json");
  return (sources?: ItemSource[]): string => {
    if (!sources?.length) return t("source.unknown");
    const s = sources[0];
    if (s.type === "raid") {
      const raid = loot?.find((r) => r.id === s.raid);
      const boss = raid?.bosses.find((b) => b.id === s.boss);
      return [pick(raid?.name), pick(boss?.name)].filter(Boolean).join(" · ") || t("source.raid");
    }
    return [t(`source.${s.type}`), s.note].filter(Boolean).join(" · ");
  };
}

export function sourceType(sources?: ItemSource[]): string {
  return sources?.[0]?.type ?? "unknown";
}

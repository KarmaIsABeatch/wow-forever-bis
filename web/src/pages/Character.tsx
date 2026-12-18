import { useMemo, useState } from "react";
import type { CharacterData, EquipSlot, LootRaid, SlotGroup } from "../../../shared/types";
import { EQUIP_SLOTS } from "../../../shared/gamedata";
import { useData } from "../data";
import { useI18n } from "../i18n";
import { href } from "../router";
import {
  BisBar, classColor, ItemLink, LoadError, Loading, sourceType, StaleBadge, TimeAgo, useItems, useSourceLabel,
} from "../components";

const FILTERS = ["all", "raid", "dungeon", "crafted", "reputation", "other"] as const;

export function Character({ id }: { id: string }) {
  const { t, pick, lang } = useI18n();
  const { data: c, error } = useData<CharacterData>(`characters/${id}.json`);
  const { data: items } = useItems();
  const { data: loot } = useData<LootRaid[]>("loot.json");
  const sourceLabel = useSourceLabel();
  const [filter, setFilter] = useState<(typeof FILTERS)[number] | `raid:${string}`>("all");
  const [slot, setSlot] = useState<SlotGroup | "all">("all");

  const wishlist = useMemo(() => {
    if (!c) return [];
    return c.wishlist.filter((w) => {
      const it = items?.[w.itemId];
      const type = sourceType(it?.sources);
      if (slot !== "all" && w.slot !== slot) return false;
      if (filter === "all") return true;
      if (filter.startsWith("raid:")) return it?.sources?.some((s) => s.raid === filter.slice(5)) ?? false;
      if (filter === "other") return !["raid", "dungeon", "crafted", "reputation"].includes(type);
      return type === filter;
    });
  }, [c, items, filter, slot]);

  if (error) return <p className="py-16 text-center text-muted">{t("char.notFound")}</p>;
  if (!c || !items) return <Loading />;
  if (!c.equipped) return <LoadError />;

  const specName = pick(c.specName);
  const eqBySlot = new Map(c.equipped.map((e) => [e.slot, e]));
  const bisBySlot = new Map(c.bis.map((b) => [b.slot, b]));
  const slots = EQUIP_SLOTS.filter((s) => eqBySlot.has(s) || bisBySlot.get(s)?.itemId);
  const specHint = { talents: t("char.specFromTalents"), override: t("char.specOverride"), default: t("char.specDefault") }[c.specSource];
  const slotGroups = [...new Set(c.wishlist.map((w) => w.slot))];
  const src = c.bisSource;
  const srcDate = src?.updated
    ? new Date(`${src.updated}T12:00:00Z`).toLocaleDateString(lang === "fr" ? "fr-FR" : "en-GB", { day: "numeric", month: "short", year: "numeric" })
    : "";

  return (
    <section className="space-y-6">
      <a href={href()} className="text-sm text-muted hover:text-gold">← {t("common.back")}</a>

      <header className="panel flex flex-wrap items-center gap-4 p-4">
        {c.avatar ? <img src={c.avatar} alt="" className="h-16 w-16 rounded-lg border border-line" /> : null}
        <div className="min-w-0 flex-1">
          <h1 className="font-display text-2xl font-bold" style={{ color: classColor(c.classId) }}>
            {c.name} <span className="font-normal text-muted">{c.surname}</span>
          </h1>
          <p className="text-sm">
            {specName} {pick(c.className)} · <span className="text-muted">{specHint}</span>
          </p>
          {c.talentPoints.length ? (
            <p className="text-xs text-muted">
              {t("char.talents")}: {c.talentPoints.map((tp) => `${pick(tp.name)} ${tp.points}`).join(" / ")}
            </p>
          ) : null}
          {c.caps?.length ? (
            <p className="mt-1 flex flex-wrap gap-1.5 text-xs">
              {c.caps.map((cap) => {
                const pct = cap.group !== "DEFENSE";
                const reached = cap.value >= cap.cap;
                const parts = [t("char.capGear", { n: pct ? `${cap.gear}%` : String(cap.gear) })];
                if (cap.talent) parts.push(t(cap.talentSource === "talents" ? "char.capTalents" : "char.capGuide", { n: `${cap.talent}%` }));
                return (
                  <span
                    key={cap.group}
                    title={`${parts.join(" + ")}. ${t("char.capHint")}`}
                    className={`rounded border px-1.5 py-0.5 tabular-nums ${reached ? "border-[#1eff00]/40 text-[#1eff00]" : "border-line text-muted"}`}
                  >
                    {t(`cap.${cap.group}`)} {pct ? `${cap.value}%` : cap.value} / {pct ? `${cap.cap}%` : cap.cap}
                  </span>
                );
              })}
            </p>
          ) : null}
          {c.talentAdjust?.length ? (
            <p className="text-xs text-muted">{t("char.talentAdjust", { names: c.talentAdjust.join(", ") })}</p>
          ) : null}
        </div>
        <dl className="grid grid-cols-3 gap-4 text-center text-sm">
          <div>
            <dt className="text-xs text-muted">{t("roster.bis")}</dt>
            <dd><BisBar value={c.bisCompletion} /></dd>
          </div>
          <div>
            <dt className="text-xs text-muted">{t("common.ilvl")}</dt>
            <dd className="tabular-nums" title={t("char.ilvlPartial", { n: c.itemLevelKnown })}>{c.avgItemLevel ?? "—"}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted">{t("common.updated")}</dt>
            <dd className="text-xs"><TimeAgo iso={c.updatedAt} /> {c.stale ? <StaleBadge /> : null}</dd>
          </div>
        </dl>
      </header>

      <div className="panel overflow-hidden">
        <div className="border-b border-line px-4 py-3">
          <h2 className="font-display text-lg font-semibold text-gold">{t("char.gearTitle")}</h2>
          {src ? (
            <p className="text-xs text-muted">
              <a href={src.url} target="_blank" rel="noopener noreferrer" className="text-gold-dim hover:text-gold hover:underline">
                {t("char.bisSourceLine", { source: src.name, list: src.list ?? "", date: srcDate })} ↗
              </a>{" "}
              {t("char.bisLegend")}
            </p>
          ) : (
            <p className="text-xs text-muted">{t("char.bisNoGuide")}</p>
          )}
        </div>
        <div className="hidden grid-cols-[8rem_1fr_1fr] gap-3 border-b border-line/60 px-4 py-2 text-xs font-semibold uppercase tracking-wide text-muted sm:grid">
          <span />
          <span>{t("char.equipped")}</span>
          <span>{t("char.bis")}</span>
        </div>
        {slots.map((s: EquipSlot) => {
          const e = eqBySlot.get(s);
          const b = bisBySlot.get(s);
          return (
            <div key={s} className="grid grid-cols-1 gap-1 border-b border-line/40 px-4 py-2 last:border-0 sm:grid-cols-[8rem_1fr_1fr] sm:items-center sm:gap-3">
              <span className="text-xs font-semibold uppercase tracking-wide text-muted">{t(`slot.${s}`)}</span>
              <span className="min-w-0">
                <span className="flex min-w-0 items-center gap-2">
                  <ItemLink item={e ? items[e.itemId] : undefined} id={e?.itemId} score={e?.score} specName={specName} />
                  {e ? <span className="shrink-0 text-xs tabular-nums text-muted">{e.score}</span> : null}
                </span>
                {e?.enchant ? <span className="block pl-9 text-xs text-[#1eff00]/70">{pick(e.enchant)}</span> : null}
              </span>
              <span className="flex min-w-0 items-center gap-2">
                {b?.owned ? (
                  <span className="text-sm text-[#1eff00]" title={t("char.owned")}>✓ {t("char.owned")}</span>
                ) : (
                  <>
                    <ItemLink item={b?.itemId ? items[b.itemId] : undefined} id={b?.itemId ?? undefined} score={b?.itemId && !items[b.itemId]?.statsUnknown ? b.score : undefined} specName={specName} />
                    {b?.itemId && !items[b.itemId]?.statsUnknown ? <span className="shrink-0 text-xs tabular-nums text-muted">{b.score}</span> : null}
                    {b?.curated ? <span className="text-xs text-gold" title={t("char.curated", { source: src?.name ?? "" })}>★</span> : null}
                  </>
                )}
              </span>
            </div>
          );
        })}
      </div>

      <div className="panel">
        <div className="border-b border-line px-4 py-3">
          <h2 className="font-display text-lg font-semibold text-gold">{t("char.wishlist")}</h2>
          <p className="text-xs text-muted">{t("char.wishlistHint")}</p>
          <div className="mt-3 flex flex-wrap gap-2">
            <select
              value={filter}
              onChange={(e) => setFilter(e.target.value as typeof filter)}
              className="rounded border border-line bg-panel px-2 py-1 text-sm"
            >
              <option value="all">{t("common.all")}</option>
              {loot?.map((r) => (
                <option key={r.id} value={`raid:${r.id}`}>{t("source.raid")}: {pick(r.name)}</option>
              ))}
              <option value="dungeon">{t("source.dungeon")}</option>
              <option value="crafted">{t("source.crafted")}</option>
              <option value="reputation">{t("source.reputation")}</option>
              <option value="other">{t("source.other")} / {t("source.unknown")}</option>
            </select>
            <select
              value={slot}
              onChange={(e) => setSlot(e.target.value as typeof slot)}
              className="rounded border border-line bg-panel px-2 py-1 text-sm"
            >
              <option value="all">{t("common.all")}</option>
              {slotGroups.map((g) => (
                <option key={g} value={g}>{t(`slot.${g}`)}</option>
              ))}
            </select>
          </div>
        </div>
        {wishlist.length === 0 ? (
          <p className="px-4 py-6 text-sm text-muted">{t("char.noWishlist")}</p>
        ) : (
          <ol>
            {wishlist.map((w, i) => {
              const it = items[w.itemId];
              return (
                <li key={w.itemId} className="grid grid-cols-[1.5rem_1fr_auto] items-center gap-x-3 gap-y-0.5 border-b border-line/40 px-4 py-2 last:border-0">
                  <span className="text-xs tabular-nums text-muted">{i + 1}</span>
                  <span className="flex min-w-0 items-center gap-2">
                    <ItemLink item={it} id={w.itemId} specName={specName} />
                    {w.isBis ? <span className="text-xs font-bold text-gold" title={t("common.bisLong")}>BiS</span> : null}
                  </span>
                  {w.gain === null ? (
                    <span className="text-right text-xs text-muted" title={t("char.gainUnknown")}>?</span>
                  ) : (
                    <span className="text-right font-semibold tabular-nums text-[#1eff00]">{w.gain > 0 ? `+${w.gain}` : ""}</span>
                  )}
                  <span />
                  <span className="col-span-2 text-xs text-muted">
                    {t(`slot.${w.slot}`)} · {sourceLabel(it?.sources)}
                    {w.replaces.length ? (
                      <> · {t("char.replaces")} {w.replaces.map((r) => pick(items[r]?.name) || `#${r}`).join(" + ")}</>
                    ) : null}
                  </span>
                </li>
              );
            })}
          </ol>
        )}
      </div>
    </section>
  );
}

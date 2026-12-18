import { useMemo, useState } from "react";
import type { CatalogItem, CharacterData, EquipSlot, LootRaid, SlotGroup, TopGearFile } from "../../../shared/types";
import { EQUIP_SLOTS } from "../../../shared/gamedata";
import { useData } from "../data";
import { useI18n } from "../i18n";
import { href } from "../router";
import {
  classColor, Gain, ItemLink, LoadError, Loading, Moon, sourceType, StaleBadge, TimeAgo, useItems, useSourceLabel,
} from "../components";

const FILTERS = ["all", "raid", "dungeon", "crafted", "reputation", "other"] as const;
const MAIN_HAND = new Set(["WEAPON", "WEAPONMAINHAND", "TWOHWEAPON"]);
const OFF_HAND = new Set(["WEAPON", "WEAPONOFFHAND", "SHIELD", "HOLDABLE"]);

const groupOf = (s: EquipSlot): SlotGroup =>
  s.startsWith("finger") ? "finger" : s.startsWith("trinket") ? "trinket" : s === "main_hand" || s === "off_hand" ? "weapons" : (s as SlotGroup);

export function Character({ id }: { id: string }) {
  const { t, pick, lang } = useI18n();
  const { data: c, error } = useData<CharacterData>(`characters/${id}.json`);
  const { data: items } = useItems();
  const { data: loot } = useData<LootRaid[]>("loot.json");
  const { data: topGear } = useData<TopGearFile>("top-gear.json");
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

  if (error) return <p className="py-20 text-haze">{t("char.notFound")}</p>;
  if (!c || !items) return <Loading />;
  if (!c.equipped) return <LoadError />;

  const specName = pick(c.specName);
  const specClass = t("common.specClass", { spec: specName, class: pick(c.className) });
  const eqBySlot = new Map(c.equipped.map((e) => [e.slot, e]));
  const bisBySlot = new Map(c.bis.map((b) => [b.slot, b]));
  const slots = EQUIP_SLOTS.filter((s) => eqBySlot.has(s) || bisBySlot.get(s)?.itemId);
  const specHint = { talents: t("char.specFromTalents"), override: t("char.specOverride"), default: t("char.specDefault") }[c.specSource];
  const slotGroups = [...new Set(c.wishlist.map((w) => w.slot))];
  const bisFilled = c.bis.filter((b) => b.itemId !== null);
  const bisOwned = bisFilled.filter((b) => b.owned).length;
  const src = c.bisSource;
  const srcDate = src?.updated
    ? new Date(`${src.updated}T12:00:00Z`).toLocaleDateString(lang === "fr" ? "fr-FR" : "en-GB", { day: "numeric", month: "long", year: "numeric" })
    : "";
  const worn = new Set(c.equipped.map((e) => e.itemId));

  // What the spec's top players wear in each slot (Warcraft Logs)
  const top = topGear?.specs[c.specKey];
  const topFor = (s: EquipSlot): { item?: CatalogItem; id: number; pct: number } | null => {
    if (!top?.players) return null;
    const list = top.slots[groupOf(s)] ?? [];
    let e: { id: number; n: number } | undefined;
    if (s === "finger_2" || s === "trinket_2") e = list[1];
    else if (s === "main_hand") e = list.find((x) => MAIN_HAND.has(items[x.id]?.inventoryType ?? "WEAPON"));
    else if (s === "off_hand") {
      const main = list.find((x) => MAIN_HAND.has(items[x.id]?.inventoryType ?? "WEAPON"));
      if (main && items[main.id]?.inventoryType === "TWOHWEAPON") return null;
      e = list.find((x) => x !== main && OFF_HAND.has(items[x.id]?.inventoryType ?? ""));
    } else e = list[0];
    return e ? { item: items[e.id], id: e.id, pct: Math.round((e.n / top.players) * 100) } : null;
  };
  const showTop = !!top?.players;

  return (
    <section>
      <a href={href()} className="text-[15px] text-moonwell underline decoration-moonwell/40 underline-offset-2 hover:decoration-moonwell">{t("char.backToRoster")}</a>

      <header className="mt-3 flex flex-col gap-6 rounded-sm bg-dusk/60 px-5 py-6 sm:flex-row sm:items-center sm:px-8">
        <div className="flex min-w-0 flex-1 items-start gap-5">
          {c.avatar ? (
            <img src={c.avatar} alt="" className="h-16 w-16 shrink-0 rounded-full border border-rule bg-night sm:h-20 sm:w-20" />
          ) : null}
          <div className="min-w-0">
            <h1 className="font-display text-[2.2rem] leading-tight sm:text-[2.9rem]" style={{ color: classColor(c.classId) }}>
              {c.name} <span className="text-haze">{c.surname}</span>
            </h1>
            <p className="mt-1 text-[18px]">
              {specClass}<span className="text-haze">, {specHint}</span>
            </p>
            {c.talentPoints.length ? (
              <p className="text-[15px] text-haze">
                {t("char.talentsLine", { list: c.talentPoints.map((tp) => `${pick(tp.name)} ${tp.points}`).join(", ") })}
              </p>
            ) : null}
            {c.caps?.length ? (
              <p className="mt-3 flex flex-wrap gap-2 text-[14px]">
                {c.caps.map((cap) => {
                  const pct = cap.group !== "DEFENSE";
                  const reached = cap.value >= cap.cap;
                  const parts = [t("char.capGear", { n: pct ? `${cap.gear}%` : String(cap.gear) })];
                  if (cap.talent) parts.push(t(cap.talentSource === "talents" ? "char.capTalents" : "char.capGuide", { n: `${cap.talent}%` }));
                  return (
                    <span
                      key={cap.group}
                      title={`${parts.join(" + ")}. ${t("char.capHint")}`}
                      className={`rounded-full border px-2.5 py-0.5 tabular-nums ${reached ? "border-gain/50 text-gain" : "border-rule text-haze"}`}
                    >
                      {t(`cap.${cap.group}`)} {pct ? `${cap.value}%` : cap.value} / {pct ? `${cap.cap}%` : cap.cap}
                    </span>
                  );
                })}
              </p>
            ) : null}
            {c.talentAdjust?.length ? (
              <p className="mt-2 text-[14px] text-haze">{t("char.talentAdjust", { names: c.talentAdjust.join(", ") })}</p>
            ) : null}
          </div>
        </div>
        <div className="flex items-center gap-5 sm:flex-col sm:items-center sm:gap-2 sm:text-center">
          <Moon value={c.bisCompletion} size={96} className="moonrise" label={t("roster.bisHint", { n: c.bisCompletion })} />
          <div className="sm:mt-1">
            <p className="text-[17px]">{t("char.bisCount", { owned: bisOwned, total: bisFilled.length })}</p>
            <p className="text-[14px] text-haze">
              <span title={t("char.ilvlPartial", { n: c.itemLevelKnown })}>{t("common.ilvl")} {c.avgItemLevel ?? "—"}</span>
              {", "}
              <TimeAgo iso={c.updatedAt} />
            </p>
            {c.stale ? <p className="mt-1"><StaleBadge /></p> : null}
          </div>
        </div>
      </header>

      <section className="mt-12" aria-labelledby="gear-title">
        <h2 id="gear-title" className="font-display text-[1.75rem]">{t("char.gearTitle")}</h2>
        <div className="mt-1 max-w-3xl space-y-1 text-[15px] text-haze">
          {src ? (
            <p>
              <a href={src.url} target="_blank" rel="noopener noreferrer" className="text-moonwell underline decoration-moonwell/40 underline-offset-2 hover:decoration-moonwell">
                {t("char.bisSourceLine", { source: src.name, list: src.list ?? "", date: srcDate })}
              </a>{" "}
              {t("char.bisLegend")}
            </p>
          ) : (
            <p>{t("char.bisNoGuide")}</p>
          )}
          {showTop ? <p>{t("char.topPlayersHint", { n: top!.players, spec: specClass })}</p> : null}
        </div>

        <div className="mt-5">
          <div className={`hidden gap-4 border-b border-rule px-3 pb-2 text-[14px] text-haze lg:grid ${showTop ? "lg:grid-cols-[7rem_1fr_1fr_1fr]" : "lg:grid-cols-[7rem_1fr_1fr]"}`}>
            <span>{t("char.slot")}</span>
            <span>{t("char.equipped")}</span>
            <span>{t("char.bis")}</span>
            {showTop ? <span>{t("char.topPlayers")}</span> : null}
          </div>
          {slots.map((s: EquipSlot) => {
            const e = eqBySlot.get(s);
            const b = bisBySlot.get(s);
            const bItem = b?.itemId ? items[b.itemId] : undefined;
            const tp = showTop ? topFor(s) : null;
            return (
              <div
                key={s}
                className={`grid grid-cols-[5.5rem_minmax(0,1fr)] items-center gap-x-3 gap-y-1.5 border-b border-rule/60 px-3 py-3 lg:gap-4 ${showTop ? "lg:grid-cols-[7rem_1fr_1fr_1fr]" : "lg:grid-cols-[7rem_1fr_1fr]"}`}
              >
                <span className="col-span-2 text-[15px] text-haze lg:col-span-1">{t(`slot.${s}`)}</span>

                <span className="text-[13px] text-haze lg:hidden">{t("char.equipped")}</span>
                <span className="min-w-0">
                  <span className="flex min-w-0 items-center gap-2">
                    <ItemLink item={e ? items[e.itemId] : undefined} id={e?.itemId} score={e?.score} specName={specName} />
                    {e ? <span className="shrink-0 text-[14px] tabular-nums text-haze">{e.score}</span> : null}
                  </span>
                  {e?.enchant ? <span className="block pl-9 text-[13px] text-gain/80">{pick(e.enchant)}</span> : null}
                </span>

                <span className="text-[13px] text-haze lg:hidden">{t("char.bis")}</span>
                <span className="flex min-w-0 items-center gap-2">
                  {b?.owned ? (
                    <span className="text-[15px] text-gain">✓ {t("char.owned")}</span>
                  ) : (
                    <>
                      <ItemLink item={bItem} id={b?.itemId ?? undefined} score={bItem && !bItem.statsUnknown ? b?.score : undefined} specName={specName} />
                      {bItem && !bItem.statsUnknown ? <span className="shrink-0 text-[14px] tabular-nums text-haze">{b?.score}</span> : null}
                      {b?.curated ? <span className="shrink-0 text-moon" title={t("char.curated", { source: src?.name ?? "" })}>★</span> : null}
                    </>
                  )}
                </span>

                {showTop ? (
                  <>
                    <span className="text-[13px] text-haze lg:hidden">{t("char.topPlayers")}</span>
                    <span className="flex min-w-0 items-center gap-2">
                      {tp ? (
                        <>
                          <ItemLink item={tp.item} id={tp.id} size={24} specName={specName} className="text-[15px]" />
                          <span className="shrink-0 text-[14px] tabular-nums text-haze" title={t("char.worn", { pct: tp.pct })}>
                            {tp.pct}%{worn.has(tp.id) ? <span className="ml-1 text-gain">✓</span> : null}
                          </span>
                        </>
                      ) : (
                        <span className="text-haze">—</span>
                      )}
                    </span>
                  </>
                ) : null}
              </div>
            );
          })}
        </div>
      </section>

      <section className="mt-14" aria-labelledby="wish-title">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="max-w-2xl">
            <h2 id="wish-title" className="font-display text-[1.75rem]">{t("char.wishlist")}</h2>
            <p className="mt-1 text-[15px] text-haze">{t("char.wishlistHint")}</p>
          </div>
          <div className="flex flex-wrap gap-2 text-[15px]">
            <select
              value={filter}
              onChange={(e) => setFilter(e.target.value as typeof filter)}
              aria-label={t("char.source")}
              className="rounded-sm border border-rule bg-dusk px-2 py-1"
            >
              <option value="all">{t("common.all")}</option>
              {loot?.map((r) => (
                <option key={r.id} value={`raid:${r.id}`}>{pick(r.name)}</option>
              ))}
              <option value="dungeon">{t("source.dungeon")}</option>
              <option value="crafted">{t("source.crafted")}</option>
              <option value="reputation">{t("source.reputation")}</option>
              <option value="other">{t("source.other")}</option>
            </select>
            <select
              value={slot}
              onChange={(e) => setSlot(e.target.value as typeof slot)}
              aria-label={t("char.slot")}
              className="rounded-sm border border-rule bg-dusk px-2 py-1"
            >
              <option value="all">{t("common.all")}</option>
              {slotGroups.map((g) => (
                <option key={g} value={g}>{t(`slot.${g}`)}</option>
              ))}
            </select>
          </div>
        </div>
        {wishlist.length === 0 ? (
          <p className="mt-6 text-haze">{t("char.noWishlist")}</p>
        ) : (
          <ol className="mt-4">
            {wishlist.map((w) => {
              const it = items[w.itemId];
              return (
                <li key={w.itemId} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-0.5 border-b border-rule/60 px-3 py-2.5">
                  <span className="flex min-w-0 items-center gap-2">
                    <ItemLink item={it} id={w.itemId} specName={specName} />
                    {w.isBis ? <span className="shrink-0 text-moon" title={t("common.bisLong")}>★</span> : null}
                  </span>
                  <span className="text-right text-[17px] font-medium">
                    {w.gain === null ? <span className="text-[14px] font-normal text-haze" title={t("char.gainUnknown")}>?</span> : <Gain value={w.gain} />}
                  </span>
                  <span className="col-span-2 pl-9 text-[14px] text-haze">
                    {t(`slot.${w.slot}`)}, {sourceLabel(it?.sources)}
                    {w.replaces.length ? (
                      <>. {t("char.replaces")} {w.replaces.map((r) => pick(items[r]?.name) || `#${r}`).join(" + ")}</>
                    ) : null}
                  </span>
                </li>
              );
            })}
          </ol>
        )}
      </section>
    </section>
  );
}

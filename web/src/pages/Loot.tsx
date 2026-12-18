import { useMemo, useState } from "react";
import type { LootItemRanking, LootRaid, RosterEntry } from "../../../shared/types";
import { useData } from "../data";
import { useI18n } from "../i18n";
import { href } from "../router";
import { classColor, ItemLink, LoadError, Loading, useItems } from "../components";

const TOP = 5;

export function Loot({ raidId }: { raidId?: string }) {
  const { t, pick } = useI18n();
  const { data: loot, error } = useData<LootRaid[]>("loot.json");
  const { data: roster } = useData<RosterEntry[]>("roster.json");
  const { data: items } = useItems();
  const [q, setQ] = useState("");
  const people = useMemo(() => new Map((roster ?? []).map((r) => [r.id, r])), [roster]);

  if (error) return <LoadError />;
  if (!loot || !items) return <Loading />;
  const raid = loot.find((r) => r.id === raidId) ?? loot[0];
  if (!raid) return <p className="text-muted">—</p>;

  const needle = q.trim().toLowerCase();
  const match = (i: LootItemRanking) =>
    !needle ||
    [items[i.itemId]?.name.en, items[i.itemId]?.name.fr].some((n) => n?.toLowerCase().includes(needle));

  return (
    <section className="space-y-4">
      <div>
        <h1 className="font-display text-2xl font-bold text-gold">{t("loot.title")}</h1>
        <p className="text-sm text-muted">{t("loot.hint")}</p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {loot.map((r) => (
          <a
            key={r.id}
            href={href("loot", r.id)}
            className={`rounded px-3 py-1.5 text-sm font-semibold ${r.id === raid.id ? "bg-gold/20 text-gold" : "bg-panel text-muted hover:text-white"}`}
          >
            {pick(r.name)} <span className="text-xs opacity-60">({r.size})</span>
          </a>
        ))}
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder={t("common.search")}
          className="ml-auto w-full rounded border border-line bg-panel px-3 py-1.5 text-sm sm:w-64"
        />
      </div>

      {raid.bosses.map((b) => {
        const list = b.items.filter(match);
        if (needle && !list.length) return null;
        return (
          <div key={b.id} className="panel overflow-hidden">
            <h2 className="flex items-baseline justify-between border-b border-line px-4 py-3">
              <span className="font-display text-lg font-semibold text-gold">{pick(b.name)}</span>
              <span className="text-xs text-muted">{t("loot.items", { n: b.items.length })}</span>
            </h2>
            {b.items.length === 0 ? (
              <p className="px-4 py-3 text-sm text-muted">{t("loot.noBossLoot")}</p>
            ) : (
              list.map((i) => <LootRow key={i.itemId} row={i} people={people} />)
            )}
          </div>
        );
      })}
    </section>
  );
}

function LootRow({ row, people }: { row: LootItemRanking; people: Map<number, RosterEntry> }) {
  const { t, pick } = useI18n();
  const { data: items } = useItems();
  const [all, setAll] = useState(false);
  const item = items?.[row.itemId];
  const shown = all ? row.candidates : row.candidates.slice(0, TOP);
  return (
    <div className="grid gap-2 border-b border-line/40 px-4 py-2.5 last:border-0 md:grid-cols-[minmax(0,18rem)_1fr] md:items-start">
      <div className="min-w-0">
        <ItemLink item={item} id={row.itemId} />
        {row.tokenFor ? <div className="mt-0.5 text-xs text-muted">{t("loot.token")}</div> : null}
      </div>
      <div className="flex flex-wrap gap-1.5">
        {item?.statsUnknown && row.candidates.length === 0 ? (
          <span className="text-sm italic text-muted" title={t("loot.noStatsHint")}>{t("loot.noStats")}</span>
        ) : row.candidates.length === 0 ? (
          <span className="text-sm text-muted">{t("loot.nobody")}</span>
        ) : null}
        {shown.map((c) => {
          const p = people.get(c.characterId);
          const resolved = c.resolvedItemId !== row.itemId ? items?.[c.resolvedItemId] : undefined;
          return (
            <a
              key={c.characterId}
              href={href("character", c.characterId)}
              title={[resolved ? `${t("loot.tokenFor")} ${pick(resolved.name)}` : "", c.gain === null ? t("loot.bisNoGain") : ""].filter(Boolean).join(" · ") || undefined}
              className="inline-flex items-center gap-1.5 rounded border border-line bg-black/30 px-2 py-1 text-sm hover:border-gold-dim"
            >
              {c.isBis ? <span className="text-gold">★</span> : null}
              <span style={{ color: classColor(p?.classId ?? 0) }}>{p?.name ?? `#${c.characterId}`}</span>
              {c.gain !== null && c.gain > 0 ? <span className="tabular-nums text-xs text-[#1eff00]">+{Math.round(c.gain)}</span> : null}
            </a>
          );
        })}
        {row.candidates.length > TOP ? (
          <button onClick={() => setAll(!all)} className="px-2 text-xs text-muted hover:text-gold">
            {all ? t("common.showLess") : t("common.showAll", { n: row.candidates.length })}
          </button>
        ) : null}
      </div>
    </div>
  );
}

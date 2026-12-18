import { useMemo, useState } from "react";
import type { LootItemRanking, LootRaid, RosterEntry } from "../../../shared/types";
import { useData } from "../data";
import { useI18n } from "../i18n";
import { href } from "../router";
import { classColor, Gain, ItemLink, LoadError, Loading, useItems } from "../components";

const TOP = 5;

const scrollToBoss = (id: string) => {
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  document.getElementById(`boss-${id}`)?.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
};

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
  if (!raid) return <p className="text-haze">—</p>;

  const needle = q.trim().toLowerCase();
  const match = (i: LootItemRanking) =>
    !needle ||
    [items[i.itemId]?.name.en, items[i.itemId]?.name.fr].some((n) => n?.toLowerCase().includes(needle));
  const bosses = raid.bosses.map((b) => ({ boss: b, list: b.items.filter(match) })).filter((x) => !needle || x.list.length);

  return (
    <section>
      <h1 className="font-display text-[2.4rem] leading-tight">{t("loot.title")}</h1>
      <p className="mt-1 max-w-3xl text-haze">{t("loot.hint")}</p>

      {/* Phones: the raid tabs scroll sideways on one line (the rule is an inset shadow so the
          active underline is not clipped); wider screens: tabs and search share the ruled line. */}
      <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-end sm:gap-x-6 sm:border-b sm:border-rule">
        <nav
          aria-label={t("loot.raids")}
          className="scroll-x -mx-4 flex gap-x-6 px-4 shadow-[inset_0_-1px_0_var(--color-rule)] sm:mx-0 sm:flex-wrap sm:px-0 sm:shadow-none"
        >
          {loot.map((r) => (
            <a
              key={r.id}
              href={href("loot", r.id)}
              aria-current={r.id === raid.id ? "page" : undefined}
              className={`shrink-0 whitespace-nowrap border-b-2 pb-2 text-[17px] sm:-mb-px ${r.id === raid.id ? "border-moonwell text-moonlight" : "border-transparent text-haze hover:text-moonlight"}`}
            >
              {pick(r.name)} <span className="text-[14px] text-haze">{r.size}</span>
            </a>
          ))}
        </nav>
        <input
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder={t("common.search")}
          aria-label={t("common.search")}
          className="w-full rounded-sm border border-rule bg-dusk px-3 py-1.5 text-[15px] placeholder:text-haze sm:mb-2 sm:ml-auto sm:w-72"
        />
      </div>

      {/* Phones: bosses as a strip that stays under the finger while scrolling */}
      <div className="scroll-x sticky top-0 z-10 -mx-4 flex gap-2 bg-night/95 px-4 py-3 backdrop-blur lg:hidden">
        {bosses.map(({ boss }) => (
          <button
            key={boss.id}
            onClick={() => scrollToBoss(boss.id)}
            className="shrink-0 rounded-full border border-rule px-3 py-1 text-[14px] text-haze hover:text-moonlight"
          >
            {pick(boss.name)}
          </button>
        ))}
      </div>

      <div className="lg:mt-8 lg:grid lg:grid-cols-[13rem_minmax(0,1fr)] lg:gap-10">
        <nav aria-label={pick(raid.name)} className="hidden lg:block">
          <ol className="sticky top-6 space-y-1 border-l border-rule">
            {bosses.map(({ boss }) => (
              <li key={boss.id}>
                <button
                  onClick={() => scrollToBoss(boss.id)}
                  className="-ml-px border-l-2 border-transparent py-1 pl-4 text-left text-[15px] leading-snug text-haze hover:border-moonwell hover:text-moonlight"
                >
                  {pick(boss.name)}
                </button>
              </li>
            ))}
          </ol>
        </nav>

        <div>
          {bosses.map(({ boss, list }) => (
            <section key={boss.id} id={`boss-${boss.id}`} className="scroll-mt-16 pt-6 first:pt-2 lg:scroll-mt-6">
              <h2 className="flex items-baseline justify-between gap-4 border-b border-rule pb-2">
                <span className="font-display text-[1.6rem] leading-tight">{pick(boss.name)}</span>
                <span className="shrink-0 text-[14px] text-haze">{t("loot.items", { n: boss.items.length })}</span>
              </h2>
              {boss.items.length === 0 ? (
                <p className="py-3 text-haze">{t("loot.noBossLoot")}</p>
              ) : (
                list.map((i) => <LootRow key={i.itemId} row={i} people={people} />)
              )}
            </section>
          ))}
        </div>
      </div>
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
    <div className="grid gap-2 border-b border-rule/60 py-3 md:grid-cols-[minmax(0,17rem)_1fr] md:items-start md:gap-6">
      <div className="min-w-0">
        <ItemLink item={item} id={row.itemId} />
        {row.tokenFor ? <div className="mt-0.5 pl-9 text-[13px] text-haze">{t("loot.token")}</div> : null}
      </div>
      <div className="flex flex-wrap items-center gap-1.5">
        {item?.statsUnknown && row.candidates.length === 0 ? (
          <span className="text-[15px] italic text-haze" title={t("loot.noStatsHint")}>{t("loot.noStats")}</span>
        ) : row.candidates.length === 0 ? (
          <span className="text-[15px] text-haze">{t("loot.nobody")}</span>
        ) : null}
        {shown.map((c) => {
          const p = people.get(c.characterId);
          const resolved = c.resolvedItemId !== row.itemId ? items?.[c.resolvedItemId] : undefined;
          const title = [resolved ? `${t("loot.tokenFor")} ${pick(resolved.name)}` : "", c.gain === null ? t("loot.bisNoGain") : ""]
            .filter(Boolean).join(". ");
          return (
            <a
              key={c.characterId}
              href={href("character", c.characterId)}
              title={title || undefined}
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[15px] hover:border-moonwell ${c.isBis ? "border-moon/40 bg-moon/[0.06]" : "border-rule"}`}
            >
              {c.isBis ? <span className="text-moon" aria-label={t("common.bisLong")}>★</span> : null}
              <span style={{ color: classColor(p?.classId ?? 0) }}>{p?.name ?? `#${c.characterId}`}</span>
              <Gain value={c.gain} className="text-[14px]" />
            </a>
          );
        })}
        {row.candidates.length > TOP ? (
          <button onClick={() => setAll(!all)} className="px-2 text-[14px] text-haze underline decoration-rule underline-offset-2 hover:text-moonlight">
            {all ? t("common.showLess") : t("common.showAll", { n: row.candidates.length })}
          </button>
        ) : null}
      </div>
    </div>
  );
}

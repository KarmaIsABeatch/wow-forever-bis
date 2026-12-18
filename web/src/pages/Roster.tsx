import { useMemo, useState } from "react";
import type { RosterEntry } from "../../../shared/types";
import { useData } from "../data";
import { useI18n } from "../i18n";
import { href } from "../router";
import { BisBar, classColor, ItemLink, LoadError, Loading, StaleBadge, TimeAgo, useItems } from "../components";

type SortKey = "name" | "class" | "ilvl" | "bis";

export function Roster() {
  const { t, pick } = useI18n();
  const { data: roster, error } = useData<RosterEntry[]>("roster.json");
  const { data: items } = useItems();
  const [cls, setCls] = useState<number | null>(null);
  const [sort, setSort] = useState<SortKey>("class");

  const classes = useMemo(() => {
    const m = new Map<number, RosterEntry["className"]>();
    roster?.forEach((r) => m.set(r.classId, r.className));
    return [...m.entries()].sort((a, b) => a[0] - b[0]);
  }, [roster]);

  const rows = useMemo(() => {
    const list = (roster ?? []).filter((r) => cls === null || r.classId === cls);
    const cmp: Record<SortKey, (a: RosterEntry, b: RosterEntry) => number> = {
      name: (a, b) => a.name.localeCompare(b.name),
      class: (a, b) => a.classId - b.classId || a.name.localeCompare(b.name),
      ilvl: (a, b) => (b.avgItemLevel ?? 0) - (a.avgItemLevel ?? 0),
      bis: (a, b) => b.bisCompletion - a.bisCompletion,
    };
    return [...list].sort(cmp[sort]);
  }, [roster, cls, sort]);

  if (error) return <LoadError />;
  if (!roster) return <Loading />;

  const SortBtn = ({ k, children }: { k: SortKey; children: string }) => (
    <button onClick={() => setSort(k)} className={sort === k ? "text-gold" : "hover:text-white"}>
      {children}
      {sort === k ? " ▾" : ""}
    </button>
  );

  return (
    <section>
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold text-gold">{t("roster.title")}</h1>
          <p className="text-sm text-muted">{t("roster.count", { n: roster.length })}</p>
        </div>
        <div className="flex flex-wrap gap-1">
          <button
            onClick={() => setCls(null)}
            className={`rounded px-2 py-1 text-xs font-semibold ${cls === null ? "bg-gold/20 text-gold" : "bg-panel text-muted"}`}
          >
            {t("common.all")}
          </button>
          {classes.map(([id, name]) => (
            <button
              key={id}
              onClick={() => setCls(cls === id ? null : id)}
              className={`rounded px-2 py-1 text-xs font-semibold ${cls === id ? "bg-white/10" : "bg-panel opacity-70 hover:opacity-100"}`}
              style={{ color: classColor(id) }}
            >
              {pick(name)}
            </button>
          ))}
        </div>
      </div>

      {roster.length === 0 ? (
        <p className="panel p-6 text-muted">{t("roster.empty")}</p>
      ) : (
        <div className="panel overflow-hidden">
          <div className="hidden grid-cols-[2fr_1fr_0.7fr_1fr_2fr_0.8fr] gap-3 border-b border-line px-4 py-2 text-xs font-semibold uppercase tracking-wide text-muted md:grid">
            <SortBtn k="name">{t("roster.name")}</SortBtn>
            <SortBtn k="class">{t("roster.spec")}</SortBtn>
            <SortBtn k="ilvl">{t("common.ilvlShort")}</SortBtn>
            <SortBtn k="bis">{t("roster.bis")}</SortBtn>
            <span>{t("roster.top")}</span>
            <span>{t("common.updated")}</span>
          </div>
          {rows.map((r) => (
            <a
              key={r.id}
              href={href("character", r.id)}
              className="grid grid-cols-[auto_1fr_auto] items-center gap-x-3 gap-y-1 border-b border-line/60 px-4 py-2.5 transition last:border-0 hover:bg-white/[0.03] md:grid-cols-[2fr_1fr_0.7fr_1fr_2fr_0.8fr]"
            >
              <span className="flex min-w-0 items-center gap-3">
                {r.avatar ? (
                  <img src={r.avatar} alt="" className="h-9 w-9 rounded-full border border-line" loading="lazy" />
                ) : (
                  <span className="h-9 w-9 rounded-full bg-panel-2" />
                )}
                <span className="min-w-0">
                  <span className="block truncate font-semibold" style={{ color: classColor(r.classId) }}>
                    {r.name} <span className="font-normal text-muted">{r.surname}</span>
                  </span>
                  <span className="block text-xs text-muted md:hidden">
                    {pick(r.specName)} {pick(r.className)}
                  </span>
                </span>
                {r.stale ? <StaleBadge /> : null}
              </span>
              <span className="hidden text-sm md:block">
                {pick(r.specName)} <span className="text-muted">{pick(r.className)}</span>
              </span>
              <span className="hidden tabular-nums text-sm md:block">{r.avgItemLevel ?? "—"}</span>
              <span className="justify-self-end md:justify-self-start">
                <BisBar value={r.bisCompletion} />
              </span>
              <span className="col-span-3 flex gap-1.5 md:col-span-1">
                {r.topUpgrades.map((u) => (
                  <span key={u.itemId} className="flex items-center gap-1">
                    <ItemLink item={items?.[u.itemId]} id={u.itemId} size={24} showName={false} />
                    {u.gain !== null && u.gain > 0 ? (
                      <span className="text-xs text-[#1eff00]">+{Math.round(u.gain)}</span>
                    ) : u.isBis ? (
                      <span className="text-xs text-gold">★</span>
                    ) : null}
                  </span>
                ))}
              </span>
              <span className="hidden text-xs text-muted md:block">
                <TimeAgo iso={r.updatedAt} />
              </span>
            </a>
          ))}
        </div>
      )}
    </section>
  );
}

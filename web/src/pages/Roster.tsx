import { useMemo, useState } from "react";
import type { Meta, RosterEntry } from "../../../shared/types";
import { useData } from "../data";
import { useI18n } from "../i18n";
import { href } from "../router";
import { classColor, Gain, ItemLink, LoadError, Loading, Moon, StaleBadge, TimeAgo, useItems } from "../components";

type SortKey = "name" | "class" | "ilvl" | "bis";
const COLS = "md:grid-cols-[minmax(0,2.3fr)_minmax(0,1.4fr)_3.5rem_5.5rem_minmax(0,1.8fr)_6.5rem]";

export function Roster() {
  const { t, pick, lang } = useI18n();
  const { data: roster, error } = useData<RosterEntry[]>("roster.json");
  const { data: meta } = useData<Meta>("meta.json");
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

  const sorts: [SortKey, string][] = [
    ["class", t("roster.sortClass")], ["name", t("roster.name")], ["ilvl", t("common.ilvl")], ["bis", t("roster.bis")],
  ];
  const Head = ({ k, children, className = "" }: { k?: SortKey; children: string; className?: string }) =>
    k ? (
      <button
        onClick={() => setSort(k)}
        aria-sort={sort === k ? "descending" : undefined}
        className={`text-left ${sort === k ? "text-moonlight underline decoration-moonwell decoration-2 underline-offset-4" : "hover:text-moonlight"} ${className}`}
      >
        {children}
      </button>
    ) : (
      <span className={className}>{children}</span>
    );

  return (
    <section>
      <div className="flex flex-wrap items-end justify-between gap-x-8 gap-y-4">
        <div>
          <h1 className="font-display text-[2.4rem] leading-tight">{t("roster.title")}</h1>
          <p className="mt-1 text-haze">
            {t("roster.count", { n: roster.length })}.{" "}
            {meta ? <>{t("roster.checked")} <TimeAgo iso={meta.generatedAt} />.</> : null}
          </p>
        </div>
        <label className="flex items-center gap-2 text-[15px] text-haze md:hidden">
          {t("roster.sort")}
          <select
            value={sort}
            onChange={(e) => setSort(e.target.value as SortKey)}
            className="rounded-sm border border-rule bg-dusk px-2 py-1 text-moonlight"
          >
            {sorts.map(([k, label]) => <option key={k} value={k}>{label}</option>)}
          </select>
        </label>
      </div>

      <div role="group" aria-label={t("roster.filterClass")} className="mt-6 flex flex-wrap gap-1.5">
        <button
          onClick={() => setCls(null)}
          aria-pressed={cls === null}
          className={`rounded-full border px-3 py-0.5 text-[15px] ${cls === null ? "border-moonwell text-moonlight" : "border-rule text-haze hover:text-moonlight"}`}
        >
          {t("common.all")}
        </button>
        {classes.map(([id, name]) => (
          <button
            key={id}
            onClick={() => setCls(cls === id ? null : id)}
            aria-pressed={cls === id}
            className={`rounded-full border px-3 py-0.5 text-[15px] ${cls === id ? "bg-dusk-2" : "border-rule opacity-80 hover:opacity-100"}`}
            style={{ color: classColor(id), borderColor: cls === id ? classColor(id) : undefined }}
          >
            {pick(name)}
          </button>
        ))}
      </div>

      {roster.length === 0 ? (
        <p className="mt-8 text-haze">{t("roster.empty")}</p>
      ) : (
        <div className="mt-6">
          <div className={`hidden gap-4 border-b border-rule px-3 pb-2 text-[14px] text-haze md:grid ${COLS}`}>
            <Head k="name">{t("roster.name")}</Head>
            <Head k="class">{t("roster.spec")}</Head>
            <Head k="ilvl">{t("common.ilvlShort")}</Head>
            <Head k="bis">{t("roster.bis")}</Head>
            <Head>{t("roster.top")}</Head>
            <Head className="text-right">{t("common.updated")}</Head>
          </div>
          <ul>
            {rows.map((r) => (
              <li key={r.id} className="border-b border-rule/60">
                <a
                  href={href("character", r.id)}
                  className={`grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 px-3 py-3 transition-colors hover:bg-dusk/70 md:gap-4 ${COLS}`}
                >
                  <span className="col-span-2 flex min-w-0 items-center gap-3 md:col-span-1">
                    {r.avatar ? (
                      <img src={r.avatar} alt="" className="h-10 w-10 shrink-0 rounded-full border border-rule bg-dusk" loading="lazy" />
                    ) : (
                      <span className="h-10 w-10 shrink-0 rounded-full border border-rule bg-dusk" />
                    )}
                    <span className="min-w-0">
                      <span className="block truncate text-[18px] font-medium leading-tight" style={{ color: classColor(r.classId) }}>
                        {r.name} <span className="font-normal text-haze">{r.surname}</span>
                      </span>
                      <span className="block truncate text-[14px] text-haze md:hidden">
                        {t("common.specClass", { spec: pick(r.specName), class: pick(r.className) })}
                      </span>
                    </span>
                    {r.stale ? <StaleBadge /> : null}
                  </span>
                  <span className="hidden truncate md:block">
                    {lang === "fr" ? (
                      <><span className="text-haze">{pick(r.className)}</span> {pick(r.specName)}</>
                    ) : (
                      <>{pick(r.specName)} <span className="text-haze">{pick(r.className)}</span></>
                    )}
                  </span>
                  <span className="hidden tabular-nums md:block">{r.avgItemLevel ?? "—"}</span>
                  <span className="flex items-center gap-2 justify-self-end md:justify-self-start" title={t("roster.bisHint", { n: r.bisCompletion })}>
                    <Moon value={r.bisCompletion} size={24} />
                    <span className="w-9 text-[15px] tabular-nums">{r.bisCompletion}%</span>
                  </span>
                  <span className="col-span-3 flex flex-wrap gap-x-3 gap-y-1 pl-[52px] md:col-span-1 md:pl-0">
                    {r.topUpgrades.map((u) => (
                      <span key={u.itemId} className="flex items-center gap-1">
                        <ItemLink item={items?.[u.itemId]} id={u.itemId} size={24} showName={false} focusable={false} />
                        {u.gain !== null && u.gain > 0 ? (
                          <Gain value={u.gain} className="text-[14px]" />
                        ) : u.isBis ? (
                          <span className="text-[14px] text-moon" title={t("common.bisLong")}>★</span>
                        ) : null}
                      </span>
                    ))}
                  </span>
                  <span className="hidden text-right text-[14px] text-haze md:block">
                    <TimeAgo iso={r.updatedAt} />
                  </span>
                </a>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}

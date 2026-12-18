import { useMemo, useState } from "react";
import type { Role, Summary } from "../../../shared/types";
import { useI18n } from "../i18n";
import { Empty, PageTitle, Parse, RaiderName, Segmented, SortHeader, Tip } from "../components";
import { compare, fmtDate, fmtNumber, parseColor, perfAvg, ROLES } from "../lib";

type Stat = "best" | "median" | "last";

/** Every raider against every boss of one raid: their best, median or last parse. */
export function Parses({ summary }: { summary: Summary }) {
  const { t, pick, lang } = useI18n();
  const latestZone = summary.nights.find((n) => n.kills > 0)?.zone ?? summary.zones[0]?.id ?? null;
  const [zoneId, setZoneId] = useState<number | null>(latestZone);
  const [role, setRole] = useState<Role | "all">("all");
  const [stat, setStat] = useState<Stat>("best");
  const [sort, setSort] = useState<{ key: string; dir: 1 | -1 }>({ key: "avg", dir: -1 });
  const zone = summary.zones.find((z) => z.id === zoneId) ?? summary.zones[0];
  const bosses = useMemo(() => (zone ? zone.bosses.filter((b) => summary.raiders.some((r) => r.bosses[b.id])) : []), [zone, summary.raiders]);
  const ids = bosses.map((b) => b.id);

  const rows = useMemo(
    () =>
      summary.raiders
        .filter((r) => (role === "all" || r.role === role) && ids.some((b) => r.bosses[b]))
        .sort((a, b) =>
          compare(a, b, (r) => (sort.key === "name" ? r.name : sort.key === "avg" ? perfAvg(r, ids, stat) : r.bosses[sort.key]?.[stat] ?? null), sort.key === "name" ? (sort.dir === -1 ? 1 : -1) : sort.dir),
        ),
    [summary.raiders, role, ids.join(), stat, sort],
  );

  if (!zone) return <Empty>{t("common.noLogs")}</Empty>;
  return (
    <>
      <PageTitle title={t("parses.title")} sub={t("parses.sub")} />
      <div className="mb-4 flex flex-wrap gap-x-8 gap-y-2">
        <Segmented label={t("filter.raid")} value={zone.id} options={summary.zones.map((z) => ({ value: z.id, label: pick(z.name) }))} onChange={setZoneId} />
        <Segmented
          label={t("filter.show")}
          value={stat}
          options={(["best", "median", "last"] as Stat[]).map((s) => ({ value: s, label: t(`stat.${s}`) }))}
          onChange={setStat}
        />
        <Segmented
          label={t("filter.role")}
          value={role}
          options={[{ value: "all" as const, label: t("filter.everyone") }, ...ROLES.map((r) => ({ value: r, label: t(`role.${r}s`) }))]}
          onChange={setRole}
        />
      </div>
      {!bosses.length ? (
        <Empty>{t("parses.noKills")}</Empty>
      ) : (
        <div className="-mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
          <table className="border-collapse text-left">
            <thead className="border-b border-rule text-[13px] leading-tight text-haze">
              <tr className="align-bottom">
                <SortHeader k="name" label={t("col.raider")} sort={sort} setSort={setSort} className="sticky left-0 z-10 min-w-[170px] bg-night" />
                <SortHeader k="avg" label={t("col.avg")} sort={sort} setSort={setSort} className="text-right" hint={t(`col.${stat}AvgHint`)} />
                {bosses.map((b) => (
                  <SortHeader
                    key={b.id}
                    k={String(b.id)}
                    label={<span className="block w-[4.25rem] text-left break-words whitespace-normal">{pick(b.name).replace(/,.*$/, "")}</span>}
                    sort={sort}
                    setSort={setSort}
                    hint={pick(b.name)}
                    compact
                  />
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.key} className="border-b border-rule/60 hover:bg-dusk/60">
                  <td className="sticky left-0 z-10 max-w-[200px] bg-night px-2 py-2"><RaiderName raider={r} /></td>
                  <td className="px-2 py-2 text-right text-[1.15rem]"><Parse value={perfAvg(r, ids, stat)} /></td>
                  {bosses.map((b) => {
                    const s = r.bosses[b.id];
                    return (
                      <td key={b.id} className="px-1.5 py-2 text-[1.05rem]">
                        {s ? (
                          <Tip
                            content={
                              <span>
                                <span className="font-medium text-moonlight">{pick(b.name)}</span>
                                <br />
                                {t("stat.best")} <Parse value={s.best} /> · {t("stat.median")} <Parse value={s.median} /> · {t("stat.last")} <Parse value={s.last} />
                                <br />
                                {t("parses.kills", { n: s.kills })} · {t(r.role === "healer" ? "parses.bestHps" : "parses.bestDps", { n: fmtNumber(s.bestAmount, lang) })}
                                <br />
                                {t("parses.lastKill", { date: fmtDate(s.lastDate, lang) })}
                              </span>
                            }
                          >
                            <Parse value={s[stat]} />
                          </Tip>
                        ) : (
                          <span className="text-haze/40">·</span>
                        )}
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <Legend />
    </>
  );
}

/** What the colours mean, as on Warcraft Logs. */
export function Legend() {
  const { t } = useI18n();
  const tiers: [number, string][] = [[0, "0–24"], [25, "25–49"], [50, "50–74"], [75, "75–94"], [95, "95–98"], [99, "99"], [100, "100"]];
  return (
    <p className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] text-haze">
      <span>{t("parses.legend")}</span>
      {tiers.map(([v, label]) => (
        <span key={label} className="inline-flex items-center gap-1.5">
          <span className="inline-block h-2.5 w-2.5 rounded-full" style={{ background: parseColor(v) }} />
          {label}
        </span>
      ))}
    </p>
  );
}

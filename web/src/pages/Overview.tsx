import { useMemo, useState } from "react";
import type { RaiderSummary, Role, Summary } from "../../../shared/types";
import { useI18n } from "../i18n";
import { href } from "../router";
import {
  Delta, Empty, Meter, PageTitle, Parse, RaiderName, Segmented, SortHeader, Sparkline, StatTile, Tip,
} from "../components";
import { bossesOf, compare, fmtDate, perfAvg, ROLES, weekDelta, zoneOf } from "../lib";

type Key = "name" | "best" | "median" | "trend" | "kills" | "ilvl" | "cons" | "nights" | "deaths";

/** Home: the last raid night in a few figures, then every raider ranked by parses. */
export function Overview({ summary }: { summary: Summary }) {
  const { t, pick, lang } = useI18n();
  const [zone, setZone] = useState<number | null>(null);
  const [role, setRole] = useState<Role | "all">("all");
  const [sort, setSort] = useState<{ key: Key; dir: 1 | -1 }>({ key: "best", dir: -1 });
  const last = summary.nights.find((n) => n.kills > 0) ?? summary.nights[0];
  const bosses = useMemo(() => bossesOf(summary.zones, zone), [summary.zones, zone]);

  const rows = useMemo(() => {
    const value = (r: RaiderSummary, k: Key): number | string | null => {
      switch (k) {
        case "name": return r.name;
        case "best": return perfAvg(r, bosses, "best");
        case "median": return perfAvg(r, bosses, "median");
        case "trend": return weekDelta(r);
        case "kills": return bosses.reduce((s, b) => s + (r.bosses[b]?.kills ?? 0), 0) || null;
        case "ilvl": return r.ilvl;
        case "cons": return r.consumables.score;
        case "nights": return r.nights;
        case "deaths": return r.deaths.onKills;
      }
    };
    return summary.raiders
      .filter((r) => role === "all" || r.role === role)
      .map((r) => ({ r, best: perfAvg(r, bosses, "best"), median: perfAvg(r, bosses, "median") }))
      .sort((a, b) => compare(a.r, b.r, (x) => value(x, sort.key), sort.key === "name" ? (sort.dir === -1 ? 1 : -1) : sort.dir));
  }, [summary.raiders, bosses, role, sort]);

  if (!summary.nights.length) return <Empty>{t("common.noLogs")}</Empty>;
  const lastZone = zoneOf(summary, last.zone);

  return (
    <>
      <PageTitle title={t("overview.title")} sub={t("overview.sub")} />

      <section aria-labelledby="last-night" className="mb-10">
        <h2 id="last-night" className="mb-3 text-[13px] font-medium tracking-wide text-haze uppercase">
          {t("overview.lastNight")} ·{" "}
          <a href={href("nights", last.code)} className="normal-case tracking-normal text-moonlight hover:underline">
            {pick(lastZone?.name)} — {fmtDate(last.start, lang)}
          </a>
        </h2>
        <div className="grid grid-cols-2 gap-x-8 gap-y-5 sm:grid-cols-4">
          <StatTile label={t("overview.kills")} sub={t("overview.pulls", { n: last.pulls })}>
            {last.kills}
            <span className="text-[1rem] text-haze"> / {lastZone?.bosses.length ?? "?"}</span>
          </StatTile>
          <StatTile label={t("overview.avgParse")} sub={t("overview.avgParseSub")}>
            <Parse value={last.avgParse} />
          </StatTile>
          <StatTile label={t("overview.consumables")} sub={t("overview.consumablesSub")}>
            {last.consumables === null ? "–" : `${last.consumables}%`}
          </StatTile>
          <StatTile label={t("overview.deaths")} sub={t("overview.raiders", { n: last.raiders })}>
            {last.deathsOnKills}
          </StatTile>
        </div>
      </section>

      <section aria-labelledby="ranking">
        <h2 id="ranking" className="sr-only">{t("overview.ranking")}</h2>
        <div className="mb-4 flex flex-wrap gap-x-8 gap-y-2">
          <Segmented
            label={t("filter.raid")}
            value={zone ?? -1}
            options={[{ value: -1, label: t("filter.allRaids") }, ...summary.zones.map((z) => ({ value: z.id, label: pick(z.name) }))]}
            onChange={(v) => setZone(v === -1 ? null : v)}
          />
          <Segmented
            label={t("filter.role")}
            value={role}
            options={[{ value: "all" as const, label: t("filter.everyone") }, ...ROLES.map((r) => ({ value: r, label: t(`role.${r}s`) }))]}
            onChange={setRole}
          />
        </div>
        <div className="-mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
          <table className="w-full min-w-[420px] border-collapse text-left sm:min-w-[720px]">
            <thead className="border-b border-rule text-[13px] text-haze">
              <tr>
                <th scope="col" className="hidden w-8 px-2 py-2 font-medium sm:table-cell">#</th>
                <SortHeader k="name" label={t("col.raider")} sort={sort} setSort={setSort} className="sticky left-0 z-10 bg-night" />
                <SortHeader k="best" label={t("col.bestAvg")} sort={sort} setSort={setSort} className="text-right" hint={t("col.bestAvgHint")} />
                <SortHeader k="median" label={t("col.medianAvg")} sort={sort} setSort={setSort} className="hidden text-right sm:table-cell" hint={t("col.medianAvgHint")} />
                <SortHeader k="trend" label={t("col.trend")} sort={sort} setSort={setSort} hint={t("trend.hint")} />
                <SortHeader k="kills" label={t("col.kills")} sort={sort} setSort={setSort} className="hidden text-right md:table-cell" />
                <SortHeader k="ilvl" label={t("col.ilvl")} sort={sort} setSort={setSort} className="hidden text-right md:table-cell" />
                <SortHeader k="cons" label={t("col.consumables")} sort={sort} setSort={setSort} hint={t("col.consumablesHint")} />
                <SortHeader k="nights" label={t("col.attendance")} sort={sort} setSort={setSort} className="hidden text-right sm:table-cell" />
                <SortHeader k="deaths" label={t("col.deaths")} sort={sort} setSort={setSort} className="hidden text-right sm:table-cell" hint={t("col.deathsHint")} />
              </tr>
            </thead>
            <tbody>
              {rows.map(({ r, best, median }, i) => (
                <tr key={r.key} className="border-b border-rule/60 hover:bg-dusk/60">
                  <td className="hidden px-2 py-2 text-[13px] text-haze tabular-nums sm:table-cell">{i + 1}</td>
                  <td className="sticky left-0 z-10 max-w-[220px] bg-night px-2 py-2"><RaiderName raider={r} /></td>
                  <td className="px-2 py-2 text-right text-[1.15rem]"><Parse value={best} /></td>
                  <td className="hidden px-2 py-2 text-right sm:table-cell"><Parse value={median} /></td>
                  <td className="px-2 py-2">
                    <span className="flex items-center gap-2">
                      <Sparkline weeks={r.weeks} />
                      <span className="text-[14px]"><Delta value={weekDelta(r)} /></span>
                    </span>
                  </td>
                  <td className="hidden px-2 py-2 text-right tabular-nums md:table-cell">{bosses.reduce((s, b) => s + (r.bosses[b]?.kills ?? 0), 0)}</td>
                  <td className="hidden px-2 py-2 text-right tabular-nums md:table-cell">{r.ilvl ? Math.round(r.ilvl) : "–"}</td>
                  <td className="px-2 py-2 text-[14px]">
                    <Tip
                      content={
                        <span>
                          {t("req.flaskOrElixir")}: {r.consumables.flaskOrElixir ?? "–"}%<br />
                          {t("req.food")}: {r.consumables.food ?? "–"}%<br />
                          {t("req.weapon")}: {r.consumables.weapon ?? "–"}%<br />
                          {t("cons.potionsPerPull")}: {r.consumables.potions}
                        </span>
                      }
                    >
                      <Meter value={r.consumables.score} />
                    </Tip>
                  </td>
                  <td className="hidden px-2 py-2 text-right tabular-nums sm:table-cell">
                    {r.nights}<span className="text-haze">/{summary.nights.length}</span>
                  </td>
                  <td className="hidden px-2 py-2 text-right tabular-nums sm:table-cell">
                    {r.deaths.onKills}
                    {r.deaths.first ? <span className="text-[13px] text-haze"> · {t("col.firstShort", { n: r.deaths.first })}</span> : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-3 text-[13px] text-haze">{t("overview.footnote")}</p>
      </section>
    </>
  );
}

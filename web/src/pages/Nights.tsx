import { useMemo, useState } from "react";
import type { NightDetail, Requirement, Summary } from "../../../shared/types";
import { useData } from "../data";
import { useI18n } from "../i18n";
import { href } from "../router";
import { Empty, ext, LoadError, Loading, Meter, PageTitle, Parse, RaiderName, SortHeader, Tip } from "../components";
import { bossName, compare, fmtDate, fmtDuration, fmtTime, mean, zoneOf } from "../lib";
import { Legend } from "./Parses";

/** Every raid night in the logs, newest first. */
export function Nights({ summary }: { summary: Summary }) {
  const { t, pick, lang } = useI18n();
  if (!summary.nights.length) return <Empty>{t("common.noLogs")}</Empty>;
  return (
    <>
      <PageTitle title={t("nights.title")} sub={t("nights.sub")} />
      <div className="-mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
        <table className="w-full min-w-[680px] border-collapse text-left">
          <thead className="border-b border-rule text-[13px] text-haze">
            <tr>
              <th scope="col" className="px-2 py-2 font-medium">{t("col.date")}</th>
              <th scope="col" className="px-2 py-2 font-medium">{t("col.raid")}</th>
              <th scope="col" className="px-2 py-2 text-right font-medium">{t("col.kills")}</th>
              <th scope="col" className="hidden px-2 py-2 text-right font-medium sm:table-cell">{t("col.duration")}</th>
              <th scope="col" className="px-2 py-2 text-right font-medium">{t("col.avgParse")}</th>
              <th scope="col" className="px-2 py-2 font-medium">{t("col.consumables")}</th>
              <th scope="col" className="hidden px-2 py-2 text-right font-medium sm:table-cell">{t("col.deaths")}</th>
              <th scope="col" className="hidden px-2 py-2 text-right font-medium md:table-cell">{t("col.raiders")}</th>
            </tr>
          </thead>
          <tbody>
            {summary.nights.map((n) => {
              const zone = zoneOf(summary, n.zone);
              return (
                <tr key={n.code} className="border-b border-rule/60 hover:bg-dusk/60">
                  <td className="px-2 py-2.5">
                    <a href={href("nights", n.code)} className="font-medium text-moonlight hover:underline">{fmtDate(n.start, lang)}</a>
                    <span className="ml-2 text-[13px] text-haze">{fmtTime(n.start, lang)}</span>
                  </td>
                  <td className="px-2 py-2.5">{pick(zone?.name) || "?"}</td>
                  <td className="px-2 py-2.5 text-right tabular-nums">
                    {n.kills}<span className="text-haze">/{zone?.bosses.length ?? "?"}</span>
                    <span className="ml-1 text-[13px] text-haze">({t("nights.pulls", { n: n.pulls })})</span>
                  </td>
                  <td className="hidden px-2 py-2.5 text-right tabular-nums text-haze sm:table-cell">{fmtDuration((n.end - n.start) / 1000)}</td>
                  <td className="px-2 py-2.5 text-right text-[1.1rem]"><Parse value={n.avgParse} /></td>
                  <td className="px-2 py-2.5 text-[14px]"><Meter value={n.consumables} /></td>
                  <td className="hidden px-2 py-2.5 text-right tabular-nums sm:table-cell">{n.deathsOnKills}</td>
                  <td className="hidden px-2 py-2.5 text-right tabular-nums text-haze md:table-cell">{n.raiders}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="mt-3 text-[13px] text-haze">{t("nights.footnote")}</p>
    </>
  );
}

type Sort = { key: string; dir: 1 | -1 };

/** One raid night: the pulls in order, then each raider's parses, and their consumables and deaths. */
export function Night({ code, summary }: { code: string; summary: Summary }) {
  const { t, pick, lang } = useI18n();
  const { data: night, error } = useData<NightDetail>(`nights/${code}.json`);
  const [sortP, setSortP] = useState<Sort>({ key: "avg", dir: -1 });
  const [sortC, setSortC] = useState<Sort>({ key: "score", dir: 1 });

  const kills = night?.pulls.filter((p) => p.kill) ?? [];
  const rows = useMemo(() => {
    if (!night) return [];
    return night.raiders.map((r) => {
      const mine = night.pulls.map((p) => ({ p, d: p.raiders[r.key] })).filter((x) => x.d);
      const counted = mine.filter((x) => x.p.counted && (Object.keys(x.d!.used).length || x.d!.missing.length));
      const parses = mine.filter((x) => x.p.kill && typeof x.d!.parse === "number").map((x) => x.d!.parse!);
      const met: Partial<Record<Requirement, number>> = {};
      for (const req of summary.required) met[req] = counted.filter((x) => !x.d!.missing.includes(req)).length;
      const scores = counted.map((x) => (100 * (summary.required.length - x.d!.missing.length)) / (summary.required.length || 1));
      const potions = counted.reduce((s, x) => s + Object.entries(x.d!.used).filter(([k]) => summary.consumables[k]?.kind === "potion").reduce((a, [, n]) => a + n, 0), 0);
      const deaths = mine.filter((x) => x.d!.death);
      return {
        r,
        byBoss: new Map(mine.filter((x) => x.p.kill).map((x) => [x.p.id, x.d!])),
        avg: parses.length ? Math.round(mean(parses)! * 10) / 10 : null,
        score: scores.length ? Math.round(mean(scores)!) : null,
        counted: counted.length,
        met,
        potions,
        deaths: deaths.length,
        firsts: deaths.filter((x) => x.d!.death!.first).length,
      };
    });
  }, [night, summary.required, summary.consumables]);
  type Row = (typeof rows)[number];
  const sorted = (s: Sort, value: (x: Row) => string | number | null) =>
    [...rows].sort((a, b) => compare(a, b, value, s.key === "name" ? (s.dir === -1 ? 1 : -1) : s.dir));

  if (error) return <LoadError />;
  if (!night) return <Loading />;
  const zone = zoneOf(summary, night.zone);
  // Pulls grouped by boss, in the order they were first pulled
  const groups: { boss: number; pulls: NightDetail["pulls"] }[] = [];
  for (const p of night.pulls) {
    const g = groups.find((x) => x.boss === p.boss);
    if (g) g.pulls.push(p);
    else groups.push({ boss: p.boss, pulls: [p] });
  }
  const parseRows = sorted(sortP, (x) => {
    if (sortP.key === "name") return x.r.name;
    if (sortP.key === "avg") return x.avg;
    return x.byBoss.get(Number(sortP.key))?.parse ?? null;
  });
  const consRows = sorted(sortC, (x) => {
    if (sortC.key === "name") return x.r.name;
    if (sortC.key === "score" || sortC.key === "potions" || sortC.key === "deaths") return x[sortC.key];
    return x.counted ? (x.met[sortC.key as Requirement] ?? 0) / x.counted : null;
  });

  return (
    <>
      <p className="mb-2 text-[14px]"><a href={href("nights")} className="text-haze hover:text-moonlight">← {t("nights.title")}</a></p>
      <PageTitle
        title={`${pick(zone?.name) || "?"} — ${fmtDate(night.start, lang)}`}
        sub={
          <>
            {fmtTime(night.start, lang)}–{fmtTime(night.end, lang)} · {fmtDuration((night.end - night.start) / 1000)} · {t("overview.raiders", { n: night.raiders.length })} ·{" "}
            <a href={night.url} {...ext} className="text-moonwell hover:underline">{t("nights.openWcl")}</a>
          </>
        }
      />

      <section aria-labelledby="pulls" className="mb-10">
        <h2 id="pulls" className="mb-3 font-display text-[1.5rem] text-moonlight">{t("nights.bossPulls")}</h2>
        <ol className="grid gap-x-8 gap-y-2 sm:grid-cols-2">
          {groups.map((g) => (
            <li key={g.boss} className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
              <span className="min-w-[10rem] font-medium">{pick(bossName(summary, g.boss))}</span>
              {g.pulls.map((p) => (
                <a
                  key={p.id}
                  href={`${night.url}#fight=${p.id}`}
                  {...ext}
                  className={`rounded-full px-2 py-0.5 text-[13px] tabular-nums ring-1 hover:bg-dusk-2 ${p.kill ? "text-moonwell ring-moonwell/40" : "text-haze ring-rule"}`}
                  title={p.kill ? t("nights.killIn", { t: fmtDuration(p.duration) }) : t("nights.wipeAt", { pct: p.bossPct ?? "?", t: fmtDuration(p.duration) })}
                >
                  {p.kill ? `✓ ${fmtDuration(p.duration)}` : `${p.bossPct ?? "?"}%`}
                </a>
              ))}
            </li>
          ))}
        </ol>
        <p className="mt-2 text-[13px] text-haze">{t("nights.pullsNote")}</p>
      </section>

      {kills.length ? (
        <section aria-labelledby="parses" className="mb-12">
          <h2 id="parses" className="mb-3 font-display text-[1.5rem] text-moonlight">{t("nights.parsesTitle")}</h2>
          <div className="-mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
            <table className="border-collapse text-left">
              <thead className="border-b border-rule text-[13px] leading-tight text-haze">
                <tr className="align-bottom">
                  <SortHeader k="name" label={t("col.raider")} sort={sortP} setSort={setSortP} className="sticky left-0 z-10 min-w-[170px] bg-night" />
                  <SortHeader k="avg" label={t("col.avg")} sort={sortP} setSort={setSortP} className="text-right" />
                  {kills.map((p) => (
                    <SortHeader
                      key={p.id}
                      k={String(p.id)}
                      label={<span className="block w-[4.25rem] text-left break-words whitespace-normal">{pick(bossName(summary, p.boss)).replace(/,.*$/, "")}</span>}
                      sort={sortP}
                      setSort={setSortP}
                      hint={pick(bossName(summary, p.boss))}
                      compact
                    />
                  ))}
                </tr>
              </thead>
              <tbody>
                {parseRows.map((x) => (
                  <tr key={x.r.key} className="border-b border-rule/60 hover:bg-dusk/60">
                    <td className="sticky left-0 z-10 max-w-[200px] bg-night px-2 py-2"><RaiderName raider={x.r} /></td>
                    <td className="px-2 py-2 text-right text-[1.1rem]"><Parse value={x.avg} /></td>
                    {kills.map((p) => {
                      const d = x.byBoss.get(p.id);
                      return (
                        <td key={p.id} className="px-1.5 py-2">
                          {d && typeof d.parse === "number" ? (
                            <Tip content={<span>{pick(bossName(summary, p.boss))}: <Parse value={d.parse} /> · {Math.round(d.amount ?? 0)} {d.metric}{d.ilvl ? ` · ilvl ${d.ilvl}` : ""}{d.death ? <><br />{t("nights.diedAt", { t: fmtDuration(d.death.t) })}{d.death.by ? ` (${d.death.by})` : ""}</> : null}</span>}>
                              <Parse value={d.parse} />
                              {d.death ? <span className="ml-0.5 text-[11px] text-[#ef9a9a]" aria-label={t("nights.died")}>†</span> : null}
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
          <Legend />
        </section>
      ) : null}

      <section aria-labelledby="cons">
        <h2 id="cons" className="mb-1 font-display text-[1.5rem] text-moonlight">{t("nights.consTitle")}</h2>
        <p className="mb-4 text-[14px] text-haze">{t("nights.consSub")}</p>
        <div className="-mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
          <table className="w-full min-w-[620px] border-collapse text-left">
            <thead className="border-b border-rule text-[13px] leading-tight text-haze">
              <tr className="align-bottom">
                <SortHeader k="name" label={t("col.raider")} sort={sortC} setSort={setSortC} className="sticky left-0 z-10 min-w-[170px] bg-night" />
                <SortHeader k="score" label={t("col.consumables")} sort={sortC} setSort={setSortC} hint={t("col.consumablesHint")} />
                {summary.required.map((req) => (
                  <SortHeader key={req} k={req} label={t(`req.${req}`)} sort={sortC} setSort={setSortC} className="text-right" hint={`${t(`req.${req}Hint`)}. ${t("nights.metHint")}`} />
                ))}
                <SortHeader k="potions" label={t("col.potions")} sort={sortC} setSort={setSortC} className="text-right" />
                <SortHeader k="deaths" label={t("col.deaths")} sort={sortC} setSort={setSortC} className="text-right" hint={t("nights.deathsHint")} />
              </tr>
            </thead>
            <tbody>
              {consRows.map((x) => (
                <tr key={x.r.key} className="border-b border-rule/60 hover:bg-dusk/60">
                  <td className="sticky left-0 z-10 max-w-[220px] bg-night px-2 py-2"><RaiderName raider={x.r} /></td>
                  <td className="px-2 py-2 text-[14px]"><Meter value={x.score} /></td>
                  {summary.required.map((req) => {
                    const n = x.met[req] ?? 0;
                    const low = x.counted > 0 && n / x.counted < 0.7;
                    return (
                      <td key={req} className={`px-2 py-2 text-right tabular-nums ${low ? "text-[#ef9a9a]" : ""}`}>
                        {x.counted ? <>{n}<span className={low ? "" : "text-haze"}>/{x.counted}</span></> : <span className="text-haze/60">–</span>}
                      </td>
                    );
                  })}
                  <td className="px-2 py-2 text-right tabular-nums">{x.potions}</td>
                  <td className="px-2 py-2 text-right tabular-nums">
                    {x.deaths}
                    {x.firsts ? <span className="text-[13px] text-haze"> · {t("col.firstShort", { n: x.firsts })}</span> : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}

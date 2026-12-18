import { useEffect, useMemo, useRef, useState } from "react";
import type { ConsumableKind, RaiderDetail, RaiderKill, Summary, WeekPoint } from "../../../shared/types";
import { raidWeek, raidWeekStart } from "../../../shared/weeks";
import { useData } from "../data";
import { useI18n } from "../i18n";
import { href } from "../router";
import { Empty, Floating, LoadError, Loading, Meter, Parse, RoleIcon, specLabel, StatTile } from "../components";
import { bossesOf, bossName, classColor, fmtDate, fmtDay, fmtNumber, fmtWeek, perfAvg, zoneOf } from "../lib";
import { Legend } from "./Parses";

const KIND_ORDER: ConsumableKind[] = ["flask", "elixir", "food", "weapon", "potion", "rune", "explosive", "buff"];

/** One raider: parses over time, per boss, per raid night, and their consumables. */
export function Raider({ id, summary }: { id: string; summary: Summary }) {
  const { t, pick, lang } = useI18n();
  const { data: detail, error } = useData<RaiderDetail>(`raiders/${id}.json`);
  const raider = summary.raiders.find((r) => r.key === id);

  const used = useMemo(() => {
    const m = new Map<ConsumableKind, Map<string, number>>();
    for (const n of detail?.nights ?? []) {
      for (const [key, count] of Object.entries(n.used)) {
        const info = summary.consumables[key];
        if (!info) continue;
        const name = info.name || t("cons.unknownWeapon");
        const kind = m.get(info.kind) ?? new Map<string, number>();
        kind.set(name, (kind.get(name) ?? 0) + count);
        m.set(info.kind, kind);
      }
    }
    return m;
  }, [detail, summary.consumables, t]);

  if (error || (!raider && detail === null && error)) return <LoadError />;
  if (!raider) return <Empty>{t("raider.unknown")}</Empty>;
  if (!detail) return <Loading />;
  const all = bossesOf(summary.zones, null);
  const firstWeek = raider.weeks[0];
  const lastWeek = raider.weeks[raider.weeks.length - 1];

  return (
    <>
      <p className="mb-2 text-[14px]"><a href={href()} className="text-haze hover:text-moonlight">← {t("nav.overview")}</a></p>
      <div className="mb-8">
        <h1 className="font-display text-[2.25rem] leading-tight" style={{ color: classColor(raider.cls) }}>{raider.name}</h1>
        <p className="mt-1 flex flex-wrap items-center gap-x-2 text-haze">
          <RoleIcon role={raider.role} />
          <span>{[specLabel(t, raider.spec), t(`class.${raider.cls}`)].filter(Boolean).join(" · ")}</span>
          {raider.ilvl ? <span>· {t("raider.ilvl", { n: Math.round(raider.ilvl) })}</span> : null}
          <span>· {t("raider.nights", { n: raider.nights, of: summary.nights.length })}</span>
        </p>
      </div>

      <div className="mb-10 grid grid-cols-2 gap-x-8 gap-y-5 sm:grid-cols-5">
        <StatTile label={t("col.bestAvg")} sub={t("raider.allRaids")}><Parse value={perfAvg(raider, all, "best")} /></StatTile>
        <StatTile label={t("col.medianAvg")} sub={t("raider.allRaids")}><Parse value={perfAvg(raider, all, "median")} /></StatTile>
        <StatTile label={t("col.kills")} sub={t("raider.bosses", { n: Object.keys(raider.bosses).length })}>{raider.kills}</StatTile>
        <StatTile label={t("col.consumables")} sub={t("raider.pulls", { n: raider.consumables.pulls })}>
          {raider.consumables.score === null ? "–" : `${raider.consumables.score}%`}
        </StatTile>
        <StatTile label={t("col.deaths")} sub={t("raider.firstDeaths", { n: raider.deaths.first })}>{raider.deaths.onKills}</StatTile>
      </div>

      <section aria-labelledby="progress" className="mb-12">
        <h2 id="progress" className="mb-1 font-display text-[1.5rem] text-moonlight">{t("raider.progress")}</h2>
        <p className="mb-4 text-[14px] text-haze">
          {t("raider.progressSub")}
          {firstWeek && lastWeek && firstWeek.ilvl && lastWeek.ilvl && Math.round(firstWeek.ilvl) !== Math.round(lastWeek.ilvl)
            ? ` ${t("raider.ilvlChange", { from: Math.round(firstWeek.ilvl), to: Math.round(lastWeek.ilvl), since: fmtWeek(firstWeek.week, lang) }).replace(/\.\.$/, ".")}`
            : ""}
        </p>
        {detail.kills.length ? <ProgressChart kills={detail.kills} weeks={raider.weeks} summary={summary} /> : <Empty>{t("raider.noKills")}</Empty>}
      </section>

      {summary.zones.map((zone) => {
        const bosses = zone.bosses.filter((b) => raider.bosses[b.id]);
        if (!bosses.length) return null;
        return (
          <section key={zone.id} className="mb-10">
            <h2 className="mb-3 font-display text-[1.5rem] text-moonlight">
              {pick(zone.name)}
              <span className="ml-3 align-middle text-[1rem]"><Parse value={perfAvg(raider, zone.bosses.map((b) => b.id), "best")} /></span>
            </h2>
            <div className="-mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
              <table className="w-full table-fixed border-collapse text-left sm:min-w-[560px]">
                <colgroup>
                  <col />
                  <col className="hidden w-[4.5rem] sm:table-column" />
                  <col className="w-[4rem] sm:w-[4.5rem]" />
                  <col className="w-[4.5rem] sm:w-[5rem]" />
                  <col className="w-[4rem] sm:w-[4.5rem]" />
                  <col className="hidden w-[7.5rem] sm:table-column" />
                  <col className="hidden w-[6.5rem] sm:table-column" />
                </colgroup>
                <thead className="border-b border-rule text-[13px] text-haze">
                  <tr>
                    <th scope="col" className="px-2 py-2 font-medium">{t("col.boss")}</th>
                    <th scope="col" className="hidden px-2 py-2 text-right font-medium sm:table-cell">{t("col.kills")}</th>
                    <th scope="col" className="px-2 py-2 text-right font-medium">{t("stat.best")}</th>
                    <th scope="col" className="px-2 py-2 text-right font-medium">{t("stat.median")}</th>
                    <th scope="col" className="px-2 py-2 text-right font-medium">{t("stat.last")}</th>
                    <th scope="col" className="hidden px-2 py-2 text-right font-medium sm:table-cell">{t(raider.role === "healer" ? "col.bestHps" : "col.bestDps")}</th>
                    <th scope="col" className="hidden px-2 py-2 text-right font-medium sm:table-cell">{t("col.lastKill")}</th>
                  </tr>
                </thead>
                <tbody>
                  {bosses.map((b) => {
                    const s = raider.bosses[b.id];
                    return (
                      <tr key={b.id} className="border-b border-rule/60">
                        <td className="truncate px-2 py-2" title={pick(b.name)}>{pick(b.name)}</td>
                        <td className="hidden px-2 py-2 text-right tabular-nums sm:table-cell">{s.kills}</td>
                        <td className="px-2 py-2 text-right"><Parse value={s.best} /></td>
                        <td className="px-2 py-2 text-right"><Parse value={s.median} /></td>
                        <td className="px-2 py-2 text-right"><Parse value={s.last} /></td>
                        <td className="hidden px-2 py-2 text-right tabular-nums sm:table-cell">{fmtNumber(s.bestAmount, lang)}</td>
                        <td className="hidden px-2 py-2 text-right text-haze sm:table-cell">{fmtDay(s.lastDate, lang)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        );
      })}

      <section aria-labelledby="nights" className="mb-12">
        <h2 id="nights" className="mb-3 font-display text-[1.5rem] text-moonlight">{t("nights.title")}</h2>
        <div className="-mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
          <table className="w-full min-w-[360px] border-collapse text-left sm:min-w-[640px]">
            <thead className="border-b border-rule text-[13px] text-haze">
              <tr>
                <th scope="col" className="px-2 py-2 font-medium">{t("col.date")}</th>
                <th scope="col" className="px-2 py-2 font-medium">{t("col.raid")}</th>
                <th scope="col" className="hidden px-2 py-2 text-right font-medium sm:table-cell">{t("col.kills")}</th>
                <th scope="col" className="px-2 py-2 text-right font-medium">{t("col.avgParse")}</th>
                <th scope="col" className="px-2 py-2 font-medium">{t("col.consumables")}</th>
                {summary.required.map((r) => (
                  <th key={r} scope="col" className="hidden px-2 py-2 text-right font-medium md:table-cell">{t(`req.${r}`)}</th>
                ))}
                <th scope="col" className="hidden px-2 py-2 text-right font-medium sm:table-cell">{t("col.potions")}</th>
                <th scope="col" className="hidden px-2 py-2 text-right font-medium sm:table-cell">{t("col.deaths")}</th>
              </tr>
            </thead>
            <tbody>
              {detail.nights.map((n) => (
                <tr key={n.code} className="border-b border-rule/60 hover:bg-dusk/60">
                  <td className="px-2 py-2"><a href={href("nights", n.code)} className="hover:underline">{fmtDate(n.date, lang)}</a></td>
                  <td className="px-2 py-2">{pick(zoneOf(summary, n.zone)?.name) || "?"}</td>
                  <td className="hidden px-2 py-2 text-right tabular-nums sm:table-cell">{n.kills}</td>
                  <td className="px-2 py-2 text-right"><Parse value={n.avgParse} /></td>
                  <td className="px-2 py-2 text-[14px]"><Meter value={n.score} /></td>
                  {summary.required.map((r) => (
                    <td key={r} className={`hidden px-2 py-2 text-right tabular-nums md:table-cell ${(n.met[r] ?? 100) < 70 ? "text-[#ef9a9a]" : ""}`}>{n.score === null ? "–" : `${n.met[r] ?? 0}%`}</td>
                  ))}
                  <td className="hidden px-2 py-2 text-right tabular-nums sm:table-cell">{n.potions}</td>
                  <td className="hidden px-2 py-2 text-right tabular-nums sm:table-cell">{n.deaths}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {used.size ? (
        <section aria-labelledby="used" className="mb-12">
          <h2 id="used" className="mb-1 font-display text-[1.5rem] text-moonlight">{t("raider.used")}</h2>
          <p className="mb-4 text-[14px] text-haze">{t("raider.usedSub")}</p>
          <div className="grid gap-x-10 gap-y-5 sm:grid-cols-2 lg:grid-cols-4">
            {KIND_ORDER.filter((k) => used.get(k)?.size).map((kind) => (
              <div key={kind}>
                <h3 className="mb-1.5 text-[13px] font-medium tracking-wide text-haze uppercase">{t(`kind.${kind}`)}</h3>
                <ul className="space-y-0.5 text-[15px]">
                  {[...used.get(kind)!.entries()].sort((a, b) => b[1] - a[1]).map(([name, n]) => (
                    <li key={name} className="flex justify-between gap-3"><span className="truncate">{name}</span><span className="text-haze tabular-nums">{n}</span></li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </section>
      ) : null}

      <details className="mb-6">
        <summary className="cursor-pointer text-[15px] text-haze hover:text-moonlight">{t("raider.allKills", { n: detail.kills.length })}</summary>
        <div className="-mx-4 mt-3 overflow-x-auto px-4 sm:mx-0 sm:px-0">
          <table className="w-full min-w-[520px] border-collapse text-left text-[15px]">
            <thead className="border-b border-rule text-[13px] text-haze">
              <tr>
                <th scope="col" className="px-2 py-1.5 font-medium">{t("col.date")}</th>
                <th scope="col" className="px-2 py-1.5 font-medium">{t("col.boss")}</th>
                <th scope="col" className="px-2 py-1.5 text-right font-medium">{t("col.parse")}</th>
                <th scope="col" className="px-2 py-1.5 text-right font-medium">{t("col.amount")}</th>
                <th scope="col" className="px-2 py-1.5 text-right font-medium">{t("col.ilvl")}</th>
              </tr>
            </thead>
            <tbody>
              {[...detail.kills].reverse().map((k) => (
                <tr key={`${k.night}-${k.pull}`} className="border-b border-rule/40">
                  <td className="px-2 py-1.5 text-haze">{fmtDate(k.date, lang)}</td>
                  <td className="px-2 py-1.5">{pick(bossName(summary, k.boss))}</td>
                  <td className="px-2 py-1.5 text-right"><Parse value={k.parse} /></td>
                  <td className="px-2 py-1.5 text-right tabular-nums">{fmtNumber(k.amount, lang)} <span className="text-[12px] text-haze">{k.metric}</span></td>
                  <td className="px-2 py-1.5 text-right tabular-nums text-haze">{k.ilvl ?? "–"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
      <Legend />
    </>
  );
}

/**
 * Parses over time on one date axis: one quiet dot per kill, the weekly average as the line (each
 * week's point sits in the middle of that week's kills). Faint lines mark where raid weeks start.
 * Hover or tap finds the nearest kill or weekly point; the "all kills" table below holds every value.
 */
function ProgressChart({ kills, weeks, summary }: { kills: RaiderKill[]; weeks: WeekPoint[]; summary: Summary }) {
  const { t, pick, lang } = useI18n();
  const svg = useRef<SVGSVGElement>(null);
  const wrap = useRef<HTMLDivElement>(null);
  const [hover, setHover] = useState<{ kill?: RaiderKill; week?: WeekPoint; x: number; y: number } | null>(null);
  // Drawn at the size it is shown, so text stays readable on a phone
  const [W, setW] = useState(720);
  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setW(Math.max(280, Math.round(e.contentRect.width))));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const H = W < 520 ? 200 : 240;
  const m = { l: 34, r: 40, t: 12, b: 28 };
  const DAY = 86400_000;
  const first = Math.min(...kills.map((k) => k.date));
  const last = Math.max(...kills.map((k) => k.date));
  const t0 = raidWeekStart(raidWeek(first)) - DAY / 2;
  const t1 = last + DAY;
  const x = (ms: number) => m.l + ((ms - t0) / (t1 - t0)) * (W - m.l - m.r);
  const y = (p: number) => m.t + (1 - p / 100) * (H - m.t - m.b);

  // Each week's point: at the average time of its kills, so the line runs through the dots.
  const when = new Map<string, number[]>();
  for (const k of kills) when.set(raidWeek(k.date), [...(when.get(raidWeek(k.date)) ?? []), k.date]);
  const points = weeks.map((w) => {
    const times = when.get(w.week);
    const ms = times?.length ? times.reduce((s, v) => s + v, 0) / times.length : raidWeekStart(w.week) + 3.5 * DAY;
    return { w, px: x(Math.min(t1, Math.max(t0, ms))), py: y(w.avg) };
  });
  const line = points.map((p, i) => `${i ? "L" : "M"}${p.px.toFixed(1)} ${p.py.toFixed(1)}`).join(" ");
  const lastP = points[points.length - 1];

  // Week starts inside the chart, labelled; thinned out when they would crowd each other.
  const starts: number[] = [];
  for (let ms = raidWeekStart(raidWeek(first)); ms <= t1; ms += 7 * DAY) starts.push(ms);
  const every = Math.max(1, Math.ceil(56 / (x(7 * DAY + t0) - x(t0))));

  const onMove = (e: React.PointerEvent) => {
    const box = svg.current?.getBoundingClientRect();
    if (!box) return;
    const px = ((e.clientX - box.left) / box.width) * W;
    const py = ((e.clientY - box.top) / box.height) * H;
    let best: { kill?: RaiderKill; week?: WeekPoint; px: number; py: number } | null = null;
    let d = Infinity;
    const near = (cx: number, cy: number) => Math.hypot(cx - px, (cy - py) * 0.6);
    for (const k of kills) {
      const dd = near(x(k.date), y(k.parse));
      if (dd < d) [best, d] = [{ kill: k, px: x(k.date), py: y(k.parse) }, dd];
    }
    for (const p of points) {
      const dd = near(p.px, p.py) - 4; // the line's points win a near tie: they are what the chart is about
      if (dd < d) [best, d] = [{ week: p.w, px: p.px, py: p.py }, dd];
    }
    if (best && d < 60) setHover({ kill: best.kill, week: best.week, x: box.left + (best.px / W) * box.width, y: box.top + (best.py / H) * box.height });
    else setHover(null);
  };

  return (
    <div ref={wrap} className="relative">
      <svg
        ref={svg}
        viewBox={`0 0 ${W} ${H}`}
        className="w-full touch-none select-none"
        role="img"
        aria-label={`${t("raider.progress")}: ${weeks.map((w) => `${fmtWeek(w.week, lang)} ${Math.round(w.avg)}`).join(", ")}`}
        onPointerMove={onMove}
        onPointerLeave={() => setHover(null)}
      >
        {[0, 25, 50, 75, 100].map((v) => (
          <g key={v}>
            <line x1={m.l} x2={W - m.r} y1={y(v)} y2={y(v)} stroke="var(--color-rule)" strokeWidth="1" />
            <text x={m.l - 8} y={y(v) + 4} textAnchor="end" className="fill-haze text-[11px] tabular-nums">{v}</text>
          </g>
        ))}
        {starts.map((ms, i) => (
          <g key={ms}>
            <line x1={x(ms)} x2={x(ms)} y1={m.t} y2={H - m.b} stroke="var(--color-rule)" strokeWidth="1" strokeDasharray="2 4" />
            {i % every === 0 ? (
              <text x={x(ms)} y={H - 8} textAnchor="middle" className="fill-haze text-[11px]">{fmtDay(ms, lang)}</text>
            ) : null}
          </g>
        ))}
        {kills.map((k) => (
          <circle
            key={`${k.night}-${k.pull}`}
            cx={x(k.date)}
            cy={y(k.parse)}
            r={hover?.kill === k ? 5.5 : 4}
            fill="var(--color-haze)"
            fillOpacity={hover?.kill === k ? 1 : 0.55}
            stroke="var(--color-night)"
            strokeWidth="2"
          />
        ))}
        {points.length > 1 ? <path d={line} fill="none" stroke="var(--color-moonwell)" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" /> : null}
        {points.map((p) => (
          <circle key={p.w.week} cx={p.px} cy={p.py} r={hover?.week === p.w ? 5.5 : p === lastP ? 4.5 : 3} fill="var(--color-moonwell)" stroke="var(--color-night)" strokeWidth="2" />
        ))}
        {lastP ? (
          <text x={lastP.px + 9} y={lastP.py + 4} stroke="var(--color-night)" strokeWidth="4" strokeLinejoin="round" paintOrder="stroke" className="fill-moonlight text-[12px] font-medium tabular-nums">
            {Math.round(lastP.w.avg)}
          </text>
        ) : null}
      </svg>
      <p className="mt-1 flex flex-wrap gap-x-5 text-[13px] text-haze">
        <span className="inline-flex items-center gap-1.5"><span className="inline-block h-2 w-2 rounded-full bg-haze/60" />{t("raider.chartKill")}</span>
        <span className="inline-flex items-center gap-1.5"><span className="inline-block h-0.5 w-4 rounded-full bg-moonwell" />{t("raider.chartWeek")}</span>
        <span className="inline-flex items-center gap-1.5"><span className="inline-block h-3 border-l border-dashed border-haze/70" />{t("raider.chartWeekStart")}</span>
      </p>
      {hover ? (
        <Floating anchor={null} at={{ x: hover.x, y: hover.y }} onClose={() => setHover(null)}>
          {hover.kill ? (
            <>
              <span className="block font-medium text-moonlight"><Parse value={hover.kill.parse} /> · {pick(bossName(summary, hover.kill.boss))}</span>
              <span className="block text-haze">{fmtDate(hover.kill.date, lang)} · {fmtNumber(hover.kill.amount, lang)} {hover.kill.metric}{hover.kill.ilvl ? ` · ilvl ${hover.kill.ilvl}` : ""}</span>
            </>
          ) : hover.week ? (
            <>
              <span className="block font-medium text-moonlight">{t("raider.weekOf", { week: fmtWeek(hover.week.week, lang) })}</span>
              <span className="block text-haze">
                {t("raider.weekTip", { n: hover.week.kills })} <Parse value={hover.week.avg} />
                {hover.week.ilvl ? ` · ilvl ${Math.round(hover.week.ilvl)}` : ""}
              </span>
            </>
          ) : null}
        </Floating>
      ) : null}
    </div>
  );
}

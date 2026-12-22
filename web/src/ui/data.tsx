/** Small pieces for numbers: panels, KPI figures, bars, trends, filters and sortable headers. */
import type { ReactNode } from "react";
import type { WeekPoint } from "../../../shared/types";
import { useI18n } from "../i18n";
import { fmtWeek } from "../lib";

/** A panel: one step lighter than the night, hairline edge. */
export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`rounded-xl border border-rule bg-panel ${className}`}>{children}</div>;
}

/** One headline number with its label above and an optional note below. */
export function Kpi({ label, value, sub }: { label: ReactNode; value: ReactNode; sub?: ReactNode }) {
  return (
    <div className="min-w-0">
      <div className="text-[13px] text-haze">{label}</div>
      <div className="mt-0.5 font-display text-[1.75rem] leading-tight font-semibold text-moonlight tabular-nums">{value}</div>
      {sub ? <div className="mt-0.5 text-[13px] text-haze">{sub}</div> : null}
    </div>
  );
}

/** A share (0-100) as a thin bar on its own track, with the figure beside it. */
export function Meter({ value, label }: { value: number | null; label?: string }) {
  if (value === null) return <span className="text-haze/70">–</span>;
  const tone = value >= 90 ? "var(--color-moonwell)" : value >= 70 ? "var(--color-warn)" : "var(--color-loss)";
  return (
    <span className="flex items-center gap-2" title={label}>
      <span className="relative h-1.5 w-16 shrink-0 overflow-hidden rounded-full bg-panel-2" aria-hidden>
        <span className="absolute inset-y-0 left-0 rounded-full" style={{ width: `${value}%`, background: tone }} />
      </span>
      <span className="tabular-nums">{value}%</span>
    </span>
  );
}

/** Signed change, e.g. +4.2, with an arrow; quiet when there is nothing to compare. */
export function Delta({ value }: { value: number | null }) {
  const { t } = useI18n();
  if (value === null) return <span className="text-haze/70">–</span>;
  const up = value > 0;
  const flat = Math.abs(value) < 1;
  return (
    <span className={`tabular-nums ${flat ? "text-haze" : up ? "text-gain" : "text-loss"}`} title={t("trend.hint")}>
      {flat ? "=" : up ? "▲" : "▼"} {flat ? "" : `${up ? "+" : ""}${value}`}
    </span>
  );
}

/** Weekly average parse as a tiny line: earlier weeks quiet, the latest week marked. */
export function Sparkline({ weeks, width = 72, height = 22 }: { weeks: WeekPoint[]; width?: number; height?: number }) {
  const { t, lang } = useI18n();
  const pts = weeks.slice(-12);
  if (!pts.length) return <span className="inline-block" style={{ width }} />;
  const pad = 4;
  const x = (i: number) => (pts.length === 1 ? width / 2 : pad + (i * (width - 2 * pad)) / (pts.length - 1));
  const y = (v: number) => height - pad - (v / 100) * (height - 2 * pad);
  const d = pts.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)} ${y(p.avg).toFixed(1)}`).join(" ");
  const last = pts[pts.length - 1];
  const label = pts.map((p) => `${fmtWeek(p.week, lang)}: ${Math.round(p.avg)}`).join(", ");
  return (
    <svg width={width} height={height} className="shrink-0 overflow-visible" role="img" aria-label={`${t("trend.weekly")}: ${label}`}>
      <title>{`${t("trend.weekly")}: ${label}`}</title>
      <line x1={0} x2={width} y1={y(50)} y2={y(50)} stroke="var(--color-rule)" strokeWidth="1" />
      {pts.length > 1 ? <path d={d} fill="none" stroke="var(--color-haze)" strokeOpacity="0.75" strokeWidth="1.5" strokeLinejoin="round" strokeLinecap="round" /> : null}
      <circle cx={x(pts.length - 1)} cy={y(last.avg)} r="3" fill="var(--color-moonwell)" stroke="var(--color-panel)" strokeWidth="1.5" />
    </svg>
  );
}

/** A row of buttons for one filter (raid, role, stat, view). Each button is 44 px tall on phones. */
export function Segmented<T extends string | number>({
  label, value, options, onChange, hideLabel = false,
}: {
  label: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
  hideLabel?: boolean;
}) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap items-center gap-1 text-[15px]">
      {hideLabel ? null : <span className="mr-1 text-[13px] text-haze">{label}</span>}
      {options.map((o) => (
        <button
          key={String(o.value)}
          onClick={() => onChange(o.value)}
          aria-pressed={o.value === value}
          className={`min-h-11 cursor-pointer rounded-full px-3.5 transition-colors duration-150 sm:min-h-8 ${
            o.value === value ? "bg-panel-2 text-moonlight ring-1 ring-moonwell/60" : "text-haze hover:bg-panel hover:text-moonlight"
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/** Column header that sorts the table. */
export function SortHeader<K extends string>({
  k, label, sort, setSort, className = "", hint, compact = false,
}: {
  k: K;
  label: ReactNode;
  sort: { key: K; dir: 1 | -1 };
  setSort: (s: { key: K; dir: 1 | -1 }) => void;
  className?: string;
  hint?: string;
  /** Narrow columns (one per boss): less padding, and no room kept for the arrow until it shows. */
  compact?: boolean;
}) {
  const active = sort.key === k;
  return (
    <th scope="col" aria-sort={active ? (sort.dir === 1 ? "ascending" : "descending") : "none"} className={`${compact ? "px-1.5" : "px-2"} py-2 font-medium ${className}`}>
      <button
        onClick={() => setSort({ key: k, dir: active ? (sort.dir === 1 ? -1 : 1) : -1 })}
        className={`inline-flex cursor-pointer items-center gap-1 rounded-sm transition-colors duration-150 hover:text-moonlight ${active ? "text-moonlight" : ""}`}
        title={hint}
      >
        {label}
        <span aria-hidden className={`text-[10px] ${active ? "" : compact ? "hidden" : "opacity-0"}`}>{sort.dir === 1 ? "▲" : "▼"}</span>
      </button>
    </th>
  );
}

export function TimeAgo({ iso }: { iso: string }) {
  const { t, lang } = useI18n();
  const ms = Date.now() - Date.parse(iso);
  const min = Math.round(ms / 60000);
  const text = min < 2 ? t("time.justNow") : min < 60 ? t("time.minutes", { n: min }) : min < 48 * 60 ? t("time.hours", { n: Math.round(min / 60) }) : t("time.days", { n: Math.round(min / 1440) });
  return <time dateTime={iso} title={new Date(iso).toLocaleString(lang === "fr" ? "fr-FR" : "en-GB")}>{text}</time>;
}

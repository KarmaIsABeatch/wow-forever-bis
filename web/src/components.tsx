import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import type { Role } from "../../shared/types";
import { useI18n } from "./i18n";
import { href } from "./router";
import { classColor, fmtWeek, parseColor } from "./lib";
import type { WeekPoint } from "../../shared/types";

/** The guild's mark: Minuit is midnight, so a moon. */
export function Moon({ value, size = 22, className = "" }: { value: number; size?: number; className?: string }) {
  const id = useId().replace(/:/g, "");
  const f = Math.max(0, Math.min(1, value / 100));
  const r = 10;
  const c = 12;
  const rx = r * Math.abs(1 - 2 * f);
  const lit = `M ${c} ${c - r} A ${r} ${r} 0 0 1 ${c} ${c + r} A ${rx} ${r} 0 0 ${f > 0.5 ? 1 : 0} ${c} ${c - r} Z`;
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} className={`shrink-0 ${className}`} aria-hidden>
      <defs>
        <radialGradient id={`moon-${id}`} cx="0.4" cy="0.38" r="0.75">
          <stop offset="0" stopColor="#fffaf0" />
          <stop offset="0.6" stopColor="var(--color-moon)" />
          <stop offset="1" stopColor="#d9c98f" />
        </radialGradient>
      </defs>
      <circle cx={c} cy={c} r={r} fill="#252c5c" stroke="rgb(243 232 194 / 0.28)" strokeWidth="0.7" />
      {f > 0 ? <path d={lit} fill={`url(#moon-${id})`} /> : null}
    </svg>
  );
}

/** A parse in Warcraft Logs' colours. */
export function Parse({ value, className = "" }: { value: number | null | undefined; className?: string }) {
  if (value === null || value === undefined) return <span className={`text-haze/60 ${className}`}>–</span>;
  return (
    <span className={`font-medium tabular-nums ${className}`} style={{ color: parseColor(value) }}>
      {Math.floor(value)}
    </span>
  );
}

export function RoleIcon({ role, className = "" }: { role: Role; className?: string }) {
  const { t } = useI18n();
  const paths: Record<Role, ReactNode> = {
    tank: <path d="M8 1.5 13.5 3.5v4.2c0 3.3-2.3 5.7-5.5 6.8C4.8 13.4 2.5 11 2.5 7.7V3.5Z" />,
    healer: <path d="M6.3 2h3.4v4.3H14v3.4H9.7V14H6.3V9.7H2V6.3h4.3Z" />,
    dps: <path d="M12.8 1.5h1.7v1.7L7.6 10.1l1.6 1.6-1.2 1.2-1.4-1.4-2.4 2.4-1.5-1.5 2.4-2.4-1.4-1.4 1.2-1.2 1.6 1.6Z" />,
  };
  return (
    <svg viewBox="0 0 16 16" width="14" height="14" className={`inline-block shrink-0 fill-haze ${className}`} role="img" aria-label={t(`role.${role}`)}>
      <title>{t(`role.${role}`)}</title>
      {paths[role]}
    </svg>
  );
}

/** A raider's name in their class colour, linked to their page, with spec and role below. */
export function RaiderName({ raider, sub = true }: { raider: { key: string; name: string; cls: string; spec: string; role: Role }; sub?: boolean }) {
  const { t } = useI18n();
  return (
    <a href={href("raider", raider.key)} className="group block min-w-0 rounded-sm">
      <span className="block truncate font-medium group-hover:underline" style={{ color: classColor(raider.cls) }}>
        {raider.name}
      </span>
      {sub ? (
        <span className="flex items-center gap-1.5 text-[13px] leading-tight text-haze">
          <RoleIcon role={raider.role} />
          <span className="truncate">{[specLabel(t, raider.spec), t(`class.${raider.cls}`)].filter(Boolean).join(" · ")}</span>
        </span>
      ) : null}
    </a>
  );
}

export function specLabel(t: (k: string) => string, spec: string) {
  if (!spec) return "";
  const key = `spec.${spec}`;
  const v = t(key);
  return v === key ? spec : v;
}

/** A share (0-100) as a thin bar on its own track, with the figure beside it. */
export function Meter({ value, label }: { value: number | null; label?: string }) {
  if (value === null) return <span className="text-haze/60">–</span>;
  const tone = value >= 90 ? "var(--color-moonwell)" : value >= 70 ? "#e8c25a" : "#ef7d7d";
  return (
    <span className="flex items-center gap-2" title={label}>
      <span className="relative h-1.5 w-16 shrink-0 overflow-hidden rounded-full bg-dusk-2" aria-hidden>
        <span className="absolute inset-y-0 left-0 rounded-full" style={{ width: `${value}%`, background: tone }} />
      </span>
      <span className="tabular-nums">{value}%</span>
    </span>
  );
}

/** Signed change, e.g. +4.2, with an arrow; quiet when there is nothing to compare. */
export function Delta({ value }: { value: number | null }) {
  const { t } = useI18n();
  if (value === null) return <span className="text-haze/60">–</span>;
  const up = value > 0;
  const flat = Math.abs(value) < 1;
  return (
    <span
      className={`tabular-nums ${flat ? "text-haze" : up ? "text-moonwell" : "text-[#ef9a9a]"}`}
      title={t("trend.hint")}
    >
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
      {pts.length > 1 ? <path d={d} fill="none" stroke="var(--color-haze)" strokeOpacity="0.7" strokeWidth="1.5" strokeLinejoin="round" strokeLinecap="round" /> : null}
      <circle cx={x(pts.length - 1)} cy={y(last.avg)} r="3" fill="var(--color-moonwell)" stroke="var(--color-night)" strokeWidth="1.5" />
    </svg>
  );
}

/** A row of buttons for one filter (raid, role, stat...). */
export function Segmented<T extends string | number>({
  label, value, options, onChange,
}: {
  label: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
}) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap items-center gap-1 text-[15px]">
      <span className="mr-1 text-[13px] text-haze">{label}</span>
      {options.map((o) => (
        <button
          key={String(o.value)}
          onClick={() => onChange(o.value)}
          aria-pressed={o.value === value}
          className={`rounded-full px-3 py-0.5 transition-colors ${
            o.value === value ? "bg-dusk-2 text-moonlight ring-1 ring-moonwell/50" : "text-haze hover:text-moonlight"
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
        className={`inline-flex items-center gap-1 rounded-sm hover:text-moonlight ${active ? "text-moonlight" : ""}`}
        title={hint}
      >
        {label}
        <span aria-hidden className={`text-[10px] ${active ? "" : compact ? "hidden" : "opacity-0"}`}>{sort.dir === 1 ? "▲" : "▼"}</span>
      </button>
    </th>
  );
}

/** Hover / focus / tap tooltip for a table cell or a chart mark. */
export function Tip({ content, children, className = "" }: { content: ReactNode; children: ReactNode; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [open, setOpen] = useState(false);
  const touch = useRef(false);
  return (
    <>
      <span
        ref={ref}
        tabIndex={0}
        className={`cursor-default rounded-sm ${className}`}
        onMouseEnter={() => !touch.current && setOpen(true)}
        onMouseLeave={() => !touch.current && setOpen(false)}
        onFocus={() => !touch.current && setOpen(true)}
        onBlur={() => setOpen(false)}
        onTouchStart={() => {
          touch.current = true;
        }}
        onClick={() => touch.current && setOpen((o) => !o)}
      >
        {children}
      </span>
      {open ? <Floating anchor={ref.current} onClose={() => setOpen(false)}>{content}</Floating> : null}
    </>
  );
}

export function Floating({ anchor, children, onClose, at }: { anchor: Element | null; children: ReactNode; onClose: () => void; at?: { x: number; y: number } }) {
  const box = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null);
  useLayoutEffect(() => {
    if (!box.current) return;
    const a = at ? { left: at.x, right: at.x, top: at.y, bottom: at.y } : anchor?.getBoundingClientRect();
    if (!a) return;
    const b = box.current.getBoundingClientRect();
    let left = a.right + 10;
    if (left + b.width > window.innerWidth - 8) left = Math.max(8, a.left - b.width - 10);
    let top = a.top - 4;
    if (top + b.height > window.innerHeight - 8) top = Math.max(8, window.innerHeight - b.height - 8);
    setPos({ left, top });
  }, [anchor, at?.x, at?.y]);
  useEffect(() => {
    const close = () => onClose();
    window.addEventListener("scroll", close, { once: true, passive: true });
    return () => window.removeEventListener("scroll", close);
  }, [onClose]);
  return createPortal(
    <div
      ref={box}
      role="tooltip"
      className="tooltip pointer-events-none fixed z-50 max-w-[300px] px-3 py-2 text-[14px] leading-snug"
      style={{ left: pos?.left ?? -9999, top: pos?.top ?? -9999 }}
    >
      {children}
    </div>,
    document.body,
  );
}

export function StatTile({ label, children, sub }: { label: string; children: ReactNode; sub?: ReactNode }) {
  return (
    <div className="min-w-0">
      <div className="text-[13px] text-haze">{label}</div>
      <div className="mt-0.5 text-[1.75rem] leading-tight font-medium text-moonlight">{children}</div>
      {sub ? <div className="mt-0.5 text-[13px] text-haze">{sub}</div> : null}
    </div>
  );
}

export function TimeAgo({ iso }: { iso: string }) {
  const { t, lang } = useI18n();
  const ms = Date.now() - Date.parse(iso);
  const min = Math.round(ms / 60000);
  const text = min < 2 ? t("time.justNow") : min < 60 ? t("time.minutes", { n: min }) : min < 48 * 60 ? t("time.hours", { n: Math.round(min / 60) }) : t("time.days", { n: Math.round(min / 1440) });
  return <time dateTime={iso} title={new Date(iso).toLocaleString(lang === "fr" ? "fr-FR" : "en-GB")}>{text}</time>;
}

export function Loading() {
  const { t } = useI18n();
  return <div className="py-20 text-haze">{t("common.loading")}</div>;
}
export function LoadError() {
  const { t } = useI18n();
  return <div className="py-20 text-red-300">{t("common.error")}</div>;
}
export function Empty({ children }: { children: ReactNode }) {
  return <p className="py-10 text-haze">{children}</p>;
}

export function PageTitle({ title, sub }: { title: string; sub?: ReactNode }) {
  return (
    <div className="mb-6">
      <h1 className="font-display text-[2rem] leading-tight text-moonlight">{title}</h1>
      {sub ? <p className="mt-1 max-w-3xl text-haze">{sub}</p> : null}
    </div>
  );
}

export const ext = { target: "_blank", rel: "noopener noreferrer" } as const;

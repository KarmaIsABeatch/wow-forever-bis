/**
 * The guild's sky: one star per raider, in their class's column. Height = average item level, size = BiS
 * pieces worn. The moon beside the title is lit to the guild's share of BiS pieces.
 * The nearest star names itself on hover or tap; the raiders page holds the same numbers as a table.
 */
import { useMemo, useState, type PointerEvent } from "react";
import { useI18n } from "../../i18n";
import { useMe } from "../../me";
import { go, href } from "../../router";
import { useSite } from "../../site";
import { BisCount, fullName, Moon, useSpecName, useTitle, useWidth } from "../../ui";
import { classColor } from "../../../../shared/colors";
import { CLASSES } from "../../../../shared/gamedata";
import { skyLayout } from "../../../../shared/sky";
import type { RosterEntry } from "../../../../shared/types";

const CLASS_IDS = Object.keys(CLASSES).map(Number);
const PIECES = 16;
/** A star without BiS is a small dot; each piece makes it grow, the first ones most. */
const radius = (r: RosterEntry, big: number) => (r.bisWorn ? big * (0.45 + 0.55 * Math.sqrt(Math.min(1, r.bisWorn / PIECES))) : big * 0.27);
/** Four points with a round waist. */
const starPath = (r: number) => {
  const k = r * 0.2;
  return `M0 ${-r}Q${k} ${-k} ${r} 0Q${k} ${k} 0 ${r}Q${-k} ${k} ${-r} 0Q${-k} ${-k} 0 ${-r}Z`;
};

export function Sky() {
  const { t, pick, num } = useI18n();
  const { roster } = useSite();
  const [me] = useMe();
  const specName = useSpecName();
  const [box, width] = useWidth<HTMLDivElement>();
  const [active, setActive] = useState<{ id: number; touch: boolean } | null>(null);
  useTitle();

  const wide = width >= 640;
  const pad = { left: wide ? 44 : 30, right: wide ? 16 : 6, top: 14, bottom: wide ? 74 : 86 };
  const height = wide ? 440 : 400;
  const plot = { w: Math.max(0, width - pad.left - pad.right), h: height - pad.top - pad.bottom };
  const big = wide ? 13 : 8;

  const known = useMemo(() => roster.filter((r) => r.ilvl !== null), [roster]);
  const levels = known.map((r) => r.ilvl!);
  const min = Math.floor(Math.min(...levels, 60)) - 1;
  const max = Math.ceil(Math.max(...levels, 60)) + 1;
  const step = max - min > 12 ? 4 : 2;
  const ticks = Array.from({ length: Math.floor((max - min) / step) + 1 }, (_, i) => Math.ceil(min / step) * step + i * step).filter((v) => v <= max);
  const yOf = (v: number) => plot.h * (1 - (v - min) / (max - min));
  const stars = useMemo(
    () => skyLayout(known.map((r) => ({ id: r.id, col: CLASS_IDS.indexOf(r.classId), value: r.ilvl!, raider: r })),
      { width: plot.w, height: plot.h, cols: CLASS_IDS.length, r: big * 0.8, min, max }),
    [known, plot.w, plot.h, big, min, max],
  );

  const worn = roster.reduce((n, r) => n + r.bisWorn, 0);
  const total = roster.reduce((n, r) => n + r.bisTotal, 0);
  const average = levels.reduce((a, b) => a + b, 0) / (levels.length || 1);

  const nearest = (e: PointerEvent<SVGSVGElement>) => {
    const b = e.currentTarget.getBoundingClientRect();
    const [x, y] = [e.clientX - b.left - pad.left, e.clientY - b.top - pad.top];
    let best: { id: number; d: number } | null = null;
    for (const s of stars) {
      const d = Math.hypot(s.x - x, s.y - y);
      if (d < 32 && (!best || d < best.d)) best = { id: s.id, d };
    }
    return best?.id ?? null;
  };
  const shown = active && stars.find((s) => s.id === active.id);

  return (
    <section className="sky relative overflow-hidden">
      <div className="page grid grid-cols-[minmax(0,1fr)_auto] gap-x-6 gap-y-3 pt-6 lg:pt-10">
        <h1 className="text-title">{t("home.title")}</h1>
        <div className="flex flex-col items-center gap-2 text-center sm:row-span-2 sm:flex-row sm:gap-4 sm:text-left">
          <Moon value={total ? (worn / total) * 100 : 0} size={wide ? 104 : 56} />
          <p className="max-w-32 text-[0.875rem] leading-snug">
            <span className="block font-display text-[1.5rem] font-semibold leading-none text-moon">{num(worn)}</span>
            <span className="text-haze">{t("sky.moon", { total: num(total) })}</span>
          </p>
        </div>
        <p className="col-span-2 max-w-xl text-haze sm:col-span-1">{t("sky.legend", { n: roster.length })}</p>
      </div>

      <div ref={box} className="page relative mt-2">
        {width ? (
          <div className="relative">
            <svg
              width={width}
              height={height}
              role="img"
              aria-label={t("sky.alt", { n: roster.length, level: num(average), worn: num(worn), total: num(total) })}
              className="block touch-pan-y"
              style={{ cursor: shown ? "pointer" : undefined }}
              onPointerMove={(e) => {
                if (e.pointerType !== "mouse") return;
                const id = nearest(e);
                setActive(id === null ? null : { id, touch: false });
              }}
              onPointerLeave={(e) => e.pointerType === "mouse" && setActive(null)}
              onClick={(e) => {
                const id = nearest(e as unknown as PointerEvent<SVGSVGElement>);
                const touch = (e.nativeEvent as globalThis.PointerEvent).pointerType !== "mouse";
                if (id === null) setActive(null);
                else if (touch) setActive({ id, touch });
                else go(href("character", id));
              }}
            >
              <defs>
                {CLASS_IDS.map((id) => (
                  <radialGradient key={id} id={`glow-${id}`}>
                    <stop offset="0" stopColor={classColor(id)} stopOpacity="0.45" />
                    <stop offset="1" stopColor={classColor(id)} stopOpacity="0" />
                  </radialGradient>
                ))}
              </defs>
              <g transform={`translate(${pad.left} ${pad.top})`}>
                {ticks.map((v) => (
                  <g key={v} transform={`translate(0 ${yOf(v)})`}>
                    <line x2={plot.w} stroke="#a3abcf" strokeOpacity="0.14" />
                    <text x={-8} dy="0.32em" textAnchor="end" className="fill-haze text-[0.8125rem]">{v}</text>
                  </g>
                ))}
                {CLASS_IDS.map((id, i) => {
                  const count = roster.filter((r) => r.classId === id).length;
                  // On a phone two neighbours' names share the width: every other one goes a line lower
                  const y = plot.h + (wide ? 38 : i % 2 ? 58 : 34);
                  return (
                    <text key={id} x={(plot.w / CLASS_IDS.length) * (i + 0.5)} y={y} textAnchor="middle" className="text-[0.8125rem] sm:text-[0.9375rem]">
                      <tspan fill={classColor(id)}>{pick(CLASSES[id].name)}</tspan>
                      {wide ? <tspan className="fill-haze" x={(plot.w / CLASS_IDS.length) * (i + 0.5)} dy="1.35em">{count}</tspan> : null}
                    </text>
                  );
                })}
                {stars.map((s) => {
                  const r = radius(s.raider, big);
                  const color = classColor(s.raider.classId);
                  const on = s.id === active?.id;
                  return (
                    <g key={s.id} transform={`translate(${s.x} ${s.y})`} opacity={active && !on ? 0.55 : 1}>
                      {s.raider.bisWorn ? (
                        <>
                          <circle r={r * 2.4} fill={`url(#glow-${s.raider.classId})`} opacity={on ? 1 : 0.7} />
                          <path d={starPath(r * 1.35)} fill={color} />
                        </>
                      ) : (
                        <circle r={r} fill={color} />
                      )}
                      {s.id === me || on ? <circle r={big + 4} fill="none" stroke={on ? "#e6eaf7" : "var(--color-moonwell)"} strokeWidth="1.5" /> : null}
                    </g>
                  );
                })}
              </g>
            </svg>
            {shown && active ? (
              <div
                className={`tooltip absolute z-10 w-60 px-4 py-3 text-[0.9375rem] leading-snug ${active.touch ? "" : "pointer-events-none"}`}
                style={{
                  left: Math.max(0, Math.min(width - 240, shown.x + pad.left + (shown.x > plot.w / 2 ? -256 : 16))),
                  top: Math.max(0, Math.min(height - 130, shown.y + pad.top - 30)),
                }}
              >
                <a href={href("character", shown.id)} className="block text-[1.0625rem] font-medium underline-offset-4 hover:underline" style={{ color: classColor(shown.raider.classId) }}>
                  {fullName(shown.raider)}
                </a>
                <p className="text-haze">{specName(shown.raider.specKey, shown.raider.classId)}</p>
                <p className="mt-1.5">{t("item.level", { n: shown.raider.ilvl! })}</p>
                <p className="mt-1"><BisCount worn={shown.raider.bisWorn} total={shown.raider.bisTotal} size={16} /></p>
                {active.touch ? <a href={href("character", shown.id)} className="button mt-3 w-full justify-center">{t("sky.open")}</a> : null}
              </div>
            ) : null}
          </div>
        ) : (
          <div style={{ height: 400 }} />
        )}
      </div>
      <Ridge />
    </section>
  );
}

/** Mount Hyjal at the foot of the sky; the class names stand on it. */
function Ridge() {
  return (
    <svg aria-hidden viewBox="0 0 1200 120" preserveAspectRatio="xMidYMax slice" className="pointer-events-none absolute inset-x-0 bottom-0 -z-10 h-[max(8.5rem,10vw)] w-full">
      <path fill="#1a2150" d="M0 62 70 48l60 14 95-40 70 34 60-18 88 30 84-52 76 44 70-16 92 28 96-54 74 40 70-12 78 26 57-22 60 14v90H0Z" />
      <path fill="#0c1024" d="M0 92 92 72l88 20 76-26 104 30 96-22 118 24 90-32 106 30 98-18 92 20 104-30 90 26 86-16 60 14v28H0Z" />
    </svg>
  );
}

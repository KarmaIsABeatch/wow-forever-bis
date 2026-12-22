/** Parses in Warcraft Logs' colours: as a number, or as a tile in grids. */
import { parseColor, tileBackground } from "../../../shared/colors";

export function Parse({ value, className = "" }: { value: number | null | undefined; className?: string }) {
  if (value === null || value === undefined) return <span className={`text-haze/70 ${className}`}>–</span>;
  return (
    <span className={`font-semibold tabular-nums ${className}`} style={{ color: parseColor(value) }}>
      {Math.floor(value)}
    </span>
  );
}

/** A parse as a tile: the tier colour faintly behind, the number in the tier colour (4.5:1 or more). */
export function ParseTile({ value, title }: { value: number | null | undefined; title?: string }) {
  const base = "inline-flex h-8 min-w-[2.5rem] items-center justify-center rounded-md px-1.5 tabular-nums";
  if (value === null || value === undefined) return <span className={`${base} text-haze/50`}>·</span>;
  return (
    <span
      data-parse={Math.floor(value)}
      title={title}
      className={`${base} font-semibold`}
      style={{ background: tileBackground(value), color: parseColor(value) }}
    >
      {Math.floor(value)}
    </span>
  );
}

/** The war banner that hangs over every page, one cloth per faction, and the two emblems. All of it is drawn here. */
import type { Faction } from "../faction";

export const GUILD = "Minuit";

/** A castle tower between two walls, on a 100 × 100 sheet. */
const TOWER = "M28 12h9v6h8.500v-6h9v6H63v-6h9v22l-6 8v54H56V80l-6-7-6 7v16H34V42l-6-8zM48 50v13h4V50zM6 96V60h7v6h6v-6h7v6h5v30zM94 96V60h-7v6h-6v-6h-7v6h-5v30z";
/** One war axe standing upright, its blade to the right. Two of them, leaning, make the emblem. */
const AXE = "M46.500 15 50 5l4 9-.6 5 10-2 11-6 10-9 6 13 2 14-3 14-7 11-9-9-10-6-10-1L54 60l.4 38-8 1L47 60V35l-11-5-4-3 15-7z";

export function Emblem({ faction, size, className = "" }: { faction: Faction; size: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" className={`shrink-0 ${className}`} aria-hidden>
      {faction === "horde" ? <Axes gap="var(--fill)" /> : <path d={TOWER} fill="currentColor" fillRule="evenodd" />}
    </svg>
  );
}

/** `gap`: the colour behind them, which keeps the upper axe apart from the lower one. */
function Axes({ gap }: { gap: string }) {
  return (
    <g fill="currentColor">
      <path d={AXE} transform="rotate(39 50 58)" />
      <path d={AXE} transform="matrix(-1 0 0 1 100 0) rotate(39 50 58)" stroke={gap} strokeWidth="5" paintOrder="stroke" />
    </g>
  );
}

export function Cloth({ faction }: { faction: Faction }) {
  return (
    <svg viewBox="0 0 176 248" className="h-full w-full" aria-hidden>
      <defs>
        {/* The folds of the cloth */}
        <linearGradient id="folds" x1="0" x2="1" y1="0" y2="0.06">
          {([[0, "#000", 0.34], [0.1, "#000", 0], [0.2, "#fff", 0.09], [0.34, "#000", 0.2], [0.44, "#fff", 0.04], [0.56, "#fff", 0.09], [0.7, "#000", 0.2], [0.82, "#fff", 0.07], [0.92, "#000", 0.04], [1, "#000", 0.36]] as const).map(([at, color, opacity]) => (
            <stop key={at} offset={at} stopColor={color} stopOpacity={opacity} />
          ))}
        </linearGradient>
        <linearGradient id="soot" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0.6" stopColor="#000" stopOpacity="0" />
          <stop offset="1" stopColor="#000" stopOpacity="0.45" />
        </linearGradient>
      </defs>
      {faction === "horde" ? <TornCloth /> : <Swallowtail />}
    </svg>
  );
}

/** Alliance: a clean swallowtail, edged with the double gold line, on a steel rod. */
function Swallowtail() {
  const cut = "M18 10H158V238L88 197 18 238Z";
  return (
    <>
      <path d={cut} fill="var(--banner)" />
      <path d="M18 10h140v17H18z" fill="#000" fillOpacity="0.22" />
      <path d={cut} fill="url(#folds)" />
      <g fill="none" stroke="var(--trim)">
        <path d="M19.500 27V235.400L88 195.300 156.500 235.400V27Z" strokeWidth="3" />
        <path d="M26 33.500V224L88 187.800 150 224V33.500Z" strokeWidth="1.200" />
      </g>
      <path d="M8 6h160v8H8z" fill="var(--metal)" />
      <path d="M8 6h160v2H8z" fill="#fff" fillOpacity="0.4" />
      <path d="M8 12h160v2H8z" fill="#000" fillOpacity="0.35" />
      <path d="m0 10 8-8.500L16 10l-8 8.500zM160 10l8-8.500 8 8.500-8 8.500z" fill="var(--trim)" />
      <g transform="translate(47 38) scale(0.82)" color="var(--trim)"><path d={TOWER} fill="currentColor" fillRule="evenodd" /></g>
      <path d="M46 132h34M96 132h34" stroke="var(--trim)" strokeWidth="1.200" />
      <path d="m88 126.500 5.500 5.500-5.500 5.500-5.500-5.500z" fill="var(--trim)" />
      <text x="88" y="168" textAnchor="middle" fill="var(--ink)" style={{ font: "33px var(--display)" }}>{GUILD}</text>
    </>
  );
}

/** Horde: a cloth that has seen battles, its hem in shreds, lashed to a rough pole. */
function TornCloth() {
  const torn = "M14 14 90 12l72 2 2 54-6 9 7 8-2 98-9 23-7-14-6 31-9-23-10 37-8-31-10 20-7-27-11 46-8-36-9 20-8-29-11 31-8-28-10 16-8-23-7 13-4-25 3-66-6-9 6-8zM128 172l8-4-3 11zM43 184l6 6-8 3z";
  return (
    <>
      <path d={torn} fill="var(--banner)" fillRule="evenodd" />
      <path d={torn} fill="url(#folds)" fillRule="evenodd" />
      <path d={torn} fill="url(#soot)" fillRule="evenodd" />
      <path d="M23 150l1-57-2-60L88 31l66 2-2 62 1 55" fill="none" stroke="var(--trim)" strokeWidth="2.200" strokeDasharray="8 6" />
      <path d="M1 8 60 5l58 3 57-3 1 11-58 3-58-3-59 3z" fill="#5f3e2b" stroke="#100907" strokeWidth="1.500" />
      <path d="M4 11 60 8l58 3 54-3" fill="none" stroke="#8a6245" strokeWidth="1.300" />
      {[28, 58, 88, 118, 147].map((x, i) => (
        <path key={x} d={`m${x - 6} ${i % 2 ? 2 : 3} 11 ${i % 2 ? 20 : 19}m1-${i % 2 ? 21 : 19}-13 ${i % 2 ? 20 : 21}`} fill="none" stroke="var(--trim)" strokeWidth="3" strokeLinecap="round" />
      ))}
      <path d="m0 4 13 1v13L0 19zM163 4l13-1v15l-13 1z" fill="#5b524b" stroke="#100907" strokeWidth="1.500" />
      <g transform="translate(38 33)" color="var(--ink)"><Axes gap="var(--banner)" /></g>
      <text x="88" y="170" textAnchor="middle" fill="var(--ink)" style={{ font: "700 43px var(--display)" }}>{GUILD}</text>
    </>
  );
}

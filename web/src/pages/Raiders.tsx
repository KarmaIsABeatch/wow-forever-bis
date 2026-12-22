/** Every raider with their item level, BiS pieces and next steps. Filters and sorting live in the address. */
import { useMemo } from "react";
import { useI18n } from "../i18n";
import { useMe } from "../me";
import { setQuery, useRoute } from "../router";
import { useSite } from "../site";
import { BisCount, Choices, Empty, ItemMini, PageTitle, RaiderLink, TimeAgo, fullName, useSpecName } from "../ui";
import { classColor } from "../../../shared/colors";
import { CLASSES } from "../../../shared/gamedata";
import { fold } from "../../../shared/search";
import type { Role, RosterEntry } from "../../../shared/types";

const ROLES = ["all", "tank", "healer", "dps"] as const;
const SORTS = {
  level: (a: RosterEntry, b: RosterEntry) => (b.ilvl ?? 0) - (a.ilvl ?? 0),
  bis: (a: RosterEntry, b: RosterEntry) => b.bisWorn / (b.bisTotal || 1) - a.bisWorn / (a.bisTotal || 1),
  name: () => 0,
};
type Sort = keyof typeof SORTS;
const COLUMNS: { sort?: Sort; key: string; className?: string }[] = [
  { sort: "name", key: "raiders.name", className: "pl-2" },
  { sort: "level", key: "raiders.level", className: "text-right" },
  { sort: "bis", key: "raiders.bis", className: "pl-12" },
  { key: "raiders.next", className: "pl-6" },
  { key: "raiders.recent", className: "pr-2 text-right" },
];

export function Raiders() {
  const { t, pick, num } = useI18n();
  const { roster } = useSite();
  const { query } = useRoute();
  const specName = useSpecName();
  const [me] = useMe();
  const role = ROLES.find((r) => r === query.get("role")) ?? "all";
  const cls = Number(query.get("class")) in CLASSES ? Number(query.get("class")) : 0;
  const sort = (query.get("sort") ?? "level") in SORTS ? ((query.get("sort") ?? "level") as Sort) : "level";
  const name = query.get("name") ?? "";

  const list = useMemo(() => {
    const words = fold(name).split(" ");
    return roster
      .filter((r) => (role === "all" || r.role === (role as Role)) && (!cls || r.classId === cls) && words.every((w) => fold(fullName(r)).includes(w)))
      .sort((a, b) => SORTS[sort](a, b) || fullName(a).localeCompare(fullName(b)));
  }, [roster, role, cls, sort, name]);

  const sortBy = (s: Sort) => setQuery({ sort: s === "level" ? null : s });
  const setRole = (r: string) => setQuery({ role: r === "all" ? null : r });
  const setClass = (c: string) => setQuery({ class: c === "0" ? null : c });
  const roles = ROLES.map((r) => ({ value: r as string, label: t(`role.${r}`) }));
  const classes = [
    { value: "0", label: t("raiders.allClasses") },
    ...Object.entries(CLASSES).filter(([id]) => roster.some((r) => r.classId === Number(id))).map(([id, c]) => ({ value: id, label: pick(c.name) })),
  ];
  return (
    <div data-page="raiders" className="page pt-6 lg:pt-10">
      <PageTitle title={t("nav.raiders")}>{t("raiders.intro")}</PageTitle>

      <div className="flex flex-wrap items-center gap-x-8 gap-y-3">
        <input
          type="search"
          aria-label={t("raiders.find")}
          placeholder={t("raiders.find")}
          className="field lg:w-64"
          value={name}
          onChange={(e) => setQuery({ name: e.target.value })}
        />
        {/* Thirteen buttons fill a phone's screen: three lists there, buttons where there is room */}
        <div className="grid w-full grid-cols-2 gap-3 sm:grid-cols-3 lg:hidden">
          <Pick label={t("raiders.role")} value={role} options={roles} onChange={setRole} />
          <Pick label={t("raiders.class")} value={String(cls)} options={classes} onChange={setClass} />
          <Pick label={t("raiders.sort")} value={sort} options={(Object.keys(SORTS) as Sort[]).map((s) => ({ value: s, label: t(`sort.${s}`) }))} onChange={(s) => sortBy(s as Sort)} />
        </div>
        <div className="hidden lg:block"><Choices label={t("raiders.role")} value={role} onChange={setRole} options={roles} /></div>
      </div>
      <div className="mt-3 hidden lg:block">
        <Choices
          label={t("raiders.class")}
          value={String(cls)}
          onChange={setClass}
          options={classes.map((c) => ({
            value: c.value,
            label: c.value === "0" ? c.label : <><span className="h-2.5 w-2.5 rounded-full ring-1 ring-night/40" style={{ background: classColor(Number(c.value)) }} />{c.label}</>,
          }))}
        />
      </div>

      <p role="status" className="mt-6 text-haze">{t("raiders.count", { n: list.length })}</p>

      {list.length ? (
        <>
          <table className="mt-2 hidden w-full lg:table">
            <thead>
              <tr className="border-b border-rule text-left text-[0.9375rem] text-haze">
                {COLUMNS.map((c) => (
                  <th key={c.key} scope="col" className={`font-normal ${c.className ?? ""}`} aria-sort={c.sort === sort ? (sort === "name" ? "ascending" : "descending") : undefined}>
                    {c.sort ? (
                      <button type="button" className={`min-h-11 underline-offset-4 hover:text-moonlight hover:underline ${c.sort === sort ? "font-medium text-moonlight" : ""}`} onClick={() => sortBy(c.sort!)}>
                        {t(c.key)}
                      </button>
                    ) : t(c.key)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="rows">
              {list.map((r) => (
                <tr key={r.id} className={r.id === me ? "bg-panel" : ""}>
                  <th scope="row" className="py-2 pl-2 text-left font-normal"><Who raider={r} spec={specName(r.specKey, r.classId)} /></th>
                  <td className="text-right text-[1.0625rem]">{r.ilvl === null ? "" : num(r.ilvl, true)}</td>
                  <td className="pl-12"><BisCount worn={r.bisWorn} total={r.bisTotal} bare /></td>
                  <td className="pl-6"><Next raider={r} /></td>
                  <td className="pr-2 text-right">{r.recent ? <span className="font-medium text-gain">{t("raiders.new", { n: r.recent })}</span> : null}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <ul className="rows mt-2 lg:hidden">
            {list.map((r) => (
              <li key={r.id} className={`-mx-2 rounded px-2 py-3 ${r.id === me ? "bg-panel" : ""}`}>
                <div className="flex items-start justify-between gap-3">
                  <Who raider={r} spec={specName(r.specKey, r.classId)} />
                  <div className="shrink-0 text-right leading-snug">
                    {r.ilvl === null ? null : <span className="block" aria-label={t("item.level", { n: r.ilvl })}>{num(r.ilvl, true)}</span>}
                    <BisCount worn={r.bisWorn} total={r.bisTotal} size={16} />
                  </div>
                </div>
                <div className="mt-2.5 flex items-center gap-3 pl-13"><Next raider={r} />{r.recent ? <span className="ml-auto text-gain">{t("raiders.new", { n: r.recent })}</span> : null}</div>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <Empty>
          <p>{t("raiders.none")}</p>
          <button type="button" className="button button-quiet mt-4" onClick={() => setQuery({ name: null, role: null, class: null })}>{t("raiders.reset")}</button>
        </Empty>
      )}
    </div>
  );
}

function Pick({ label, value, options, onChange }: { label: string; value: string; options: { value: string; label: string }[]; onChange: (v: string) => void }) {
  return (
    <label className="block min-w-0 text-[0.875rem] text-haze">
      {label}
      <select className="field mt-0.5 text-[1rem] text-moonlight" value={value} onChange={(e) => onChange(e.target.value)}>
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </label>
  );
}

function Who({ raider, spec }: { raider: RosterEntry; spec: string }) {
  const { t } = useI18n();
  return (
    <RaiderLink raider={raider} size={42}>
      {spec}
      {raider.stale ? <span className="block text-warn">{t("raiders.stale")} <TimeAgo iso={raider.updatedAt} /></span> : null}
    </RaiderLink>
  );
}

function Next({ raider }: { raider: RosterEntry }) {
  return <span className="flex gap-2">{raider.next.map((id) => <ItemMini key={id} id={id} />)}</span>;
}

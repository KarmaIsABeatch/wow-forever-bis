import { useMemo, useState } from "react";
import type { ConsumableKind, Role, Summary } from "../../../shared/types";
import { useI18n } from "../i18n";
import { Meter, PageTitle, RaiderName, Segmented, SortHeader } from "../components";
import { compare, ROLES } from "../lib";

type Key = "name" | "score" | "flaskOrElixir" | "food" | "weapon" | "potions" | "extras" | "pulls";
const KIND_ORDER: ConsumableKind[] = ["flask", "elixir", "food", "weapon", "potion", "rune", "explosive", "buff"];

/** Who has a flask or elixirs, food and a weapon oil or stone on boss pulls, and who drinks potions. */
export function Consumables({ summary }: { summary: Summary }) {
  const { t } = useI18n();
  const [role, setRole] = useState<Role | "all">("all");
  const [sort, setSort] = useState<{ key: Key; dir: 1 | -1 }>({ key: "score", dir: -1 });
  const rows = useMemo(
    () =>
      summary.raiders
        .filter((r) => (role === "all" || r.role === role) && r.consumables.pulls > 0)
        .sort((a, b) =>
          compare(a, b, (r) => (sort.key === "name" ? r.name : r.consumables[sort.key]), sort.key === "name" ? (sort.dir === -1 ? 1 : -1) : sort.dir),
        ),
    [summary.raiders, role, sort],
  );
  const req = summary.required;

  // What the guild uses, per kind, most used first
  const byKind = useMemo(() => {
    const m = new Map<ConsumableKind, { key: string; name: string; n: number }[]>();
    for (const [key, n] of Object.entries(summary.usage)) {
      const info = summary.consumables[key];
      if (!info) continue;
      m.set(info.kind, [...(m.get(info.kind) ?? []), { key, name: info.name, n }]);
    }
    // Several "Well Fed" buffs (one per food) read as one line
    for (const [kind, list] of m) {
      const merged = new Map<string, { key: string; name: string; n: number }>();
      for (const x of list) {
        const name = x.name || t("cons.unknownWeapon");
        const cur = merged.get(name);
        merged.set(name, cur ? { ...cur, n: cur.n + x.n } : { ...x, name });
      }
      m.set(kind, [...merged.values()].sort((a, b) => b.n - a.n));
    }
    return m;
  }, [summary.usage, summary.consumables, t]);

  return (
    <>
      <PageTitle title={t("cons.title")} sub={t("cons.sub")} />
      <div className="mb-4 flex flex-wrap gap-x-8 gap-y-2">
        <Segmented
          label={t("filter.role")}
          value={role}
          options={[{ value: "all" as const, label: t("filter.everyone") }, ...ROLES.map((r) => ({ value: r, label: t(`role.${r}s`) }))]}
          onChange={setRole}
        />
      </div>
      <div className="-mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
        <table className="w-full min-w-[680px] border-collapse text-left">
          <thead className="border-b border-rule text-[13px] text-haze">
            <tr>
              <SortHeader k="name" label={t("col.raider")} sort={sort} setSort={setSort} className="sticky left-0 z-10 bg-night" />
              <SortHeader k="score" label={t("col.score")} sort={sort} setSort={setSort} hint={t("col.consumablesHint")} />
              {req.map((r) => (
                <SortHeader key={r} k={r} label={t(`req.${r}`)} sort={sort} setSort={setSort} className="text-right" hint={t(`req.${r}Hint`)} />
              ))}
              <SortHeader k="potions" label={t("col.potions")} sort={sort} setSort={setSort} className="text-right" hint={t("cons.potionsHint")} />
              <SortHeader k="extras" label={t("col.extras")} sort={sort} setSort={setSort} className="hidden text-right sm:table-cell" hint={t("cons.extrasHint")} />
              <SortHeader k="pulls" label={t("col.pulls")} sort={sort} setSort={setSort} className="hidden text-right sm:table-cell" />
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.key} className="border-b border-rule/60 hover:bg-dusk/60">
                <td className="sticky left-0 z-10 max-w-[220px] bg-night px-2 py-2"><RaiderName raider={r} /></td>
                <td className="px-2 py-2"><Meter value={r.consumables.score} /></td>
                {req.map((q) => (
                  <td key={q} className={`px-2 py-2 text-right tabular-nums ${(r.consumables[q] ?? 100) < 70 ? "text-[#ef9a9a]" : ""}`}>
                    {r.consumables[q] ?? "–"}%
                  </td>
                ))}
                <td className="px-2 py-2 text-right tabular-nums">{r.consumables.potions}</td>
                <td className="hidden px-2 py-2 text-right tabular-nums sm:table-cell">{r.consumables.extras}</td>
                <td className="hidden px-2 py-2 text-right tabular-nums text-haze sm:table-cell">{r.consumables.pulls}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-3 max-w-3xl text-[13px] text-haze">{t("cons.footnote")}</p>

      <section aria-labelledby="guild-uses" className="mt-12">
        <h2 id="guild-uses" className="mb-4 font-display text-[1.5rem] text-moonlight">{t("cons.guildUses")}</h2>
        <div className="grid gap-x-10 gap-y-6 sm:grid-cols-2 lg:grid-cols-3">
          {KIND_ORDER.filter((k) => byKind.get(k)?.length).map((kind) => {
            const list = byKind.get(kind)!;
            const max = list[0].n;
            return (
              <div key={kind}>
                <h3 className="mb-2 text-[13px] font-medium tracking-wide text-haze uppercase">{t(`kind.${kind}`)}</h3>
                <ul className="space-y-1.5">
                  {list.slice(0, 6).map((x) => (
                    <li key={x.key} className="grid grid-cols-[1fr_auto] items-center gap-x-3 text-[15px]">
                      <span className="truncate">{x.name}</span>
                      <span className="text-right text-haze tabular-nums">{x.n}</span>
                      <span className="col-span-2 h-1 overflow-hidden rounded-full bg-dusk-2" aria-hidden>
                        <span className="block h-full rounded-full bg-moonwell/70" style={{ width: `${(100 * x.n) / max}%` }} />
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
        </div>
        <p className="mt-4 text-[13px] text-haze">{t("cons.usesNote")}</p>
      </section>
    </>
  );
}

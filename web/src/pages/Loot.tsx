/** Loot: every boss in raid order, with the BiS pieces it still holds for us. #/loot/<raid> keeps one raid. */
import { useMemo } from "react";
import { useI18n } from "../i18n";
import { href } from "../router";
import { useSite } from "../site";
import { Bar, ItemMini, PageTitle } from "../ui";
import { bossDemand } from "../../../shared/demand";
import type { LootBoss } from "../../../shared/types";

/** Items shown beside each boss, the most wanted ones: the column in the list is this wide. */
const SHOWN = 5;

export function Loot({ raidId }: { raidId?: string }) {
  const { t, pick } = useI18n();
  const { loot, demand } = useSite();
  const stats = useMemo(() => new Map(bossDemand(loot, demand).map((b) => [`${b.raid}/${b.boss}`, b])), [loot, demand]);
  const most = Math.max(1, ...[...stats.values()].map((b) => b.bis));
  const chosen = loot.find((r) => r.id === raidId);
  const count = (id: number) => demand[id]?.want.filter((w) => w.bis).length ?? 0;
  const wanted = (boss: LootBoss) => boss.items.map((e) => e.itemId).filter(count).sort((a, b) => count(b) - count(a)).slice(0, SHOWN);
  return (
    <div data-page="loot" className="page pt-6 lg:pt-10">
      <PageTitle title={chosen ? pick(chosen.name) : t("nav.loot")}>{t("loot.intro")}</PageTitle>
      <nav aria-label={t("loot.raid")} className="flex flex-wrap gap-1.5">
        <a className="chip" href={href("loot")} aria-current={!chosen}>{t("loot.allRaids")}</a>
        {loot.map((r) => <a key={r.id} className="chip" href={href("loot", r.id)} aria-current={r === chosen}>{pick(r.name)}</a>)}
      </nav>
      {(chosen ? [chosen] : loot).map((raid) => (
        <section key={raid.id} className="mt-10">
          {chosen ? null : <h2 className="text-heading">{pick(raid.name)}</h2>}
          <p className="text-haze">
            {t("loot.bosses", { n: raid.bosses.length })}, {t("bis.pieces", { n: raid.bosses.reduce((sum, b) => sum + stats.get(`${raid.id}/${b.id}`)!.bis, 0) })}
          </p>
          <ol className="rows mt-2">
            {raid.bosses.map((boss, i) => {
              const s = stats.get(`${raid.id}/${boss.id}`)!;
              return (
                <li key={boss.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-8 lg:grid-cols-[minmax(0,1fr)_12.25rem_9rem]">
                  <a href={href("loot", raid.id, boss.id)} className="group grid min-h-15 grid-cols-[1.5rem_minmax(0,1fr)] items-center gap-x-2 gap-y-1.5 py-2.5 lg:grid-cols-[1.5rem_14rem_minmax(0,1fr)]">
                    <span className="text-haze" aria-hidden>{i + 1}</span>
                    <span className="font-medium leading-snug underline-offset-4 group-hover:underline">{pick(boss.name)}</span>
                    <span className="col-start-2 lg:col-start-3">{s.bis ? <Bar share={s.bis / most} /> : null}</span>
                  </a>
                  <span className="hidden gap-1.5 lg:flex">{wanted(boss).map((id) => <ItemMini key={id} id={id} size={34} />)}</span>
                  <span className="text-right leading-snug">
                    {s.bis ? (
                      <>
                        <span className="font-medium text-moon">{t("bis.pieces", { n: s.bis })}</span>
                        <span className="block text-[0.875rem] text-haze">{t("loot.for", { n: s.raiders })}</span>
                      </>
                    ) : <span className="text-[0.875rem] text-haze">{t("loot.none")}</span>}
                  </span>
                </li>
              );
            })}
          </ol>
        </section>
      ))}
    </div>
  );
}

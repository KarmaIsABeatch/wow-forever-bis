/** Loot: every boss in raid order, with the BiS pieces it still holds for us. #/loot/<raid> keeps one raid. */
import { useMemo } from "react";
import { useI18n } from "../i18n";
import { href } from "../router";
import { useSite } from "../site";
import { IconChest, ItemMini, Meter, Window } from "../ui";
import { bossDemand, raidBis } from "../../../shared/demand";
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
    <Window page="loot" title={chosen ? pick(chosen.name) : t("nav.loot")} mark={<IconChest />} intro={t("loot.intro")}>
      <nav aria-label={t("loot.raid")} className="flex flex-wrap gap-1.5">
        <a className="chip" href={href("loot")} aria-current={!chosen}>{t("loot.allRaids")}</a>
        {loot.map((r) => <a key={r.id} className="chip" href={href("loot", r.id)} aria-current={r === chosen}>{pick(r.name)}</a>)}
      </nav>
      {(chosen ? [chosen] : loot).map((raid) => (
        <section key={raid.id} className="mt-10">
          {chosen ? null : <h2 className="text-heading">{pick(raid.name)}</h2>}
          <p className="text-dim">
            {t("loot.bosses", { n: raid.bosses.length })}, {t("bis.pieces", { n: raidBis(raid, demand) })}
          </p>
          <ol className="mt-3 space-y-1">
            {raid.bosses.map((boss, i) => {
              const s = stats.get(`${raid.id}/${boss.id}`)!;
              return (
                <li key={boss.id} className="grid grid-cols-[minmax(0,1fr)_7rem] items-center gap-x-4 lg:grid-cols-[minmax(0,1fr)_12.25rem_8rem] lg:gap-x-6">
                  <a href={href("loot", raid.id, boss.id)} className="group block">
                    <Meter share={s.bis / most} className="lg:min-h-11">
                      <span className="w-5 text-right" aria-hidden>{i + 1}</span>
                      <span className="font-medium underline-offset-4 group-hover:underline">{pick(boss.name)}</span>
                    </Meter>
                  </a>
                  <span className="hidden gap-1.5 lg:flex">{wanted(boss).map((id) => <ItemMini key={id} id={id} size={34} />)}</span>
                  <span className="text-right leading-snug">
                    {s.bis ? (
                      <>
                        <span className="font-medium text-gold">{t("bis.pieces", { n: s.bis })}</span>
                        <span className="block text-[0.875rem] text-dim">{t("loot.for", { n: s.raiders })}</span>
                      </>
                    ) : <span className="text-[0.875rem] text-dim">{t("loot.none")}</span>}
                  </span>
                </li>
              );
            })}
          </ol>
        </section>
      ))}
    </Window>
  );
}

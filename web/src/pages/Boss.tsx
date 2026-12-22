/** One boss: its items, the most wanted first, and who gains the most from each. */
import { useMemo } from "react";
import { useData } from "../data";
import { useI18n } from "../i18n";
import { useMe } from "../me";
import { go, href } from "../router";
import { findBoss, useSite } from "../site";
import { Avatar, Empty, fullName, IconChevron, ItemLink, Moon, PageTitle, Rich, Stale, useItemKind, useSpecName, Worth } from "../ui";
import { classColor } from "../../../shared/colors";
import { bossDemand, rankedByLevel, sortLoot } from "../../../shared/demand";
import { topShares } from "../../../shared/lists";
import type { Candidate, LootRaid, TopGearFile } from "../../../shared/types";

/** Raiders shown under each item; the item's page has them all. */
const SHOWN = 3;

export function Boss({ raidId, bossId }: { raidId: string; bossId: string }) {
  const { t, pick } = useI18n();
  const { loot, demand, items } = useSite();
  const kind = useItemKind();
  const found = findBoss(loot, raidId, bossId);
  const stats = useMemo(() => new Map(bossDemand(loot, demand).map((b) => [`${b.raid}/${b.boss}`, b])), [loot, demand]);
  if (!found) {
    return (
      <div data-page="boss" className="page pt-6 lg:pt-10">
        <PageTitle title={t("boss.unknown")} />
        <Empty><p>{t("boss.unknownWhy")}</p><a className="button mt-4" href={href("loot")}>{t("home.allBosses")}</a></Empty>
      </div>
    );
  }
  const { raid, boss } = found;
  const at = raid.bosses.indexOf(boss);
  const s = stats.get(`${raid.id}/${boss.id}`)!;
  const want = (id: number) => demand[id]?.want ?? [];
  const { wanted, unknown, nobody } = sortLoot(boss.items, demand, items);
  return (
    <div data-page="boss" className="page pt-6 lg:pt-10">
      <PageTitle title={pick(boss.name)}>
        <a className="link" href={href("loot", raid.id)}>{pick(raid.name)}</a>, {t("boss.place", { i: at + 1, n: raid.bosses.length })}.
        {s.bis ? <> <span className="font-medium text-moon">{t("bis.pieces", { n: s.bis })}</span> {t("loot.for", { n: s.raiders })}.</> : null}
      </PageTitle>
      <JumpTo raidId={raid.id} bossId={boss.id} />
      <div className="grid items-start gap-x-12 lg:grid-cols-[minmax(0,1fr)_15rem]">
        <div>
          <p className="max-w-prose text-haze"><Rich text={t("boss.how")} parts={{ moon: <Moon value={100} size={14} className="mx-0.5 inline-block align-[-0.1em]" /> }} /></p>
          <ul className="rows mt-3">
            {wanted.map((id) => (
              <li key={id} className="grid gap-x-8 gap-y-2 py-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
                <ItemLink id={id} size={48} className="self-start">
                  {items[id] ? kind(items[id]) : null}
                  {rankedByLevel(id, want(id), items) ? <span className="block">{t("worth.how")}</span> : null}
                </ItemLink>
                <Who itemId={id} want={want(id)} />
              </li>
            ))}
          </ul>
          {unknown.length ? (
            <section data-group="unknown" className="mt-8">
              <h2 className="text-sub">{t("boss.noStats")}</h2>
              <p className="max-w-prose text-haze">{t("boss.noStatsWhy")}</p>
              <Unranked ids={unknown} seen />
            </section>
          ) : null}
          {nobody.length ? (
            <section className="mt-8">
              <h2 className="text-sub">{t("boss.nobody")}</h2>
              <Unranked ids={nobody} />
            </section>
          ) : null}
        </div>
        <RaidBosses raid={raid} current={boss.id} count={(id) => stats.get(`${raid.id}/${id}`)!.bis} />
      </div>
      <Neighbours raid={raid} at={at} />
    </div>
  );
}

/** Items without a ranking. `seen`: with the specs whose top players wear them already. */
function Unranked({ ids, seen = false }: { ids: number[]; seen?: boolean }) {
  const { t, pct } = useI18n();
  const { items, bis } = useSite();
  const kind = useItemKind();
  const specName = useSpecName();
  const { data: top } = useData<TopGearFile>("top-gear.json");
  const specs = (id: number) => (seen && top ? topShares(id, top).filter((s) => s.share && bis[s.spec]).slice(0, 3) : []);
  return (
    <ul className="mt-2 grid gap-x-8 sm:grid-cols-2">
      {ids.map((id) => {
        const list = specs(id).map((s) => `${specName(s.spec, bis[s.spec].classId)} ${pct(s.share)}`).join(", ");
        return (
          <li key={id} className="py-2">
            <ItemLink id={id} size={36}>
              {items[id] ? kind(items[id]) : null}
              {list ? <span className="block">{t("boss.seenOn", { list })}</span> : null}
            </ItemLink>
          </li>
        );
      })}
    </ul>
  );
}

/** The first three, and the reader's own place further down. */
function Who({ itemId, want }: { itemId: number; want: Candidate[] }) {
  const { t, pick } = useI18n();
  const { raiders, items } = useSite();
  const [me] = useMe();
  const mine = want.findIndex((w) => w.c === me);
  const shown = want.slice(0, SHOWN).map((w, i) => ({ w, place: i + 1 }));
  if (mine >= SHOWN) shown.push({ w: want[mine], place: mine + 1 });
  const more = want.length - shown.length;
  return (
    <div>
      <ol className="space-y-0.5">
        {shown.map(({ w, place }) => {
          const r = raiders.get(w.c);
          return r ? (
            <li key={w.c} className={`-mx-2 grid grid-cols-[1.25rem_1.75rem_minmax(0,1fr)_auto_4rem] items-center gap-x-2 rounded px-2 ${w.c === me ? "bg-panel" : ""}`}>
              <span className="text-haze">{place}</span>
              <Avatar raider={r} size={26} />
              <a href={href("character", r.id)} className="flex min-h-11 flex-col justify-center font-medium leading-tight underline-offset-4 hover:underline lg:min-h-8" style={{ color: classColor(r.classId) }}>
                <span>{fullName(r)}</span>
                <Stale raider={r} className="text-[0.8125rem] font-normal" />
              </a>
              <span>{w.bis ? <><Moon value={100} size={14} /><span className="sr-only">{t("bis.short")}</span></> : null}</span>
              <span className="text-right"><Worth want={w} itemId={itemId} short /></span>
            </li>
          ) : null;
        })}
      </ol>
      {more > 0 ? (
        <a href={href("item", itemId)} className="link ml-7 inline-flex min-h-11 items-center text-[0.9375rem] text-haze lg:min-h-9" aria-label={t("boss.ranking", { item: pick(items[itemId]?.name) })}>
          {t("boss.more", { n: more })}
        </a>
      ) : null}
    </div>
  );
}

/** On phones and small screens, any boss is one tap away. */
function JumpTo({ raidId, bossId }: { raidId: string; bossId: string }) {
  const { t, pick } = useI18n();
  const { loot } = useSite();
  return (
    <select aria-label={t("boss.jump")} className="field mb-6 sm:w-80 lg:hidden" value={`${raidId}/${bossId}`} onChange={(e) => go(href("loot", ...e.target.value.split("/")))}>
      {loot.map((r) => (
        <optgroup key={r.id} label={pick(r.name)}>
          {r.bosses.map((b, i) => <option key={b.id} value={`${r.id}/${b.id}`}>{i + 1}. {pick(b.name)}</option>)}
        </optgroup>
      ))}
    </select>
  );
}

function RaidBosses({ raid, current, count }: { raid: LootRaid; current: string; count: (id: string) => number }) {
  const { t, pick } = useI18n();
  return (
    <nav aria-label={t("boss.jump")} className="sticky top-6 hidden rounded-lg bg-panel p-3 lg:block">
      <h2 className="px-2 pb-1 pt-1 text-sub">{pick(raid.name)}</h2>
      <ol>
        {raid.bosses.map((b) => (
          <li key={b.id}>
            <a
              href={href("loot", raid.id, b.id)}
              aria-current={b.id === current ? "page" : undefined}
              className="flex min-h-9 items-center justify-between gap-3 rounded px-2 text-[0.9375rem] leading-tight text-haze hover:text-moonlight aria-[current=page]:bg-panel-2 aria-[current=page]:font-medium aria-[current=page]:text-moonlight"
            >
              {pick(b.name)}
              {count(b.id) ? <span className="text-moon" aria-label={t("bis.pieces", { n: count(b.id) })}>{count(b.id)}</span> : null}
            </a>
          </li>
        ))}
      </ol>
    </nav>
  );
}

function Neighbours({ raid, at }: { raid: LootRaid; at: number }) {
  const { t, pick } = useI18n();
  const [previous, next] = [raid.bosses[at - 1], raid.bosses[at + 1]];
  return (
    <div className="mt-10 grid grid-cols-2 gap-3 lg:max-w-2xl">
      {previous ? (
        <a className="button button-quiet justify-start py-2 leading-tight" href={href("loot", raid.id, previous.id)}>
          <IconChevron className="rotate-180" /><span><span className="block text-[0.8125rem] font-normal text-haze">{t("boss.previous")}</span>{pick(previous.name)}</span>
        </a>
      ) : <span />}
      {next ? (
        <a className="button button-quiet justify-end py-2 text-right leading-tight" href={href("loot", raid.id, next.id)}>
          <span><span className="block text-[0.8125rem] font-normal text-haze">{t("boss.next")}</span>{pick(next.name)}</span><IconChevron />
        </a>
      ) : null}
    </div>
  );
}

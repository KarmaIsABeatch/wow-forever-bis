/** Home: the guild's sky, your own next steps, what the bosses hold for us, what is new. */
import { useMemo, useState, type ReactNode } from "react";
import { useData } from "../data";
import { useI18n } from "../i18n";
import { useMe } from "../me";
import { href } from "../router";
import { findBoss, useSite } from "../site";
import { Avatar, BisCount, BisMark, Bar, fullName, ItemLink, RaiderLink, Sources, useDate, useSpecName } from "../ui";
import { classColor } from "../../../shared/colors";
import { bossDemand, mostWanted, targetsFor } from "../../../shared/demand";
import { CLASSES } from "../../../shared/gamedata";
import type { CharacterData, NewsFile, NewsItem, RosterEntry } from "../../../shared/types";
import { Sky } from "./home/Sky";

export function Home() {
  return (
    <div data-page="home">
      <Sky />
      <div className="page space-y-14 pt-10">
        <Mine />
        <div className="grid gap-x-14 gap-y-14 lg:grid-cols-[7fr_6fr]">
          <Bosses />
          <Wanted />
        </div>
        <News />
      </div>
    </div>
  );
}

function Section({ title, note, more, children }: { title: string; note?: ReactNode; more?: { to: string; text: string }; children: ReactNode }) {
  return (
    <section>
      <h2 className="text-heading">{title}</h2>
      {note ? <p className="mt-1 text-haze">{note}</p> : null}
      <div className="mt-4">{children}</div>
      {more ? <a href={more.to} className="link mt-3 inline-flex min-h-11 items-center text-moonwell">{more.text}</a> : null}
    </section>
  );
}

// ---- My character ------------------------------------------------------------------

function Mine() {
  const { raiders } = useSite();
  const [me, setMe] = useMe();
  const raider = me === null ? undefined : raiders.get(me);
  return raider ? <MyNext raider={raider} onChange={() => setMe(null)} /> : <Pick gone={me !== null} onPick={setMe} />;
}

function Pick({ gone, onPick }: { gone: boolean; onPick: (id: number) => void }) {
  const { t, pick } = useI18n();
  const { roster } = useSite();
  const byClass = Object.entries(CLASSES).map(([id, c]) => ({
    name: pick(c.name), list: roster.filter((r) => r.classId === Number(id)).sort((a, b) => fullName(a).localeCompare(fullName(b))),
  }));
  return (
    <section data-me="pick" className="flex flex-col gap-4 rounded-lg bg-panel p-5 sm:flex-row sm:items-center sm:justify-between sm:gap-8 sm:px-6">
      <div className="max-w-prose">
        <h2 className="text-sub">{t("me.which")}</h2>
        <p className="mt-1 text-haze">{gone ? t("me.gone") : t("me.why")}</p>
      </div>
      <select aria-label={t("me.which")} className="field shrink-0 sm:w-72" value="" onChange={(e) => onPick(Number(e.target.value))}>
        <option value="" disabled>{t("me.choose")}</option>
        {byClass.map((c) => (
          <optgroup key={c.name} label={c.name}>
            {c.list.map((r) => <option key={r.id} value={r.id}>{fullName(r)}</option>)}
          </optgroup>
        ))}
      </select>
    </section>
  );
}

function MyNext({ raider, onChange }: { raider: RosterEntry; onChange: () => void }) {
  const { t, pick } = useI18n();
  const { items, loot } = useSite();
  const specName = useSpecName();
  const { data } = useData<CharacterData>(`characters/${raider.id}.json`);
  const targets = useMemo(() => (data ? targetsFor(data.wishlist, items).filter((x) => x.bis.length).slice(0, 3) : []), [data, items]);
  return (
    <section data-me={raider.id} className="rounded-lg bg-panel p-5 sm:p-6">
      <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
        <Avatar raider={raider} size={56} />
        <div className="mr-auto">
          <h2 className="text-heading" style={{ color: classColor(raider.classId) }}>{fullName(raider)}</h2>
          <p className="text-haze">{specName(raider.specKey, raider.classId)}{raider.ilvl ? `, ${t("me.level", { n: raider.ilvl })}` : ""}</p>
        </div>
        <BisCount worn={raider.bisWorn} total={raider.bisTotal} size={30} />
      </div>
      <div className="mt-6 grid gap-8 lg:grid-cols-2">
        <div>
          <h3 className="text-sub">{t("me.next")}</h3>
          <div className="rows mt-1">
            {raider.next.map((id) => <ItemLink key={id} id={id} className="py-2.5"><Sources item={items[id]} /></ItemLink>)}
          </div>
        </div>
        {targets.length ? (
          <div>
            <h3 className="text-sub">{t("me.bosses")}</h3>
            <div className="rows mt-1">
              {targets.map((x) => {
                const found = findBoss(loot, x.raid, x.boss);
                return found ? (
                  <a key={x.boss} href={href("loot", x.raid, x.boss)} className="group flex min-h-15 items-center justify-between gap-4 py-2.5">
                    <span>
                      <span className="block font-medium underline-offset-4 group-hover:underline">{pick(found.boss.name)}</span>
                      <span className="block text-[0.875rem] text-haze">{pick(found.raid.name)}</span>
                    </span>
                    <BisMark>{t("bis.pieces", { n: x.bis.length })}</BisMark>
                  </a>
                ) : null;
              })}
            </div>
          </div>
        ) : null}
      </div>
      <div className="mt-5 flex flex-wrap gap-3">
        <a href={href("character", raider.id)} className="button">{t("me.open")}</a>
        <button type="button" className="button button-quiet" onClick={onChange}>{t("me.change")}</button>
      </div>
    </section>
  );
}

// ---- The guild's loot -----------------------------------------------------------------

function Bosses() {
  const { t, pick } = useI18n();
  const { loot, demand } = useSite();
  const list = useMemo(() => bossDemand(loot, demand).filter((b) => b.bis).sort((a, b) => b.bis - a.bis).slice(0, 8), [loot, demand]);
  return (
    <Section title={t("home.bosses")} note={t("home.bossesNote")} more={{ to: href("loot"), text: t("home.allBosses") }}>
      <ul className="space-y-1">
        {list.map((b) => {
          const found = findBoss(loot, b.raid, b.boss)!;
          return (
            <li key={b.boss}>
              <a href={href("loot", b.raid, b.boss)} className="group flex min-h-11 flex-wrap items-center gap-x-3 gap-y-1 py-1">
                <span className="flex-1 truncate underline-offset-4 group-hover:underline sm:w-52 sm:flex-none">{pick(found.boss.name)}</span>
                <span className="order-last w-full sm:order-none sm:w-auto sm:flex-1"><Bar share={b.bis / list[0].bis} /></span>
                <span className="w-9 text-right font-medium text-moon" aria-label={t("bis.pieces", { n: b.bis })}>{b.bis}</span>
              </a>
            </li>
          );
        })}
      </ul>
    </Section>
  );
}

function Wanted() {
  const { t } = useI18n();
  const { items, loot, demand } = useSite();
  const list = useMemo(() => mostWanted(loot, demand, 8), [loot, demand]);
  return (
    <Section title={t("home.wanted")} note={t("home.wantedNote")}>
      <ul className="rows">
        {list.map((w) => (
          <li key={w.itemId} className="flex items-center justify-between gap-4 py-2">
            <ItemLink id={w.itemId}><Sources item={items[w.itemId]} short /></ItemLink>
            <span className="shrink-0 text-right">
              <span className="font-medium text-moon">{w.count}</span>
              <span className="block text-[0.875rem] leading-tight text-haze">{t("home.raiders", { n: w.count })}</span>
            </span>
          </li>
        ))}
      </ul>
    </Section>
  );
}

// ---- What is new ------------------------------------------------------------------------

const FIRST = 12;

function News() {
  const { t } = useI18n();
  const { raiders } = useSite();
  const date = useDate();
  const { data } = useData<NewsFile>("news.json");
  const [all, setAll] = useState(false);
  if (!data) return null;
  const items = data.items.filter((n) => raiders.has(n.c));
  const days = new Map<string, NewsItem[]>();
  for (const n of all ? items : items.slice(0, FIRST)) {
    const day = n.at.slice(0, 10);
    days.set(day, [...(days.get(day) ?? []), n]);
  }
  return (
    <Section title={t("news.title")} note={items.length ? t("news.note") : undefined}>
      {items.length ? null : <p className="max-w-prose text-haze">{t("news.none", { date: date(data.since) })}</p>}
      {[...days].map(([day, list]) => (
        <div key={day} className="mb-6">
          <h3 className="mb-1 text-haze">{date(list[0].at, { weekday: "long", day: "numeric", month: "long" })}</h3>
          <ul className="grid gap-x-14 lg:grid-cols-2">
            {list.map((n) => (
              <li key={`${n.c}-${n.item}`} className="flex items-center justify-between gap-3 border-t border-rule/75 py-2 max-lg:pb-0">
                <ItemLink id={n.item}><RaiderLink raider={raiders.get(n.c)!} className="max-lg:min-h-11" /></ItemLink>
                {n.bis ? <BisMark /> : null}
              </li>
            ))}
          </ul>
        </div>
      ))}
      {!all && items.length > FIRST ? <button type="button" className="button button-quiet" onClick={() => setAll(true)}>{t("list.all", { n: items.length })}</button> : null}
    </Section>
  );
}

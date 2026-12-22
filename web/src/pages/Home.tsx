/** Home: the raid at a glance, your own next steps, what the bosses hold for us, what is new. */
import { useMemo, useState, type ReactNode } from "react";
import { useData } from "../data";
import { useI18n } from "../i18n";
import { useMe } from "../me";
import { href } from "../router";
import { findBoss, useSite } from "../site";
import { BisMark, fullName, IconDamage, IconHealer, IconTank, ItemLink, Meter, Portrait, Quest, RaiderLink, Sources, Star, TitleBar, useDate, useSpecName, useTitle, XpBar } from "../ui";
import { classColor, frameColors } from "../../../shared/colors";
import { bossDemand, mostWanted, targetsFor } from "../../../shared/demand";
import { CLASSES } from "../../../shared/gamedata";
import { averageLevel, raidGroups } from "../../../shared/raid";
import type { CharacterData, NewsFile, NewsItem, RosterEntry } from "../../../shared/types";

export function Home() {
  useTitle();
  return (
    <div data-page="home" className="flex flex-col gap-4 sm:gap-11">
      <Arrival />
      <Mine />
      {/* Fifty frames fill two screens of a phone: there, the bosses come first */}
      <Raid />
      <div className="grid gap-4 sm:gap-11 xl:grid-cols-2 xl:gap-9">
        <Bosses />
        <Wanted />
      </div>
      <News />
    </div>
  );
}

function Section({ title, note, more, className = "", children }: { title: string; note?: ReactNode; more?: { to: string; text: string }; className?: string; children: ReactNode }) {
  return (
    <section className={`window ${className}`}>
      <header className="titlebar slim"><h2 className="text-heading">{title}</h2></header>
      <div className="window-body">
        {note ? <p className="mb-4 max-w-prose text-dim">{note}</p> : null}
        {children}
        {more ? <a href={more.to} className="button mt-5">{more.text}</a> : null}
      </div>
    </section>
  );
}

/** The name of the place over the world itself, and how far the guild is on its way to BiS. */
function Arrival() {
  const { t, num } = useI18n();
  const { roster } = useSite();
  const level = averageLevel(roster);
  const sum = (of: (r: RosterEntry) => number) => roster.reduce((n, r) => n + of(r), 0);
  return (
    <header className="arrival">
      <h1 className="zone">{t("home.title")}</h1>
      <p className="mt-3 text-[1.125rem]">{level === null ? t("raiders.count", { n: roster.length }) : t("home.summary", { n: roster.length, level: num(level, true) })}</p>
      <XpBar worn={sum((r) => r.bisWorn)} total={sum((r) => r.bisTotal)} className="mt-4 max-w-2xl" />
    </header>
  );
}

// ---- The raid --------------------------------------------------------------------

const ROLE_ICONS = { tank: IconTank, healer: IconHealer, dps: IconDamage };

/** Everyone, as in the game's raid frames: a bar in the class colour, fuller with better gear. */
function Raid() {
  const { t } = useI18n();
  const { roster } = useSite();
  const groups = useMemo(() => raidGroups(roster), [roster]);
  return (
    <Section title={t("raid.title")} note={t("raid.how")} className="max-lg:order-1">
      <div data-raid className="grid gap-x-8 gap-y-6 lg:grid-cols-2">
        {groups.map(({ role, raiders }) => {
          const Icon = ROLE_ICONS[role];
          return (
            <div key={role} className={role === "dps" ? "lg:col-span-2" : ""}>
              <h3 className="mb-2 flex items-center gap-2 text-sub"><Icon size={19} />{t(`role.${role}`)}<span className="text-dim">{raiders.length}</span></h3>
              <ul className="grid grid-cols-3 gap-1 sm:grid-cols-[repeat(auto-fill,minmax(7.25rem,1fr))]">
                {raiders.map((r) => <li key={r.raider.id} className="min-w-0"><Frame {...r} /></li>)}
              </ul>
            </div>
          );
        })}
      </div>
    </Section>
  );
}

function Frame({ raider: r, share }: { raider: RosterEntry; share: number }) {
  const { t, num } = useI18n();
  const [me] = useMe();
  const { full, empty } = frameColors(r.classId);
  const level = r.ilvl === null ? "" : num(r.ilvl, true);
  return (
    <a
      href={href("character", r.id)}
      aria-label={[fullName(r), level && t("me.level", { n: level }), t("bis.worn", { worn: r.bisWorn, total: r.bisTotal })].filter(Boolean).join(", ")}
      className={`bar min-h-12 hover:brightness-125 ${r.id === me ? "outline-2 outline-gold" : ""}`}
      style={{ background: empty }}
    >
      <span className="fill" style={{ width: `${share * 100}%`, background: full }} />
      <span className="text block px-2 py-1 leading-tight text-white">
        <span className="block truncate font-medium">{r.name}</span>
        <span className="flex items-center justify-between text-[0.8125rem]">{level}<span className="flex items-center gap-1"><Star size={13} className={r.bisWorn ? "" : "opacity-40 grayscale"} />{r.bisWorn}</span></span>
      </span>
    </a>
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
    <section data-me="pick" className="window parchment">
      <div className="window-body flex flex-col gap-5 py-6 sm:flex-row sm:items-center sm:gap-8">
        <div className="flex flex-1 items-center gap-4">
          <Quest size={60} />
          <div className="max-w-prose">
            <h2 className="text-heading">{t("me.which")}</h2>
            <p className="mt-1">{gone ? t("me.gone") : t("me.why")}</p>
          </div>
        </div>
        <select aria-label={t("me.which")} className="field shrink-0 sm:w-64" value="" onChange={(e) => onPick(Number(e.target.value))}>
          <option value="" disabled>{t("me.choose")}</option>
          {byClass.map((c) => (
            <optgroup key={c.name} label={c.name}>
              {c.list.map((r) => <option key={r.id} value={r.id}>{fullName(r)}</option>)}
            </optgroup>
          ))}
        </select>
      </div>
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
    <section data-me={raider.id} className="window">
      <TitleBar as="h2" title={fullName(raider)} color={classColor(raider.classId)} mark={<Portrait raider={raider} />}>
        <p>{specName(raider.specKey, raider.classId)}{raider.ilvl ? `, ${t("me.level", { n: raider.ilvl })}` : ""}</p>
      </TitleBar>
      <div className="window-body">
        <XpBar worn={raider.bisWorn} total={raider.bisTotal} marks={raider.bisTotal} />
        <div className="mt-6 grid gap-x-10 gap-y-8 lg:grid-cols-2">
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
                        <span className="block text-[0.875rem] text-dim">{pick(found.raid.name)}</span>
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
      <ol className="space-y-0.5">
        {list.map((b, i) => (
          <li key={b.boss}>
            <a href={href("loot", b.raid, b.boss)} className="group block">
              <Meter share={b.bis / list[0].bis}>
                <span className="w-4 text-right" aria-hidden>{i + 1}</span>
                <span className="flex-1 truncate font-medium underline-offset-4 group-hover:underline">{pick(findBoss(loot, b.raid, b.boss)?.boss.name)}</span>
                <Pieces n={b.bis} />
              </Meter>
            </a>
          </li>
        ))}
      </ol>
    </Section>
  );
}

/** A number of BiS pieces, in words for screen readers. */
function Pieces({ n }: { n: number }) {
  const { t } = useI18n();
  return <span className="flex items-center gap-1.5 font-medium"><Star size={16} /><span aria-hidden>{n}</span><span className="sr-only">{t("bis.pieces", { n })}</span></span>;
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
              <span className="font-medium">{w.count}</span>
              <span className="block text-[0.875rem] leading-tight text-dim">{t("home.raiders", { n: w.count })}</span>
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
    <Section title={t("news.title")} note={items.length ? t("news.note") : undefined} className="max-lg:order-1">
      {items.length ? null : <p className="max-w-prose text-dim">{t("news.none", { date: date(data.since) })}</p>}
      {[...days].map(([day, list]) => (
        <div key={day} className="mb-6">
          <h3 className="mb-1 font-sans text-[1rem] font-normal text-dim">{date(list[0].at, { weekday: "long", day: "numeric", month: "long" })}</h3>
          <ul className="grid gap-x-10 lg:grid-cols-2">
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

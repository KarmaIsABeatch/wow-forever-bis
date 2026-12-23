import { Component, useEffect, useRef, useState, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { FACTIONS, setFaction, useFaction, type Faction } from "./faction";
import { useI18n } from "./i18n";
import { useMe } from "./me";
import { Bis } from "./pages/Bis";
import { Boss } from "./pages/Boss";
import { Character } from "./pages/Character";
import { Home } from "./pages/Home";
import { ItemPage } from "./pages/Item";
import { Loot } from "./pages/Loot";
import { Raiders } from "./pages/Raiders";
import { href, useRoute } from "./router";
import { SearchDialog } from "./Search";
import { useSiteState } from "./site";
import { Avatar, Broken, calm, Cloth, Emblem, ext, fullName, GUILD, IconChest, IconHome, IconSearch, IconStar, IconUsers, LoadError, Loading, Rich, TimeAgo } from "./ui";

const MENU = [
  { key: "home", to: href(), pages: [undefined], Icon: IconHome },
  { key: "raiders", to: href("raiders"), pages: ["raiders", "character"], Icon: IconUsers },
  { key: "loot", to: href("loot"), pages: ["loot", "item"], Icon: IconChest },
  { key: "bis", to: href("bis"), pages: ["bis"], Icon: IconStar },
] as const;

/** An address nobody knows shows the home page. */
function Page({ parts }: { parts: string[] }): ReactNode {
  switch (parts[0]) {
    case "raiders": return <Raiders />;
    case "character": return <Character />;
    case "loot": return parts.length > 2 ? <Boss raidId={parts[1]} bossId={parts[2]} /> : <Loot raidId={parts[1]} />;
    case "item": return <ItemPage id={Number(parts[1])} />;
    case "bis": return <Bis spec={parts[1]} />;
    default: return <Home />;
  }
}

/** A page that breaks says so and leaves the menu working; another page starts afresh. */
class Guard extends Component<{ children: ReactNode }, { broken: boolean }> {
  state = { broken: false };
  static getDerivedStateFromError() {
    return { broken: true };
  }
  render() {
    return this.state.broken ? <Broken /> : this.props.children;
  }
}

export function App() {
  const { t } = useI18n();
  const route = useRoute();
  const { parts } = route;
  const site = useSiteState();
  const main = useRef<HTMLElement>(null);
  const [searching, setSearching] = useState(false);
  // Back, Forward or a followed link: the search made way for another page
  useEffect(() => setSearching(false), [route]);

  // A new page takes the focus, so keyboards and screen readers start at its top
  const path = parts.slice(0, 3).join("/");
  const shown = useRef(path);
  useEffect(() => {
    if (shown.current !== path) main.current?.focus({ preventScroll: true });
    shown.current = path;
  }, [path]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = (e.target as Element).closest?.("input, textarea, select, [contenteditable]");
      if ((e.key === "/" && !typing && !e.ctrlKey && !e.metaKey && !e.altKey) || (e.key.toLowerCase() === "k" && (e.ctrlKey || e.metaKey))) {
        e.preventDefault();
        setSearching(true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const current = MENU.find((m) => (m.pages as readonly (string | undefined)[]).includes(parts[0]))?.key ?? "home";
  return (
    <div className="relative">
      <button type="button" className="button absolute -top-20 left-4 z-50 focus:top-4" onClick={() => main.current?.focus()}>{t("nav.skip")}</button>
      <Header current={current} onSearch={() => setSearching(true)} />
      <div className="mx-auto max-w-[80rem] lg:px-8">
        <main ref={main} tabIndex={-1} className="min-h-[75vh]">
          {typeof site === "string" ? <div className="head"><div className="title">{site === "error" ? <LoadError /> : <Loading />}</div></div> : <Guard key={path}><Page parts={parts} /></Guard>}
        </main>
        <Footer />
      </div>
      <BottomBar current={current} />
      <SearchDialog open={searching} onClose={() => setSearching(false)} />
    </div>
  );
}

/** A beam across the page, and the guild's war banner hanging from it. A switch of side changes both. */
function Header({ current, onSearch }: { current: string; onSearch: () => void }) {
  const { t } = useI18n();
  const faction = useFaction();
  const flag = useRef<HTMLAnchorElement>(null);
  return (
    <>
      <a ref={flag} href={href()} className="flag" aria-label={t("nav.logo", { guild: GUILD })}><Cloth faction={faction} /></a>
      <header className="beam">
        <div className="beam-in">
          <nav data-nav="top" aria-label={t("nav.main")} className="hidden lg:flex">
            {MENU.map(({ key, to }) => <a key={key} href={to} aria-current={key === current ? "page" : undefined} className="beam-link">{t(`nav.${key}`)}</a>)}
          </nav>
          <div className="flex items-center gap-1 lg:gap-2">
            <MyShortcut />
            <button type="button" aria-label={t("search.open")} title={t("search.open")} className="flex h-11 w-11 items-center justify-center hover:text-trim" onClick={onSearch}>
              <IconSearch size={22} />
            </button>
            <LangSwitch />
            <div role="group" aria-label={t("faction.choose")} className="flex gap-1">
              {FACTIONS.map((side) => (
                <button key={side} type="button" data-side={side} aria-pressed={side === faction} aria-label={t(`faction.${side}`)} title={t(`faction.${side}`)} className="chip side-pick" onClick={() => void changeSide(flag.current!, side)}>
                  <Emblem faction={side} size={26} />
                </button>
              ))}
            </div>
          </div>
        </div>
      </header>
    </>
  );
}

const LETTERS: Record<Faction, string> = { alliance: "400 1em Marcellus", horde: "700 1em 'Grenze Gotisch'" };

/** The side the banner is being pulled up for. */
let toward: Faction | undefined;

/** The old banner is pulled up, the site changes sides, the new banner drops. The last choice wins. */
async function changeSide(flag: HTMLElement, side: Faction) {
  const worn = document.documentElement.dataset.faction;
  if (side === (toward ?? worn)) return;
  for (const running of flag.getAnimations()) running.cancel();
  // Another choice before the banner was down: it stays
  toward = side === worn ? undefined : side;
  if (!toward) return;
  if (!calm()) {
    // The other side writes in other letters: they arrive while the banner is out of sight
    const letters = Promise.race([document.fonts.load(LETTERS[side], GUILD), new Promise((done) => setTimeout(done, 400))]).catch(() => {});
    const up = flag.animate([{ translate: "0 0" }, { translate: "0 -110%" }], { duration: 180, easing: "cubic-bezier(0.5, 0, 0.9, 0.6)", fill: "forwards" });
    await up.finished.then(() => letters, () => {});
    if (toward !== side) return;
    up.cancel();
    flag.animate(
      [{ translate: "0 -110%", easing: "cubic-bezier(0.3, 0, 0.7, 1)" }, { translate: "0 5%", offset: 0.6, easing: "ease-in-out" }, { translate: "0 -1.5%", offset: 0.82, easing: "ease-in-out" }, { translate: "0 0" }],
      { duration: 340 },
    );
  }
  toward = undefined;
  flushSync(() => setFaction(side));
}

/** Once chosen, your own page is one click away from anywhere. On a phone the home page leads there. */
function MyShortcut() {
  const { t } = useI18n();
  const [me] = useMe();
  const site = useSiteState();
  const raider = typeof site === "string" || me === null ? undefined : site.raiders.get(me);
  if (!raider) return null;
  const name = `${t("me.short")}: ${fullName(raider)}`;
  return <a href={href("character", raider.id)} aria-label={name} title={name} className="tap hidden lg:block"><Avatar raider={raider} size={38} /></a>;
}

/** The four pages, under the thumb. */
function BottomBar({ current }: { current: string }) {
  const { t } = useI18n();
  return (
    <nav data-nav="bottom" aria-label={t("nav.main")} className="shelf fixed inset-x-0 bottom-0 z-40 grid grid-cols-4 lg:hidden">
      {MENU.map(({ key, to, Icon }) => (
        <a key={key} href={to} aria-current={key === current ? "page" : undefined}><Icon size={24} />{t(`nav.${key}`)}</a>
      ))}
    </nav>
  );
}

function LangSwitch() {
  const { lang, setLang, t } = useI18n();
  const other = lang === "fr" ? "en" : "fr";
  return (
    <button type="button" lang={other} className="inline-flex h-11 items-center px-2 hover:text-trim" onClick={() => setLang(other)}>
      {t("lang.other")}
    </button>
  );
}

function Footer() {
  const { t } = useI18n();
  const site = useSiteState();
  return (
    <footer className="mt-12 space-y-2 border-t border-rule px-3 pb-28 pt-5 text-[0.875rem] text-dim sm:mx-6 sm:px-0 lg:mx-0 lg:pb-10">
      {typeof site === "string" ? null : <p>{t("site.read")} <TimeAgo iso={site.meta.lastSuccessAt} /></p>}
      <p>
        <Rich
          text={t("footer.credits")}
          parts={{
            icy: <a className="link" href="https://www.icy-veins.com/wow-forever/" {...ext}>Icy Veins</a>,
            wcl: <a className="link" href="https://forever.warcraftlogs.com/" {...ext}>Warcraft Logs</a>,
            atlas: <a className="link" href="https://www.curseforge.com/wow/addons/atlasloot-forever-edition" {...ext}>AtlasLoot Forever Edition</a>,
          }}
        />
      </p>
      <p>{t("footer.privacy")}</p>
      <p>{t("footer.disclaimer")}</p>
    </footer>
  );
}

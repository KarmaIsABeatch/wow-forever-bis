import { Component, useEffect, useRef, useState, type ReactNode } from "react";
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
import { Avatar, Broken, ext, fullName, IconChest, IconHome, IconSearch, IconStar, IconUsers, LoadError, Loading, Rich, SITE, TimeAgo } from "./ui";
import hyjal from "./art/hyjal.webp";
import { classColor } from "../../shared/colors";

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
  const search = () => setSearching(true);
  return (
    <>
      <div className="world" data-far={parts.length > 0} aria-hidden><img src={hyjal} alt="" width={2000} height={860} /></div>
      <button type="button" className="button absolute -top-20 left-4 z-50 focus:top-4" onClick={() => main.current?.focus()}>{t("nav.skip")}</button>
      <div className="mx-auto lg:grid lg:max-w-[96rem] lg:grid-cols-[16rem_minmax(0,1fr)] lg:gap-10 lg:px-8">
        <SideMenu current={current} onSearch={search} />
        <TopBar onSearch={search} />
        <div className="min-w-0 sm:px-7 lg:px-0">
          <main ref={main} tabIndex={-1} className="min-h-[75vh] sm:pt-8 lg:pt-10">
            {typeof site === "string" ? <div className="window"><div className="window-body">{site === "error" ? <LoadError /> : <Loading />}</div></div> : <Guard key={path}><Page parts={parts} /></Guard>}
          </main>
          <Footer />
        </div>
      </div>
      <BottomBar current={current} />
      <SearchDialog open={searching} onClose={() => setSearching(false)} />
    </>
  );
}

/** As over a character's head: the name, and the guild under it. */
function Logo() {
  const { t } = useI18n();
  return (
    <a href={href()} className="tap block rounded leading-none" aria-label={t("nav.logo")}>
      <span className="block font-display text-[1.375rem] font-bold leading-tight text-gold [text-shadow:1px_1px_0_#000]">{SITE}</span>
      <span className="block text-[0.9375rem] leading-tight text-dim">&lt;Minuit&gt;</span>
    </a>
  );
}

/** The game's own menu: a framed column of red buttons. */
function SideMenu({ current, onSearch }: { current: string; onSearch: () => void }) {
  const { t } = useI18n();
  return (
    <div data-nav="side" className="sticky top-0 z-10 -mx-4 hidden h-dvh overflow-y-auto px-6 py-10 lg:block">
      <div className="window flex flex-col gap-4 px-3 pb-3 pt-4 lg:shadow-[0_6px_14px_rgb(0_0_0/0.5)]">
        <div className="text-center"><Logo /></div>
        <button type="button" className="field flex items-center gap-2.5 text-dim hover:text-ink" onClick={onSearch}>
          <IconSearch size={18} />
          <span className="flex-1 text-left">{t("search.open")}</span>
          <kbd className="rounded border border-rule px-1.5 font-sans text-[0.8125rem] leading-5">/</kbd>
        </button>
        <nav aria-label={t("nav.main")} className="flex flex-col gap-1.5">
          {MENU.map(({ key, to }) => <a key={key} href={to} aria-current={key === current ? "page" : undefined} className="button">{t(`nav.${key}`)}</a>)}
        </nav>
        <MyShortcut />
        <div className="border-t border-rule pt-2 text-center text-[0.875rem] text-dim">
          <Freshness />
          <LangSwitch />
        </div>
      </div>
    </div>
  );
}

/** Once chosen, your own page is one click away from anywhere: your portrait and your bar, as in the game's corner. */
function MyShortcut() {
  const { t } = useI18n();
  const [me] = useMe();
  const site = useSiteState();
  const raider = typeof site === "string" || me === null ? undefined : site.raiders.get(me);
  if (!raider) return null;
  return (
    <a href={href("character", raider.id)} className="group flex items-center gap-2.5 rounded px-1 py-1 hover:bg-panel-2">
      <Avatar raider={raider} size={44} />
      <span className="min-w-0 flex-1 leading-tight">
        <span className="block text-[0.8125rem] text-dim">{t("me.short")}</span>
        <span className="block truncate font-medium underline-offset-4 group-hover:underline" style={{ color: classColor(raider.classId) }}>{fullName(raider)}</span>
      </span>
    </a>
  );
}

function Freshness() {
  const { t } = useI18n();
  const site = useSiteState();
  if (typeof site === "string") return null;
  return <p>{t("site.read")} <TimeAgo iso={site.meta.lastSuccessAt} /></p>;
}

function TopBar({ onSearch }: { onSearch: () => void }) {
  const { t } = useI18n();
  return (
    <header className="stone flex items-center gap-1 border-b border-black py-1.5 pl-4 pr-2 shadow-[0_1px_0_var(--color-bronze)] sm:px-6 lg:hidden">
      <div className="mr-auto"><Logo /></div>
      <button type="button" aria-label={t("search.open")} className="flex h-11 w-11 items-center justify-center rounded text-gold" onClick={onSearch}>
        <IconSearch size={22} />
      </button>
      <LangSwitch />
    </header>
  );
}

/** Four slots of an action bar. */
function BottomBar({ current }: { current: string }) {
  const { t } = useI18n();
  return (
    <nav
      data-nav="bottom"
      aria-label={t("nav.main")}
      className="stone fixed inset-x-0 bottom-0 z-40 grid grid-cols-4 border-t border-black pb-[env(safe-area-inset-bottom)] shadow-[inset_0_1px_0_var(--color-bronze)] lg:hidden"
    >
      {MENU.map(({ key, to, Icon }) => (
        <a key={key} href={to} aria-current={key === current ? "page" : undefined} className="group flex h-16 flex-col items-center justify-center gap-1 text-[0.8125rem] leading-none text-dim aria-[current=page]:text-gold">
          <span className="flex h-8 w-8 items-center justify-center rounded border border-black bg-ground shadow-[0_0_0_1px_var(--color-rule)] group-aria-[current=page]:shadow-[0_0_0_1px_var(--color-gold),inset_0_0_10px_rgb(255_190_40/0.4)]"><Icon size={21} /></span>
          {t(`nav.${key}`)}
        </a>
      ))}
    </nav>
  );
}

function LangSwitch() {
  const { lang, setLang, t } = useI18n();
  const other = lang === "fr" ? "en" : "fr";
  return (
    <button type="button" lang={other} className="inline-flex h-11 items-center rounded px-2 text-dim hover:text-ink" onClick={() => setLang(other)}>
      {t("lang.other")}
    </button>
  );
}

function Footer() {
  const { t } = useI18n();
  return (
    <footer className="pb-24 text-[0.875rem] text-dim sm:pt-8 lg:pb-10">
      <div className="stone space-y-2 border-t border-black px-4 py-5 sm:rounded sm:border sm:px-6">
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
      </div>
    </footer>
  );
}

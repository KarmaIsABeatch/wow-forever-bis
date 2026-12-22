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
import { Avatar, Broken, ext, fullName, IconChest, IconHome, IconList, IconSearch, IconUsers, LoadError, Loading, Moon, Rich, TimeAgo } from "./ui";
import { classColor } from "../../shared/colors";

const MENU = [
  { key: "home", to: href(), pages: [undefined], Icon: IconHome },
  { key: "raiders", to: href("raiders"), pages: ["raiders", "character"], Icon: IconUsers },
  { key: "loot", to: href("loot"), pages: ["loot", "item"], Icon: IconChest },
  { key: "bis", to: href("bis"), pages: ["bis"], Icon: IconList },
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
      <button type="button" className="button absolute -top-20 left-4 z-50 focus:top-4" onClick={() => main.current?.focus()}>{t("nav.skip")}</button>
      <div className="lg:grid lg:grid-cols-[15.5rem_minmax(0,1fr)]">
        <SideMenu current={current} onSearch={search} />
        <TopBar onSearch={search} />
        <div className="min-w-0">
          <main ref={main} tabIndex={-1} className="min-h-[75vh] pb-12">
            {typeof site === "string" ? <div className="page">{site === "error" ? <LoadError /> : <Loading />}</div> : <Guard key={path}><Page parts={parts} /></Guard>}
          </main>
          <Footer />
        </div>
      </div>
      <BottomBar current={current} />
      <SearchDialog open={searching} onClose={() => setSearching(false)} />
    </>
  );
}

function Logo() {
  const { t } = useI18n();
  return (
    <a href={href()} className="tap flex items-center gap-2.5 rounded" aria-label={t("nav.logo")}>
      <Moon value={22} size={28} />
      <span className="font-name text-[1.875rem] font-medium leading-none">Minuit</span>
    </a>
  );
}

function SideMenu({ current, onSearch }: { current: string; onSearch: () => void }) {
  const { t } = useI18n();
  return (
    <div data-nav="side" className="sticky top-0 hidden h-dvh flex-col gap-6 overflow-y-auto bg-[#0a0d1d] px-4 py-7 lg:flex">
      <div className="px-2"><Logo /></div>
      <button type="button" className="flex h-11 items-center gap-2.5 rounded-lg border border-[#4b568c] px-3 text-haze hover:text-moonlight" onClick={onSearch}>
        <IconSearch size={18} />
        <span className="flex-1 text-left">{t("search.open")}</span>
        <kbd className="rounded border border-rule px-1.5 font-sans text-[0.8125rem] leading-5">/</kbd>
      </button>
      <nav aria-label={t("nav.main")} className="flex flex-col gap-1">
        {MENU.map(({ key, to, Icon }) => (
          <a
            key={key}
            href={to}
            aria-current={key === current ? "page" : undefined}
            className="flex h-11 items-center gap-3 rounded-lg px-3 text-haze hover:text-moonlight aria-[current=page]:bg-panel-2 aria-[current=page]:font-medium aria-[current=page]:text-moonlight"
          >
            <Icon />
            {t(`nav.${key}`)}
          </a>
        ))}
      </nav>
      <MyShortcut />
      <div className="mt-auto space-y-4 px-2 text-[0.875rem] text-haze">
        <Freshness />
        <LangSwitch />
      </div>
    </div>
  );
}

/** Once chosen, your own page is one click away from anywhere. */
function MyShortcut() {
  const { t } = useI18n();
  const [me] = useMe();
  const site = useSiteState();
  const raider = typeof site === "string" || me === null ? undefined : site.raiders.get(me);
  if (!raider) return null;
  return (
    <a href={href("character", raider.id)} className="flex items-center gap-3 rounded-lg px-2 py-1.5 hover:bg-panel">
      <Avatar raider={raider} size={36} />
      <span className="min-w-0 leading-tight">
        <span className="block text-[0.875rem] text-haze">{t("me.short")}</span>
        <span className="block truncate font-medium" style={{ color: classColor(raider.classId) }}>{fullName(raider)}</span>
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
    <header className="flex items-center gap-1 px-4 pt-3 sm:px-6 lg:hidden">
      <div className="mr-auto"><Logo /></div>
      <button type="button" aria-label={t("search.open")} className="flex h-11 w-11 items-center justify-center rounded-lg text-moonlight" onClick={onSearch}>
        <IconSearch size={22} />
      </button>
      <LangSwitch />
    </header>
  );
}

function BottomBar({ current }: { current: string }) {
  const { t } = useI18n();
  return (
    <nav
      data-nav="bottom"
      aria-label={t("nav.main")}
      className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-4 border-t border-rule bg-[#0a0d1d] pb-[env(safe-area-inset-bottom)] lg:hidden"
    >
      {MENU.map(({ key, to, Icon }) => (
        <a
          key={key}
          href={to}
          aria-current={key === current ? "page" : undefined}
          className="flex h-15 flex-col items-center justify-center gap-0.5 text-[0.8125rem] text-haze aria-[current=page]:text-moonlight"
        >
          <span className="flex h-7 w-14 items-center justify-center rounded-full in-aria-[current=page]:bg-panel-2"><Icon size={21} /></span>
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
    <button type="button" lang={other} className="flex h-11 items-center rounded-lg px-2 text-haze hover:text-moonlight lg:-ml-2" onClick={() => setLang(other)}>
      {t("lang.other")}
    </button>
  );
}

function Footer() {
  const { t } = useI18n();
  return (
    <footer className="page pb-28 pt-6 text-[0.875rem] text-haze lg:pb-12">
      <div className="max-w-prose space-y-2 border-t border-rule pt-6">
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

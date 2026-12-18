import { useEffect } from "react";
import { useI18n } from "./i18n";
import { href, useRoute } from "./router";
import { useData } from "./data";
import type { Meta } from "../../shared/types";
import { TimeAgo } from "./components";
import { Roster } from "./pages/Roster";
import { Character } from "./pages/Character";
import { Loot } from "./pages/Loot";

const REPO = "https://github.com/KarmaIsABeatch/wow-forever-bis";

export function App() {
  const { t, lang, setLang } = useI18n();
  const route = useRoute();
  const { data: meta } = useData<Meta>("meta.json");
  const page = route[0] ?? "";
  useEffect(() => {
    document.title = t("site.title");
  }, [t, lang]);

  const nav = [
    { key: "", label: t("nav.roster") },
    { key: "loot", label: t("nav.loot") },
  ];
  const active = page === "loot" ? "loot" : "";

  return (
    <div className="mx-auto flex min-h-screen max-w-6xl flex-col px-3 sm:px-6">
      <header className="flex flex-wrap items-center gap-x-6 gap-y-3 border-b border-line py-4">
        <a href={href()} className="flex items-center gap-3">
          <span className="text-3xl">🌙</span>
          <span>
            <span className="block font-display text-xl font-bold tracking-wide text-gold">{meta?.guild.name ?? "Minuit"}</span>
            <span className="block text-xs text-muted">{t("site.subtitle")}</span>
          </span>
        </a>
        <nav className="order-3 flex w-full gap-1 sm:order-none sm:w-auto">
          {nav.map((n) => (
            <a
              key={n.key}
              href={href(n.key)}
              className={`rounded px-3 py-1.5 text-sm font-semibold transition ${
                active === n.key ? "bg-gold/15 text-gold" : "text-muted hover:text-white"
              }`}
            >
              {n.label}
            </a>
          ))}
        </nav>
        <button
          onClick={() => setLang(lang === "fr" ? "en" : "fr")}
          className="ml-auto rounded border border-line px-2.5 py-1 text-xs font-semibold text-muted hover:border-gold-dim hover:text-gold"
          aria-label={t("lang.switch")}
        >
          {lang === "fr" ? "EN" : "FR"}
        </button>
      </header>

      <main className="flex-1 py-6">
        {(page === "" || !["character", "loot"].includes(page)) && <Roster />}
        {page === "character" && route[1] && <Character id={route[1]} />}
        {page === "loot" && <Loot raidId={route[1]} />}
      </main>

      <footer className="border-t border-line py-4 text-xs text-muted">
        {meta ? (
          <p className="mb-1">
            {t("common.updated")} <TimeAgo iso={meta.generatedAt} />
          </p>
        ) : null}
        <p className="mb-1">
          {t("footer.bisLists")}: <a className="hover:text-gold" href="https://www.icy-veins.com/wow-forever/" target="_blank" rel="noopener noreferrer">Icy Veins</a>
          {" · "}{t("footer.lootTables")}: <a className="hover:text-gold" href="https://www.curseforge.com/wow/addons/atlasloot-forever-edition" target="_blank" rel="noopener noreferrer">AtlasLoot Forever Edition</a> (GPLv2)
          {" · "}{t("footer.itemData")}: Blizzard API
          {" · "}<a className="hover:text-gold" href={REPO} target="_blank" rel="noopener noreferrer">{t("footer.source")}</a>
        </p>
        <p>{t("footer.disclaimer")}</p>
      </footer>
    </div>
  );
}

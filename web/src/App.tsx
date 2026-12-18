import { useEffect } from "react";
import { useI18n, type Lang } from "./i18n";
import { href, useRoute } from "./router";
import { useData } from "./data";
import type { Meta } from "../../shared/types";
import { Moon } from "./components";
import { Roster } from "./pages/Roster";
import { Character } from "./pages/Character";
import { Loot } from "./pages/Loot";

const REPO = "https://github.com/KarmaIsABeatch/wow-forever-bis";
const ext = { target: "_blank", rel: "noopener noreferrer" } as const;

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
    <div className="mx-auto flex min-h-screen max-w-6xl flex-col px-4 sm:px-8">
      <header className="flex flex-wrap items-center gap-x-10 gap-y-2 pt-6 pb-4">
        <a href={href()} className="group flex items-center gap-3 rounded-sm">
          <Moon value={28} size={34} className="-rotate-12" />
          <span>
            <span className="block font-display text-[1.75rem] leading-none tracking-[0.04em] text-moonlight group-hover:text-moon">
              {meta?.guild.name ?? "Minuit"}
            </span>
            <span className="mt-1 hidden text-[13px] leading-tight text-haze sm:block">{t("site.subtitle")}</span>
          </span>
        </a>
        <nav aria-label={t("nav.main")} className="order-3 -mx-1 flex w-full gap-6 sm:order-none sm:mx-0 sm:w-auto">
          {nav.map((n) => (
            <a
              key={n.key}
              href={href(n.key)}
              aria-current={active === n.key ? "page" : undefined}
              className={`border-b-2 px-1 pb-1 text-[17px] transition-colors ${
                active === n.key ? "border-moonwell text-moonlight" : "border-transparent text-haze hover:text-moonlight"
              }`}
            >
              {n.label}
            </a>
          ))}
        </nav>
        <div role="group" aria-label={t("lang.label")} className="ml-auto flex text-[13px]">
          {(["fr", "en"] as Lang[]).map((l) => (
            <button
              key={l}
              onClick={() => setLang(l)}
              aria-pressed={lang === l}
              className={`px-2 py-1 font-medium ${lang === l ? "text-moonwell" : "text-haze hover:text-moonlight"}`}
            >
              {l.toUpperCase()}
            </button>
          ))}
        </div>
      </header>

      <main className="flex-1 border-t border-rule pt-8 pb-16">
        {(page === "" || !["character", "loot"].includes(page)) && <Roster />}
        {page === "character" && route[1] && <Character id={route[1]} />}
        {page === "loot" && <Loot raidId={route[1]} />}
      </main>

      <footer className="border-t border-rule py-6 text-[13px] leading-relaxed text-haze">
        <p className="max-w-3xl">
          {t("footer.bisLists")} <a className="underline decoration-rule underline-offset-2 hover:text-moonlight" href="https://www.icy-veins.com/wow-forever/" {...ext}>Icy Veins</a>.{" "}
          {t("footer.topGear")} <a className="underline decoration-rule underline-offset-2 hover:text-moonlight" href="https://forever.warcraftlogs.com" {...ext}>Warcraft Logs</a>.{" "}
          {t("footer.lootTables")} <a className="underline decoration-rule underline-offset-2 hover:text-moonlight" href="https://www.curseforge.com/wow/addons/atlasloot-forever-edition" {...ext}>AtlasLoot Forever Edition</a> (GPLv2).{" "}
          {t("footer.itemData")}{" "}
          <a className="underline decoration-rule underline-offset-2 hover:text-moonlight" href={REPO} {...ext}>{t("footer.source")}</a>.
        </p>
        <p className="mt-2 max-w-3xl">{t("footer.privacy")} {t("footer.disclaimer")}</p>
      </footer>
    </div>
  );
}

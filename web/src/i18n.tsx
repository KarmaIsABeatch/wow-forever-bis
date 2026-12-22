/**
 * EN/FR. All UI text lives in i18n/en.json and i18n/fr.json at the repo root.
 * Game names (items, specs, bosses) come with both languages in the data files: use pick().
 */
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import en from "../../i18n/en.json";
import fr from "../../i18n/fr.json";
import type { L10n } from "../../shared/types";
import { store, stored } from "./storage";

export type Lang = "en" | "fr";
const STRINGS: Record<Lang, Record<string, string>> = { en, fr };
const STORAGE_KEY = "lang";
const PLURAL: Record<Lang, Intl.PluralRules> = { en: new Intl.PluralRules("en"), fr: new Intl.PluralRules("fr") };

function initialLang(): Lang {
  const saved = stored(STORAGE_KEY);
  if (saved === "en" || saved === "fr") return saved;
  // Default: French unless the browser prefers another language family
  const nav = navigator.language?.toLowerCase() ?? "fr";
  return nav.startsWith("en") ? "en" : "fr";
}

interface Ctx {
  lang: Lang;
  setLang: (l: Lang) => void;
  t: (key: string, vars?: Record<string, string | number>) => string;
  pick: (v: L10n | undefined | null) => string;
  /** A number the way the language writes it (61.6 / 61,6), at most one decimal; `exact` always shows it. */
  num: (n: number, exact?: boolean) => string;
  /** The same as a percentage; `signed` adds the plus of a gain. */
  pct: (n: number, signed?: boolean) => string;
}
const LangContext = createContext<Ctx>(null as never);

export function LangProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(initialLang);
  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);
  const setLang = (l: Lang) => {
    store(STORAGE_KEY, l);
    setLangState(l);
  };
  const num = (n: number, exact = false) => n.toLocaleString(lang, { minimumFractionDigits: exact ? 1 : 0, maximumFractionDigits: 1 });
  const pct = (n: number, signed = false) =>
    (n / 100).toLocaleString(lang, { style: "percent", maximumFractionDigits: 1, signDisplay: signed ? "exceptZero" : "auto" });
  const t = (key: string, vars?: Record<string, string | number>) => {
    // "{n} raiders" has a "_one" variant for 1 (and 0 in French): "1 raider", "0 raider"
    const one = typeof vars?.n === "number" && PLURAL[lang].select(vars.n) === "one" ? `${key}_one` : "";
    let s = (one && STRINGS[lang][one]) || STRINGS[lang][key] || STRINGS.en[key] || key;
    if (vars) for (const [k, v] of Object.entries(vars)) s = s.replaceAll(`{${k}}`, () => (typeof v === "number" ? num(v) : v));
    return s;
  };
  const pick = (v: L10n | undefined | null) => (v ? v[lang] || v.en || "" : "");
  return <LangContext.Provider value={{ lang, setLang, t, pick, num, pct }}>{children}</LangContext.Provider>;
}

export const useI18n = () => useContext(LangContext);

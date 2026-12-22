/** The data most pages share, loaded once: raiders, items, loot, who wants what, BiS lists. */
import { createContext, useContext, useMemo, type ReactNode } from "react";
import { useData } from "./data";
import type { BisFile, DemandFile, Item, LootBoss, LootRaid, Meta, RosterEntry } from "../../shared/types";

export interface Site {
  roster: RosterEntry[];
  raiders: Map<number, RosterEntry>;
  items: Record<string, Item>;
  loot: LootRaid[];
  demand: DemandFile;
  bis: BisFile;
  meta: Meta;
}

const SiteContext = createContext<Site | "loading" | "error">("loading");

export function SiteProvider({ children }: { children: ReactNode }) {
  const roster = useData<RosterEntry[]>("roster.json");
  const items = useData<Record<string, Item>>("items.json");
  const loot = useData<LootRaid[]>("loot.json");
  const demand = useData<DemandFile>("demand.json");
  const bis = useData<BisFile>("bis.json");
  const meta = useData<Meta>("meta.json");
  const site = useMemo(() => {
    const all = [roster, items, loot, demand, bis, meta];
    if (all.some((f) => f.error)) return "error";
    if (all.some((f) => !f.data)) return "loading";
    return {
      roster: roster.data!, raiders: new Map(roster.data!.map((r) => [r.id, r])), items: items.data!, loot: loot.data!,
      demand: demand.data!, bis: bis.data!, meta: meta.data!,
    };
  }, [roster, items, loot, demand, bis, meta]);
  return <SiteContext.Provider value={site}>{children}</SiteContext.Provider>;
}

/** For the menu and search, which show before the data is there. */
export const useSiteState = () => useContext(SiteContext);

/** For the pages: App only shows them once everything is loaded. */
export function useSite(): Site {
  const site = useContext(SiteContext);
  if (typeof site === "string") throw new Error("The page was shown before its data");
  return site;
}

export function findBoss(loot: LootRaid[], raid: string | undefined, boss: string | undefined): { raid: LootRaid; boss: LootBoss } | null {
  const r = loot.find((x) => x.id === raid);
  const b = r?.bosses.find((x) => x.id === boss);
  return r && b ? { raid: r, boss: b } : null;
}

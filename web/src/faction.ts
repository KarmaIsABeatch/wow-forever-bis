/**
 * Whose colours the site wears: our guild's, as named on <html data-faction> in index.html, until the visitor
 * picks a side. The choice stays in this browser; index.html reads it before the first paint.
 */
import { useSyncExternalStore } from "react";
import { store } from "./storage";

export type Faction = "alliance" | "horde";
export const FACTIONS: Faction[] = ["alliance", "horde"];

const root = document.documentElement;
const listeners = new Set<() => void>();
const now = () => root.dataset.faction as Faction;

/** The browser's own bars take the page's colour. */
export function paintBrowser() {
  document.querySelector<HTMLMetaElement>("meta[name=theme-color]")!.content = getComputedStyle(root).getPropertyValue("--ground").trim();
}
export function setFaction(faction: Faction) {
  root.dataset.faction = faction;
  store("faction", faction);
  paintBrowser();
  for (const on of listeners) on();
}
function subscribe(on: () => void) {
  listeners.add(on);
  return () => void listeners.delete(on);
}
export const useFaction = () => useSyncExternalStore(subscribe, now);

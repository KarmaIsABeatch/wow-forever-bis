/**
 * Tiny hash router: #/character/123?slot=head. Works on any static host.
 * A followed link starts at the top of the page; Back and Forward return to where the reader was.
 */
import { useSyncExternalStore } from "react";

export interface Route {
  parts: string[];
  query: URLSearchParams;
}

const decode = (s: string) => {
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
};
function parse(): Route {
  const [path, query = ""] = window.location.hash.replace(/^#\/?/, "").split("?");
  return { parts: path.split("/").filter(Boolean).map(decode), query: new URLSearchParams(query) };
}

let route = parse();
const listeners = new Set<() => void>();
function update() {
  route = parse();
  for (const on of listeners) on();
}

// ---- Scroll position, per address -------------------------------------------
history.scrollRestoration = "manual";
const scrolls = new Map<string, number>();
let hash = window.location.hash;
let followed = false;
const follow = () => {
  followed = true;
  setTimeout(() => (followed = false), 200); // a link to the page we are on changes nothing
};
window.addEventListener("click", (e) => (e.target as Element).closest?.('a[href^="#/"]') && follow(), true);

/** The page may still be loading its data: wait until it is tall enough. */
function scrollBack(y: number) {
  const until = performance.now() + 800;
  const step = () => {
    const room = document.documentElement.scrollHeight - window.innerHeight;
    if (room >= y || performance.now() > until) window.scrollTo(0, y);
    else requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}
window.addEventListener("hashchange", () => {
  scrolls.set(hash, window.scrollY);
  hash = window.location.hash;
  const y = followed ? 0 : (scrolls.get(hash) ?? 0);
  followed = false;
  update();
  if (y) scrollBack(y);
  else window.scrollTo(0, 0);
});

// ---- For the pages ------------------------------------------------------------
function subscribe(on: () => void) {
  listeners.add(on);
  return () => void listeners.delete(on);
}
export const useRoute = () => useSyncExternalStore(subscribe, () => route);

export const href = (...parts: (string | number)[]) => "#/" + parts.map((p) => encodeURIComponent(p)).join("/");

export function go(to: string) {
  follow();
  window.location.hash = to;
}

/** Changes the part after "?" without adding a step to the Back button. Null or "" removes it. */
export function setQuery(changes: Record<string, string | null>) {
  const query = new URLSearchParams(route.query);
  for (const [k, v] of Object.entries(changes)) {
    if (v) query.set(k, v);
    else query.delete(k);
  }
  const q = query.toString();
  hash = href(...route.parts) + (q ? `?${q}` : "");
  history.replaceState(history.state, "", hash);
  update();
}

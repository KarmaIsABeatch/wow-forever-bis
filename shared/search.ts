/** Finds raiders, items, bosses and specs by name, in either language, accents and word order ignored. */

export interface SearchEntry {
  kind: "raider" | "item" | "boss" | "spec";
  /** What the entry's page is called in the address, e.g. an item id or "<raid>/<boss>". */
  id: string;
  /** The same name in each language. */
  names: string[];
}

/** "Tête d'Uther" -> "tete duther": letters and digits only, apostrophes gone, everything else a space. */
export function fold(s: string): string {
  return s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f'’`]/g, "").replace(/œ/g, "oe").replace(/æ/g, "ae").replace(/[^a-z0-9]+/g, " ").trim();
}

const folded = new WeakMap<SearchEntry, string[]>();
function namesOf(e: SearchEntry): string[] {
  let names = folded.get(e);
  if (!names) folded.set(e, (names = e.names.map(fold)));
  return names;
}

/** 0: the name starts with the search, 1: one of its words does, 2: the search is somewhere inside, 3: no match. */
function rank(name: string, q: string, words: string[]): number {
  if (!words.every((w) => name.includes(w))) return 3;
  if (name.startsWith(q)) return 0;
  return ` ${name}`.includes(` ${words[0]}`) ? 1 : 2;
}

/** There are ten times more items than the rest: a raider, boss or spec needs one word only to come before them. */
export function search(entries: SearchEntry[], query: string, limit = 8): SearchEntry[] {
  const q = fold(query);
  if (!q) return [];
  const words = q.split(" ");
  return entries
    .map((e) => {
      const item = Number(e.kind === "item");
      const r = Math.min(...namesOf(e).map((n) => rank(n, q, words)));
      return { e, item, r, tier: !item && r === 1 ? 0 : r, length: Math.min(...namesOf(e).map((n) => n.length)) };
    })
    .filter((x) => x.r < 3)
    .sort((a, b) => a.tier - b.tier || a.item - b.item || a.r - b.r || a.length - b.length)
    .slice(0, limit)
    .map((x) => x.e);
}

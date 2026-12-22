# BiS site, second edition: implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** replace the parse site by a rebuilt gear and best-in-slot site for the guild Minuit, with a BiS list and item sources for all 28 specs.

**Architecture:** the sync of the first BiS site (commit `8d9e84e`) comes back and is split: fetching (`sync/fetch.ts`), and a pure `buildSite()` that turns cached raider gear + config into small JSON files, so the site can be rebuilt offline and tested. The React front end is new: a shell with search and one page per question.

**Tech Stack:** Node 22 + tsx, TypeScript 5.9, `node:test`, React 19, Tailwind v4, Vite 8, GitHub Actions + Pages, Playwright (check script only).

**Spec:** `docs/superpowers/specs/2026-12-22-bis-site-redesign-design.md`

## Global Constraints

- "**Privacy:** never commit the owner's character name, email or account details; the repo is public. Never print player names in Actions logs or annotations."
- "No secret may reach the browser: the frontend only reads generated JSON."
- "All Blizzard HTTP calls go through `sync/blizzard.ts`"; all Warcraft Logs calls through `sync/wcl.ts`. APIs only, no page scraping by the sync.
- Top players are only counted, never named. Icy Veins, Warcraft Logs and AtlasLoot are credited in the footer.
- Every UI string lives in `i18n/en.json` and `i18n/fr.json` (same keys; `key_one` = singular).
- Config is plain JSON with a `_help` line.
- Text contrast 4.5:1 or more on night, panel and panel-2; touch targets 44 px on phones; no horizontal page scroll at 375 px; reduced motion respected.
- No middle dots or arrows in copy, no all-caps labels. "Worn", never "owned".
- Fixtures use made-up names only.
- Old links `#/character/<id>` and `#/loot/<raid>` keep working; unknown routes show Home.
- Deploy only from `main`; the workflow run on another branch only refreshes its data.

## Review Focus

1. A raider the API cannot read today (404, private, renamed): still shown and ranked with the last known gear, marked as old; first-time failures don't break the run. → Task 3 test "stale raiders are still ranked".
2. A BiS piece whose stats nobody knows yet: listed first, no "+0%", no NaN. → Task 3 test "unknown stats give no gain".
3. A tier token: each class gets its own pieces, and a raider wearing the piece is not listed as wanting the token. → Task 3 test "token goes to classes that lack the piece".
4. A stale link or a raider who left the guild (`#/character/999`, `#/item/1`, `#/loot/nope/nope`): a clear message and a way out, not a blank page. → Task 9 smoke routes.
5. An empty browser or a "my character" that no longer exists: Home still works and lets you pick again. → Task 5 smoke route with a stored unknown id.

---

### Task 1: Bring the BiS code back, take the parse code out

**Files:**
- Restore from `8d9e84e`: `sync/{addon-import,atlasloot,blizzard,catalog,guides,specs,top-gear,upgrades,index,wcl}.ts`, `shared/{types,gamedata}.ts`, `config/` (all), `addon/`, `tools/`, `imports/`, `docs/{BRIEF.md,ATLASLOOT-CREDITS.txt}`, `scripts/{bis-ids,import-atlasloot,spike,wcl-spike}.ts`, `.github/workflows/{spike,wcl-spike}.yml`, `data/{catalog,static-misses,top-gear}.json`, `web/public/data/` (BiS files), `.gitattributes`, `.gitignore`.
- Delete: `sync/{build,consumables,logs}.ts`, `shared/{recap,weeks}.ts`, `config/{consumables,raids}.json`, `scripts/wcl-guild-spike.ts`, `web/src/pages/*`, `web/src/lib.ts`, `web/src/ui/{data,parse,raider}.tsx`, `tests/{recap.test,fixtures}.ts`, `docs/superpowers/{specs,plans}/2026-12-22-parse-site-redesign*`, `data/{reports,zones.json}`, parse files in `web/public/data`.
- Modify: `package.json` (scripts, description), `.github/workflows/sync-and-deploy.yml`, `web/src/App.tsx`, `web/index.html`, `i18n/*.json`.

**Interfaces:**
- Produces: the old sync modules unchanged; `npm run typecheck`, `npm test`, `npm run build` green; `App` renders `<main data-page="home">`.

- [ ] **Step 1:** restore and delete as listed; keep `shared/colors.ts`, `web/src/ui/{icons,overlay,states}.tsx`, `web/src/{data,i18n,main,router}`, `tests/colors.test.ts` (drop its parse-tier test with `parseColor`, `tileBackground`, `TILE_ALPHA`).
- [ ] **Step 2:** `package.json` scripts: `sync`, `rebuild` (`tsx sync/index.ts --offline`), `import-atlasloot`, `bis-ids`, `spike`, `wcl-spike`, `typecheck`, `test`, `build`, `dev`, `preview`, `check-pages` (`node scripts/check-pages.cjs`).
- [ ] **Step 3:** workflow: old BiS steps (`npm run bis-ids`, sync with the four secrets, addon and uploader zips into `dist/`) on the current file's structure (Pages steps only on `main`).
- [ ] **Step 4:** Run `npm run typecheck && npm test && npm run build`. Expected: all exit 0.
- [ ] **Step 5:** Commit "Bring the BiS site's sync back, take the parse site out".

### Task 2: 28 BiS lists, sources and complete boss loot

**Files:**
- Create/replace: `config/bis/<spec>.json` for the 28 keys of `config/stat-weights.json`, `config/item-sources.json`, `config/loot.json`
- Create: `sync/loot.ts`; Modify: `sync/atlasloot.ts` (types), `sync/index.ts` (use it), `sync/guides.ts`
- Test: `tests/config.test.ts`, `tests/loot.test.ts`

**Interfaces:**
- Produces: `mergeLoot(base: LootConfig, overlay: LootOverlay): LootConfig` in `sync/loot.ts`. Overlay may hold, at the top level, `items: { "<id>": { name, slot, quality? } }` (added to `LootConfig.items`, quality 4 by default). Bosses come out in the overlay's order, bosses the overlay doesn't list after them. `tokens` as before.
- Produces: `Guide.otherLists?: { name: string; slots: CuratedBis }[]`; `guideItemIds(g, withOthers = false)`.
- `ItemSource.note?: string | L10n`.

- [ ] **Step 1: failing tests** `tests/loot.test.ts`:

```ts
test("the overlay adds bosses, items and names, and sets the order", ...)
// base: raid r, bosses a [1,2], b [3]; overlay: bosses [{id:"c",name,items:[9]},{id:"b"},{id:"a",items:[4],removeItems:[2]}], items {9:{name:"New Helm",slot:"Head, Plate"}}
// → order c,b,a; a.items [1,4]; items["9"] = {name:"New Helm",slot:"Head, Plate",quality:4}
test("overlay tokens accept one id or a list", ...)
```

`tests/config.test.ts` (reads the real config):

```ts
test("every spec has a BiS list from a guide")            // 28 keys, source.url on icy-veins.com, source.updated is a date
test("every list fills its slots")                        // 10 single slots 1 id, finger 2, trinket 2, weapons 1-2, ranged 1 (0 allowed: none today)
test("every BiS item has a name")                         // names or catalog
test("every BiS item says where it comes from")           // raid boss, token piece or item-sources
test("every token maps to pieces for its three classes")  // 18 tokens
test("no item is on two bosses unless listed as shared")  // shared: 278971 only
```

- [ ] **Step 2:** Run `npm test`. Expected: FAIL (`sync/loot.ts` missing; 17 specs without a list).
- [ ] **Step 3:** implement `mergeLoot`, write the config from the Icy Veins reading of 22 Dec (lists, sources, boss tables; alternative lists for warrior-protection, paladin-retribution, druid-feral-tank, hunter-survival).
- [ ] **Step 4:** Run `npm test`. Expected: PASS.
- [ ] **Step 5:** Commit "BiS lists for all 28 specs, sources and complete boss loot".

### Task 3: A pure build, raider cache, demand and news

**Files:**
- Create: `sync/fetch.ts`, `sync/build.ts`, `sync/history.ts`; Rewrite: `sync/index.ts`; Modify: `shared/types.ts`, `shared/gamedata.ts` (class names), `sync/upgrades.ts` (percent gain)
- Test: `tests/build.test.ts`, `tests/history.test.ts`, `tests/fixtures.ts`

**Interfaces (shared/types.ts):**

```ts
type Role = "tank" | "healer" | "dps";
interface RaiderInput { id; slug; name; surname; level; rank; classId; talentPoints: {name: L10n; points: number}[];
  talents: { found: boolean; names: string[]; hit: { any: number; spell: number; physical: number } };
  gear: { slot: EquipSlot; itemId: number; enchant?: L10n }[]; avatar?: string; updatedAt: string; stale: boolean }
interface UpgradeEntry { itemId; slot; gain: number | null /* % of their whole gear */; replaces: number[]; isBis: boolean }
interface CharacterData { id; slug; name; surname; level; rank; classId; specKey; specName: L10n; role: Role; specSource; talentPoints;
  caps?; talentAdjust?; avatar?; equipped: { slot; itemId; enchant? }[]; bis: BisSlot[]; bisSource?: BisSource;
  ilvl: number | null; wishlist: UpgradeEntry[]; updatedAt; stale }
interface RosterEntry { id; slug; name; surname; classId; specKey; specName; role; rank; ilvl; bisWorn: number; bisTotal: number;
  next: number[]; recent: number; updatedAt; stale; avatar? }
interface LootRaid { id; name: L10n; size; bosses: { id; name: L10n; items: { itemId: number; tokenFor?: Record<string, number[]> }[] }[] }
interface Candidate { c: number; gain: number | null; bis: boolean; piece?: number; replaces: number[] }
type DemandFile = Record<string, { want: Candidate[]; worn: number[] }>;
interface SpecBis { classId; name: L10n; role; source?: BisSource; lists: { name: string; slots: { slot: EquipSlot; itemId: number }[] }[] }
type BisFile = Record<string, SpecBis>;
interface NewsFile { since: string; items: { c: number; item: number; at: string; bis: boolean }[]; days: DayPoint[] }
interface DayPoint { d: string; ilvl: number | null; bis: number; total: number; raiders: number }
```

- `buildSite(input: BuildInput): BuildOutput` in `sync/build.ts`, no I/O, no clock (gets `now`).
- `updateHistory(h: History | null, raiders: RaiderInput[], now: string): History`; `History = { since; gear: Record<raiderId, Record<itemId, string>>; days: DayPoint[] }`, `""` = there on the first day.
- `BuildOutput = { characters, roster, items, loot, demand, bis, topGear, news, history, unweightedStats }`.

- [ ] **Step 1: failing tests** `tests/build.test.ts` on a tiny made-up guild:

```ts
test("BiS follows the guide, whatever the armor type")      // plate class with a leather piece in its list → bis slot curated, others plate only
test("gain is the share of the whole gear")                 // gear score 100, item +5 → gain 5
test("unknown stats give no gain")                          // BiS stub → want[0] = {bis:true, gain:null}, sorted before known gains
test("token goes to classes that lack the piece")           // want has piece; wearer of piece in worn, not in want
test("stale raiders are still ranked")                      // stale:true raider appears in want and roster
test("BiS lists carry every list of the guide")             // lists.length, slots finger_1/finger_2, weapons 2H → main_hand only
test("items file holds only what pages use, without internals") // no updatedAt/origin; includes replaced items
test("news: epics and BiS seen after the first day")        // rare non-BiS excluded; recent counts 14 days
```

`tests/history.test.ts`:

```ts
test("first sight is the baseline, later pieces get a date")
test("a raider who left is dropped, a new one starts with a baseline")
test("one point per day, the last run of the day wins, 120 days kept")
```

- [ ] **Step 2:** Run `npm test`. Expected: FAIL (modules missing).
- [ ] **Step 3:** implement; move the per-character computing out of the old `main()`; `sync/fetch.ts` keeps the API calls (roster, characters, gear scan, items, icons) and logs counts only. `--offline`: skip the API, read `data/raiders.json`.
- [ ] **Step 4:** seed `data/raiders.json` and `data/history.json` from the committed data of 18 Dec (throwaway script), run `npm run rebuild`. Expected: "51 raiders", 28 BiS specs, no missing source.
- [ ] **Step 5:** Run `npm run typecheck && npm test`. Expected: PASS. Commit "Pure site build with raider cache, demand per item and news".

### Task 4: Shell, UI kit and search

**Files:**
- Create: `shared/search.ts`, `web/src/{me.ts,site.tsx,Search.tsx}`, `web/src/ui/{item,bits}.tsx`; Rewrite: `web/src/App.tsx`, `web/src/styles.css`, `i18n/*.json`; Modify: `shared/colors.ts`, `package.json` (fonts `@fontsource/grenze`, `@fontsource/grenze-gotisch`; drop `chakra-petch`)
- Test: `tests/search.test.ts`, `tests/i18n.test.ts`, `tests/colors.test.ts`

**Interfaces:**
- `search(entries: SearchEntry[], q: string, limit = 8): SearchEntry[]`, `SearchEntry = { kind: "raider" | "item" | "boss" | "spec"; id: string; names: string[]; hint?: string }`; words in any order, accents and case ignored, names starting with the query first.
- `useSite(): { roster, items, loot, demand, bis, meta } | null | "error"` (loads once, shared by all pages); `useMe(): [number | null, (id: number | null) => void]`.
- UI: `ItemIcon`, `ItemLink` (link to the item page, tooltip on hover/focus), `ItemTooltip`, `Source`, `Gain`, `BisMark`, `RaiderLink`, `Moon`, `Segmented`, `PageTitle`, `Empty`, `Loading`, `LoadError`, `TimeAgo`.
- `classColor(id)`, `qualityColor(q)` in `shared/colors.ts`.

- [ ] **Step 1: failing tests:** search ("couronne" finds the French name; "roi sauvage couronne" any order; prefix first; "tete" matches "tête"; limit; empty query → []), i18n (same keys; same `{vars}`; each `_one` has its plural), colors (every class and quality colour ≥ 4.5:1 on night, panel, panel-2; tokens equal `styles.css`).
- [ ] **Step 2:** Run `npm test`. Expected: FAIL.
- [ ] **Step 3:** implement; side menu from 1024 px (`data-nav="side"`), bottom bar below (`nav[data-nav="bottom"]`), search dialog (`role="dialog"`, combobox with arrows, Enter, Escape, `/`), skip link, footer credits.
- [ ] **Step 4:** Run `npm run typecheck && npm test && npm run build`. Expected: PASS. Commit "New shell, look and search".

### Task 5: Home

**Files:** Create `web/src/pages/Home.tsx`, `web/src/pages/home/Sky.tsx`, `shared/{sky,demand}.ts`; Test `tests/{sky,demand}.test.ts`

**Interfaces:**
- `skyLayout(stars: { id; col; value: number }[], o: { width; height; cols; r; min; max }): { id; x; y }[]`: x stays inside the star's column, y rises with value, stars don't cover each other's centre.
- `bossDemand(loot, demand): { raid: string; boss: string; bis: number; raiders: number }[]` (one entry per boss, raid order); `mostWanted(demand, n): { itemId; count }[]` (BiS wants, non-token pieces counted on the piece); `targetsFor(wishlist, items): { raid; boss; bis: number[]; upgrades: number[] }[]` (most BiS first).

- [ ] Steps: failing tests for the four functions → run, FAIL → implement → PASS → page (`data-page="home"`: sky, moon, my character, bosses, wanted, news) → build → commit "Home: the guild's sky".

### Task 6: Raiders and character

**Files:** Create `web/src/pages/{Raiders,Character}.tsx`, `web/src/pages/character/{Gear,Upgrades}.tsx`, `shared/compare.ts`; Test `tests/compare.test.ts`

**Interfaces:** `statDiff(from: WebItem | undefined, to: WebItem): { stat: string; diff: number }[]` (armor and weapon dps included, zero left out, gains first); `topFor(slot, top: TopGearSpec, items): { id; share: number }[]`.

- [ ] Steps: failing tests → FAIL → implement → PASS → pages (`data-page="raiders"`, `data-page="character"`; slot buttons `[data-slot]`, detail `[data-slot-detail]`) → build → commit "Raiders and character pages".

### Task 7: Loot and item

**Files:** Create `web/src/pages/{Loot,Item}.tsx`

- [ ] Steps: smoke routes first (`#/loot`, `#/loot/hyjal-summit`, `#/loot/hyjal-summit/the-wild-king`, `#/item/<first wanted>`, `#/item/<a token>`) → `check-pages` FAILS on them → pages (`data-page="loot"`, `"boss"`, `"item"`) → PASS → commit "Loot by boss and item pages".

### Task 8: BiS lists

**Files:** Create `web/src/pages/Bis.tsx`

- [ ] Steps: smoke routes (`#/bis`, `#/bis/warrior-protection` with a click on the second list, `#/bis/nope`) → FAIL → page (`data-page="bis"`, `"bis-spec"`) → PASS → commit "BiS lists for every spec".

### Task 9: Check everything, write it down

**Files:** Modify `scripts/check-pages.cjs`, `README.md`, `CLAUDE.md`, `.github/workflows/sync-and-deploy.yml`

- [ ] **Step 1:** smoke check: all routes above plus stale links and an unknown stored character, widths 375, 768, 1280, both languages; no console error, no sideways scroll, no NaN/undefined/null, right menu.
- [ ] **Step 2:** Run it on the built site. Expected: "PASS".
- [ ] **Step 3:** README (officer guide), CLAUDE.md (facts, layout, commands; where the parse site is in history).
- [ ] **Step 4:** `npm run typecheck && npm test && npm run build`. Expected: PASS. Commit "Docs and page check".

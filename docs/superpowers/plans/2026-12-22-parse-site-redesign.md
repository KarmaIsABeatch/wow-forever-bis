# Parse Site Redesign Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Turn the parse site into a raid recap: a home page for the last raid night, raider cards, a bosses grid, and cleaner night and raider pages, with a side menu on desktop and a bottom menu on phones.

**Architecture:** Restyle in place. The sync and the generated JSON stay as they are. New pure logic (night aggregates, recap, colours) moves to `shared/` so Node tests can cover it; the React app gets new design tokens, a new shell, a split UI kit in `web/src/ui/`, and rebuilt pages. A Playwright smoke script checks every route at phone and desktop widths in both languages.

**Tech Stack:** React 19, Tailwind v4 (`@theme` tokens), Vite 8, TypeScript 5.9, Node 22 test runner (`node --import tsx --test`), Fontsource (Chakra Petch, Fira Sans), Playwright (preinstalled in Claude's container, not a project dependency).

**Spec:** `docs/superpowers/specs/2026-12-22-parse-site-redesign-design.md`

## Global Constraints

- Text contrast ≥ 4.5:1, visible keyboard focus, touch targets ≥ 44 px on phone, `prefers-reduced-motion` respected, no horizontal page scroll at 375 px.
- Fonts self-hosted with Fontsource; no request to any third-party host (the footer promises no tracking).
- Every UI string in both `i18n/en.json` and `i18n/fr.json`, same keys; singular forms as `key_one`.
- No change to what `sync/` reads from Warcraft Logs or Blizzard; no new data source; no logins.
- Hash routes stay; React 19 + Tailwind v4 + Vite stay.
- Parse colours are Warcraft Logs' tiers (`parseColor`), class colours unchanged (`classColor`); a parse number is always shown next to its colour.
- No 3D, no background video, no scroll-triggered animation; transitions 150–200 ms on hover and focus only.
- Tokens (exact): night `#0c1024`, panel `#141a36`, panel-2 `#1c2349`, rule `#2a3160`, moonlight `#e6eaf7`, haze `#a3abcf`, moonwell `#74dccd`, moon `#f3e8c2`, gain `#6be38b`, loss `#ef9a9a`, warn `#e8c25a`. Headings Chakra Petch 600, text Fira Sans 400/500/600, numbers `tabular-nums`.
- Parse tiles: tier colour at 10 % opacity over panel, number in the tier colour.

## Review Focus

1. A raid night with wipes only: the home page shows the wipes and an empty "best parses" message, not a blank or broken section. (Task 1 test `nightRecap: wipes-only night` carries it: the real data has no wipes-only night for the smoke check.)
2. Raiders with one raid week or no consumables data: cards and tables show "–", never `NaN` or `null`; "most improved" skips them. (Task 1 test `mostImproved: ...`; the Task 3 smoke check fails on visible `NaN`, `null` or `undefined` on every route.)
3. A night or raider page whose file is missing (`#/nights/NOPE`, `#/raider/nobody`): an error or "not in the logs" message, the shell still works. (Task 3 smoke entries.)
4. Long names (raider names, "Bandalar, Summit Guardian") at 375 px: truncated with the full name in `title`, no horizontal page scroll. (Smoke overflow check at 375 px on every route.)
5. French labels in the bottom menu at 375 px: all five fit without overflow. (Task 3 smoke check on `nav[data-nav=bottom]`.)

---

### Task 1: Night aggregates and recap logic, with a test runner

**Files:**
- Create: `shared/recap.ts`
- Create: `tests/fixtures.ts`, `tests/recap.test.ts`
- Modify: `package.json` (script `"test": "node --import tsx --test tests/*.test.ts"`), `tsconfig.json` (add `"tests"` to `include`)
- Modify: `web/src/lib.ts` (re-export `weekDelta` from `shared/recap`), `web/src/pages/Nights.tsx` (use `nightRows`)

**Interfaces:**
- Produces (all in `shared/recap.ts`, type-only imports from `./types.js`, no runtime imports):
  - `export const MIN_WIPE_SECONDS = 20`
  - `export interface NightRow { raider: NightDetail["raiders"][number]; byPull: Map<number, PullRaider>; avg: number | null; score: number | null; counted: number; met: Partial<Record<Requirement, number>>; potions: number; deaths: number; firsts: number }` (`byPull` holds kills only; `avg` 1 decimal; `score` integer %)
  - `export function nightRows(night: NightDetail, required: Requirement[], consumables: Record<string, ConsumableInfo>): NightRow[]` (same numbers as the current `rows` in `Nights.tsx`, unsorted)
  - `export interface NightRecap { pulls: number; kills: number; wipes: number; durationS: number; avgParse: number | null; bestParses: { key: string; boss: number; parse: number; amount: number | null; metric: Metric | null }[]; toFix: { key: string; missing: { req: Requirement; n: number }[]; of: number }[]; toFixMore: number; firstDeaths: { key: string; n: number }[] }`
  - `export function nightRecap(night: NightDetail, rows: NightRow[]): NightRecap`
  - `export function weekDelta(r: RaiderSummary): number | null` (moved unchanged from `web/src/lib.ts`)
  - `export function mostImproved(raiders: RaiderSummary[], present: Set<string>, n = 3): { key: string; delta: number }[]`
- Rules pinned for `nightRecap`: `wipes` = pulls with `kill === false` and `duration >= MIN_WIPE_SECONDS`; `avgParse` = mean of every kill parse, 1 decimal; `bestParses` = one entry per raider (their best kill parse), sorted by parse then amount, at most 5; `toFix` = raiders with `counted > 0` and a requirement met on fewer than 70 % of counted pulls, `missing` lists each such requirement with `n = counted - met`, sorted by total `n` descending then name, at most 5, `toFixMore` = the rest; `firstDeaths` = raiders first to die on at least 2 pulls, descending, at most 3.
- `mostImproved`: raiders in `present` with `weekDelta > 0`, sorted descending, at most `n`.

- [ ] **Step 1: Write the fixtures and failing tests**

`tests/fixtures.ts` exports `raider(key: string, extra?: Partial<RaiderSummary>): RaiderSummary` and `night(pulls: Partial<NightPull>[], raiders: string[]): NightDetail` with complete defaults (fake names like "Test Aaa"; never real players). `tests/recap.test.ts` uses `node:test` and `node:assert/strict`:

```ts
test("nightRows: averages kill parses and counts potions", ...);
// raider a: kills with parse 80 and 60 -> avg 70; used { s1: 2 } where consumables.s1.kind = "potion" -> potions 2
test("nightRows: met and score over counted pulls only", ...);
// 3 counted pulls, food missing on 1, plus 1 uncounted pull missing everything -> counted 3, met.food 2, score 89
test("nightRecap: wipes-only night", ...);
// pulls: wipe 120 s, wipe 45 s, reset 10 s -> kills 0, wipes 2, bestParses [], avgParse null
test("nightRecap: best parses keep one per raider, top 5", ...);
// 6 raiders; raider a has 99 and 95 -> a appears once with 99; length 5; sorted descending
test("nightRecap: to fix lists requirements met on under 70% of counted pulls", ...);
// 10 counted pulls: b misses weapon on 4 -> { key: "b", missing: [{ req: "weapon", n: 4 }], of: 10 }; c misses weapon on 3 -> not listed
test("nightRecap: first deaths need at least 2", ...);
// a first on 2 pulls, b on 1 -> [{ key: "a", n: 2 }]
test("mostImproved: positive deltas of present raiders, at most n", ...);
// weeks avg [60, 70] -> +10 kept; [80, 75] dropped; one week [90] dropped; +20 but absent dropped
```

- [ ] **Step 2: Run the tests, expect failure**

Run: `npm test`
Expected: FAIL, cannot find module `../shared/recap.js`

- [ ] **Step 3: Implement `shared/recap.ts`** with the interfaces and rules above.

- [ ] **Step 4: Run the tests, expect success**

Run: `npm test`
Expected: 7 tests pass

- [ ] **Step 5: Use `nightRows` in the night page and `weekDelta` from shared**

`Night` in `web/src/pages/Nights.tsx` computes `rows` with `nightRows(night, summary.required, summary.consumables)`; `web/src/lib.ts` re-exports `weekDelta`. Run `npm run typecheck && npm run build`: both pass.

- [ ] **Step 6: Commit**

```bash
git add shared/recap.ts tests package.json tsconfig.json web/src/lib.ts web/src/pages/Nights.tsx
git commit -m "Recap logic in shared/ with Node tests"
```

### Task 2: Theme, colours, fonts and the UI kit

**Files:**
- Create: `shared/colors.ts`, `tests/colors.test.ts`
- Create: `web/src/ui/parse.tsx`, `web/src/ui/raider.tsx`, `web/src/ui/data.tsx`, `web/src/ui/overlay.tsx`, `web/src/ui/states.tsx`, `web/src/ui/icons.tsx`
- Delete: `web/src/components.tsx` (its exports move to `web/src/ui/*` with the same names; `Moon` stays as the brand mark, in `ui/icons.tsx`)
- Modify: `web/src/styles.css`, `web/src/main.tsx`, `web/src/lib.ts`, `package.json` (add `@fontsource/chakra-petch`, `@fontsource/fira-sans`; remove `@fontsource/marcellus`, `@fontsource/alegreya-sans`), every page's imports

**Interfaces:**
- Produces in `shared/colors.ts`: `THEME` (the token record from Global Constraints, keys `night, panel, panel2, rule, moonlight, haze, moonwell, moon, gain, loss, warn`), `parseColor(p: number): string` and `classColor(cls: string): string` (moved from `web/src/lib.ts`, values unchanged, re-exported there), `TILE_ALPHA = 0.1`, `mix(fg: string, bg: string, alpha: number): string`, `tileBackground(p: number): string` (= `mix(parseColor(p), THEME.panel, TILE_ALPHA)`), `contrastRatio(a: string, b: string): number` (WCAG formula).
- Produces in `web/src/ui/`: everything `components.tsx` exported, plus `Card({ children, className })` (panel surface, 1 px rule border, 12 px radius), `Kpi({ label, value, sub })` (replaces `StatTile`), `ParseTile({ value, title })` (tile background from `tileBackground`, `data-parse` attribute), icons `IconHome, IconUsers, IconSwords, IconFlask, IconMoon, IconChevron` (24×24 stroke SVG, `aria-hidden`), `Empty` with a `data-empty` attribute and `LoadError` with `role="alert"`.

- [ ] **Step 1: Write the failing colour tests**

```ts
test("parse tiers stay readable on tiles", ...);
// for p of [10, 30, 60, 80, 96, 99, 100]: contrastRatio(parseColor(p), tileBackground(p)) >= 4.5
test("text tokens stay readable on every surface", ...);
// moonlight, haze, moonwell, gain, loss, warn on night, panel, panel2: >= 4.5
test("styles.css tokens match THEME", ...);
// every --color-<name>: #xxxxxx in web/src/styles.css equals THEME[name] (panel-2 <-> panel2)
```

- [ ] **Step 2: Run, expect failure** — `npm test`: FAIL, cannot find `../shared/colors.js`

- [ ] **Step 3: Implement `shared/colors.ts`, the tokens in `styles.css` (`--color-*` as in THEME, `--font-display: "Chakra Petch"`, `--font-sans: "Fira Sans"`), font imports in `main.tsx` (Chakra Petch 600, 700; Fira Sans 400, 500, 600) and the `web/src/ui/` split restyled to the new tokens.** Drop the moonrise animation and BiS-only CSS (`.icon-frame`).

- [ ] **Step 4: Run** — `npm test`: all pass; `npm run typecheck && npm run build`: pass; `grep -r "fonts.googleapis\|@fontsource/marcellus\|alegreya" web/src` prints nothing.

- [ ] **Step 5: Commit** — `git commit -m "New theme tokens, fonts and UI kit"` (paths: `shared/colors.ts tests/colors.test.ts web/src package.json package-lock.json`)

### Task 3: App shell, routes and the smoke check

**Files:**
- Create: `web/src/shell/Layout.tsx`, `web/src/shell/nav.tsx`, `scripts/check-pages.cjs`
- Modify: `web/src/App.tsx`, `i18n/en.json`, `i18n/fr.json`

**Interfaces:**
- Consumes: icons and `Card` from Task 2.
- Produces: `NAV: { key: "" | "raiders" | "bosses" | "consumables" | "nights"; label: string /* i18n key */; short: string /* i18n key for the phone menu */; Icon: ComponentType }[]` in `shell/nav.tsx`; `Layout({ active, children })` in `shell/Layout.tsx`; every page's root element carries `data-page="<name>"` (`home, raiders, bosses, consumables, nights, night, raider`).
- Routes in `App.tsx`: `#/` home, `#/raiders`, `#/bosses` and alias `#/parses`, `#/consumables`, `#/nights`, `#/nights/<code>`, `#/raider/<key>`. Active menu item: `raider` → raiders, `nights/<code>` → nights.
- Layout: from 1024 px a left sidebar (brand, five items with icon and label, FR/EN switch at the bottom); below 1024 px a top bar (brand, FR/EN) and a fixed bottom bar `nav[data-nav=bottom]` with five items (icon above `short` label, each ≥ 44 × 44 px), page content padded so the bar never covers it. Footer (credits, updated time, disclaimer) at the end of the content.
- i18n keys added: `nav.home`, `nav.raiders`, `nav.bosses`, `nav.homeShort`, `nav.raidersShort`, `nav.bossesShort`, `nav.consumablesShort`, `nav.nightsShort` (exists); `nav.overview` and `nav.parses` removed.

- [ ] **Step 1: Write the smoke check** — `scripts/check-pages.cjs` (CommonJS, `require("playwright")`), base URL from `BASE_URL` (default `http://localhost:4173/`). For each entry of `CHECKS = [{ route, page, expect: [selectors] , allow404?: true }]`, at widths 375 and 1280 and in `fr` and `en` (set through `localStorage.lang`): load, wait for `[data-page=<page>]`, fail on any page error, any console error (except failed resource loads when `allow404`), `documentElement.scrollWidth > clientWidth`, a missing `expect` selector, or visible text matching `/\b(NaN|undefined|null)\b/`. Entries may use `{newestNight}` and `{firstRaider}` in `route` (filled from `data/summary.json`), and `click` plus `expectAfterClick` for one interaction. At 375: `nav[data-nav=bottom]` visible and not overflowing, sidebar hidden; at 1280 the reverse. Exit code 1 with a list of failures. Entries now: every route above plus `#/nights/NOPE` (expect `[role=alert]`, `allow404`) and `#/raider/nobody` (expect `[data-empty]`).

- [ ] **Step 2: Run it against the current build, expect failure**

Run: `npm run build && (npx vite preview --port 4173 >/dev/null 2>&1 &) && sleep 2 && node scripts/check-pages.cjs`
Expected: FAIL (`data-page` and `nav[data-nav=bottom]` missing)

- [ ] **Step 3: Implement the shell, nav and routes**; existing pages render inside `Layout` with their `data-page`, unchanged otherwise (pages are rebuilt in Tasks 5–10).

- [ ] **Step 4: Run** — rebuild, then `node scripts/check-pages.cjs`: PASS for every entry; `npm run typecheck` passes; every key in `i18n/en.json` exists in `i18n/fr.json` and the reverse.

- [ ] **Step 5: Commit** — `git commit -m "Side menu on desktop, bottom menu on phones, new routes, page smoke check"`

### Task 4: Home — the last raid night at a glance

**Files:**
- Create: `web/src/pages/Home.tsx`
- Modify: `web/src/App.tsx` (route `#/`), `scripts/check-pages.cjs`, `i18n/*.json`

**Interfaces:**
- Consumes: `nightRows`, `nightRecap`, `mostImproved` (Task 1); `Kpi`, `Card`, `Parse`, `RaiderName` (Task 2).
- Reads `summary.nights[0]` and `nights/<code>.json` for it.

- [ ] **Step 1: Add the smoke expectation** — `#/` expects `[data-section=kpis]`, `[data-section=best-parses]`, `[data-section=improved]`, `[data-section=to-fix]`, `a[href^="#/nights/"]`.
- [ ] **Step 2: Run the smoke check, expect failure** on `#/`.
- [ ] **Step 3: Implement `Home`** — title with raid and date; KPI row: bosses killed/total, wipes, length, average parse, consumables %, deaths on kills; "Best parses" (rank, raider, boss, parse tile); "Most improved" (raider, `Delta`, sparkline); "To fix" (raider and each missing requirement as "Food 6/14", plus "+N more" linking to the night); "First to die" inside "To fix" when not empty; empty-state text for each list; while the night file loads, the KPI row from `summary.nights[0]` shows and the lists show `Loading`; if it fails, a `LoadError` (`role=alert`) under the KPIs. No nights at all: `Empty` with `common.noLogs`.
- [ ] **Step 4: Run** — smoke check PASS; `npm run typecheck` passes.
- [ ] **Step 5: Commit** — `git commit -m "Home: last raid night recap"`

### Task 5: Raiders — cards with a table view

**Files:**
- Create: `web/src/pages/Raiders.tsx`, `web/src/ui/RaiderCard.tsx`
- Delete: `web/src/pages/Overview.tsx` (its sortable table moves into `Raiders.tsx` as the table view)
- Modify: `web/src/App.tsx`, `scripts/check-pages.cjs`, `i18n/*.json`

**Interfaces:**
- `RaiderCard({ raider, best, median, totalNights }: { raider: RaiderSummary; best: number | null; median: number | null; totalNights: number })` (best and median for the raid filter in use): whole card is one link to `#/raider/<key>`; class-colour accent line, name (truncated, `title`), role icon and spec, best and median parse, `Delta` with sparkline, consumables `Meter`, nights `n/of`; root has `data-raider-card`.
- Raiders page: filters (raid, role) as today; view switch `Segmented` "Cards | Table", default cards, remembered in `localStorage` key `raidersView`; card order = best avg descending, nulls last.

- [ ] **Step 1: Smoke expectation** — `#/raiders` expects `[data-raider-card]`; add a step that clicks the "Table" option and expects `table`.
- [ ] **Step 2: Run, expect failure.**
- [ ] **Step 3: Implement.** Grid: 1 column under 640 px, 2 from 640, 3 from 1024, 4 from 1280.
- [ ] **Step 4: Run** — smoke PASS, typecheck passes.
- [ ] **Step 5: Commit** — `git commit -m "Raiders: card grid with a table view"`

### Task 6: Bosses grid

**Files:**
- Create: `web/src/pages/Bosses.tsx` (from `Parses.tsx`, which is deleted)
- Modify: `web/src/App.tsx`, `scripts/check-pages.cjs`, `i18n/*.json` (`parses.*` keys become `bosses.*`)

**Interfaces:** Consumes `ParseTile`, `SortHeader`, `Segmented`. Same controls as today (raid tabs, Best/Median/Last, role, sort by column); each cell is a `ParseTile` with a tooltip (boss, best/median/last, kills, best dps or hps, last kill); sticky raider column; legend under the grid.

- [ ] **Step 1: Smoke expectation** — `#/bosses` and `#/parses` expect `[data-page=bosses] [data-parse]`.
- [ ] **Step 2: Run, expect failure.**
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** — smoke PASS, typecheck passes.
- [ ] **Step 5: Commit** — `git commit -m "Bosses: parse grid with tiles"`

### Task 7: Consumables and the raid nights list

**Files:** Modify `web/src/pages/Consumables.tsx`, `web/src/pages/Nights.tsx` (the `Nights` list), `scripts/check-pages.cjs`

**Interfaces:** Same data and columns as today on the new UI kit. Consumables: requirement cells under 70 % use `loss` colour plus a text marker (`aria-label`), "What the guild uses" as `Card`s per kind. Nights list: one row per night on desktop; on phones each night is a stacked `Card` (date, raid, kills/total, average parse, consumables) instead of a scrolling table.

- [ ] **Step 1: Smoke expectations** — `#/consumables` expects `table`, `[data-section=guild-uses]`; `#/nights` expects `a[href^="#/nights/"]`.
- [ ] **Step 2: Run, expect failure** (`data-section` missing).
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** — smoke PASS, typecheck passes.
- [ ] **Step 5: Commit** — `git commit -m "Consumables and raid nights list on the new UI"`

### Task 8: Raid night page

**Files:** Modify `web/src/pages/Nights.tsx` (the `Night` page), `scripts/check-pages.cjs`

**Interfaces:** Consumes `nightRows`, `nightRecap`, `Kpi`, `ParseTile`.
Order: title and link to Warcraft Logs; KPI row (same as home); boss pulls as today (chips, wipes with boss %); parses grid (raider × kill, `ParseTile`, † for a death, sortable); then "Consumables and deaths" inside `<details>` (closed by default) whose `<summary>` says how many raiders are under 70 % on a requirement.

- [ ] **Step 1: Smoke expectations** — `#/nights/<newest code>` (read from `data/summary.json` at run time) expects `[data-section=kpis]`, `[data-parse]`, `details[data-section=consumables]`.
- [ ] **Step 2: Run, expect failure.**
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** — smoke PASS, typecheck passes.
- [ ] **Step 5: Commit** — `git commit -m "Raid night page: numbers first, details folded"`

### Task 9: Raider page

**Files:** Modify `web/src/pages/Raider.tsx`, `scripts/check-pages.cjs`

**Interfaces:** Header `Card` (name in class colour, role, spec, item level, nights n/of); KPI row (best avg, median avg, kills, consumables, deaths); the progress chart kept (one date axis, dots for kills, weekly line) restyled to the tokens; per-raid boss tables; raid nights table; consumables used; "All kills" inside `<details>`.

- [ ] **Step 1: Smoke expectations** — `#/raider/<first raider key>` (from summary at run time) expects `svg[role=img]`, `[data-section=kpis]`, `details`.
- [ ] **Step 2: Run, expect failure** (`data-section` missing).
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** — smoke PASS, typecheck passes.
- [ ] **Step 5: Commit** — `git commit -m "Raider page on the new UI"`

### Task 10: Final pass, docs and screenshots

**Files:** Modify `README.md` (section "What the site shows": Home, Raiders, Bosses, Consumables, Raid nights), `CLAUDE.md` (Layout: `shared/recap.ts`, `shared/colors.ts`, `web/src/ui/`, `web/src/shell/`, `npm test`, `scripts/check-pages.cjs`)

- [ ] **Step 1: Widen the smoke run** — `WIDTHS=375,768,1280,1440 node scripts/check-pages.cjs`: PASS.
- [ ] **Step 2: Full checks** — `npm test && npm run typecheck && npm run build`: all pass.
- [ ] **Step 3: Read `references/quick-reference.md` §1–§3 of the UI UX Pro Max skill and fix what the pages break** (focus order, contrast, touch targets, reduced motion).
- [ ] **Step 4: Screenshots** at deviceScaleFactor 2 of Home, Raiders, a night and a raider (desktop) and Home on a 390 px phone, into `/mnt/project-files/parse-site-v2/`.
- [ ] **Step 5: Commit** — `git commit -m "Docs for the redesigned site"`

Publishing (not a code task): the repo is private, so the site goes back online only after the owner makes the repo public again; then re-enable the "Sync & deploy" workflow and run it once.

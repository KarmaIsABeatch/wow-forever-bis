# CLAUDE.md

Raid gear & BiS website for a **WoW Forever** guild (EU). Full brief: `docs/BRIEF.md`.
**Privacy:** never commit the owner's character name, email or account details; the repo is public.
The site is **bilingual EN/FR**: every UI string lives in `i18n/en.json` + `i18n/fr.json`; game names (items, bosses, specs) are stored in both languages by the sync.

## Key API facts (community-tested Dec 2026, verify with the API spike workflow)
- WoW Forever = separate Classic+ game, level cap 60, **no realms**: characters are `{name}-{surname}` (lowercase, accents kept, URL-encoded), unique per region. Profiles have `surname` + `ruleset`, no `realm`, no `active_spec`.
- Token: client credentials at `https://oauth.battle.net/token`, sent as `Authorization: Bearer` (query-string tokens rejected).
- Host `https://eu.api.blizzard.com`; namespaces `profile-forever-eu`, `dynamic-forever-eu`, `static-forever-eu`.
- Omit `locale` to get every locale in one response (`name: { en_GB, fr_FR, ... }`); that is how we get EN + FR in one call.
- Character: `/profile/wow/character/{slug}` + `/equipment`, `/specializations`, `/character-media`, `/encounters`.
- Guild: `/data/wow/guild/{slug}` + `/roster` in the **profile** namespace; read the path from a member profile's `guild.key.href`.
- `/data/wow/item/{id}` (static) misses ~half of items: the `/equipment` payload is the primary source of item stats. **A 404 must never break the sync.**
- Characters appear only from level 10 and after logout; some EU characters 404.
- Limits: 36,000 req/h, 100 req/s. Throttle (we use 25/s) and retry 429/5xx with backoff.

## Findings from the spike (18 Dec 2026; samples are run artifacts, not committed)
- `/equipment` has stats, armor, weapon dps, enchants, Equip:/Use: text, unique flags, all locales. **No item level** (static `level` gives it when the item exists).
- Static item API knew 6/19 equipped items (old Classic IDs missing; new Forever IDs present). Item media worked 19/19.
- `journal-instance/index` returns 0 instances: boss loot comes from AtlasLoot Forever Edition (GPLv2) via `npm run import-atlasloot`, plus officer corrections in `config/loot.json`.
- Guild "Minuit" (slug `minuit`), roster gives rank numbers 0–9, class id, level, slug.
- Specializations: `specialization_groups[].specializations[].spent_points` per tree; we pick the max.

- Item probe (18 Dec): new Forever raid items (278xxx–281xxx) 404 in every static namespace and item search. Their stats come from the in-game addon export (`addon/MinuitBisExport` → `imports/MinuitBisExport.lua`, parsed by `sync/addon-import.ts`) or from gear worn in the guild (we scan all level-60 members). Static misses are retried daily (`STATIC_RETRY_DAYS`).
- Addon v2 keeps only the tooltip lines the sync reads (Equip/Use/Chance on hit, Classes, Unique, weapon Speed; EN + FR), so other addons' text (character names) never reaches the public repo. It runs by itself 20 s after login and also saves AtlasLoot's raid lists (`AtlasLootForeverJournal.RAIDS`/`RAID_LOOT`, `AtlasLootForeverJournalTier1`) as `db.loot`. The sync uses those lists (via `sync/atlasloot.ts` `buildLoot`, shared with the importer) instead of `config/loot-atlasloot.json` when present; `config/loot.json` corrections still apply on top.
- Forever stat types include ratings (`CRIT_RATING`, `HIT_RATING`, `DODGE_RATING`, `PARRY_RATING`, `EXPERTISE_RATING`, `DEFENSE_SKILL_RATING`), `SPELL_POWER`, `EXTRA_ARMOR`.

## Warcraft Logs (spike 18 Dec 2026)
- Forever logs: `https://forever.warcraftlogs.com`, GraphQL `/api/v2/client`, token from `/oauth/token` (client credentials, Basic auth). Secrets `WCL_CLIENT_ID`, `WCL_CLIENT_SECRET`.
- The key must be opted in ("Use New Limits", Web API section of the Forever profile), else every query is 401. Free key: 1000 points/hour.
- Zones 3001 Onyxia (encounter 251084), 3002 Hyjal Summit (3337–3349), 3003 Barrow Deeps (3483–3491). Class/spec slugs as in game, `BeastMastery`; druids have `Feral` and `Guardian`.
- `encounter.characterRankings(className, specName, metric, includeCombatantInfo: true)`: 100 rankings, ~7 points, each with `gear[18]` (`id`, `name`, `quality`, `icon`, `itemLevel`; index 3 shirt, 14 back, 15–17 weapons) and talents. Never store or show player names (API terms); keep only aggregated item counts and credit Warcraft Logs.
- `npm run wcl-spike` / workflow "Warcraft Logs spike" reports into the run's annotations (readable with `gh api .../check-runs/{id}/annotations`).
- `sync/top-gear.ts`: per spec (`wcl` mapping in stat-weights), top 100 rankings with gear on The Wild King (3349) and Umbrinoth (3488), players counted once, per-slot item counts only. Refreshed when older than 22 h, within 60% of the hourly points; cache `data/top-gear.json`, web `web/public/data/top-gear.json` (items worn by >= 5%). Items worn by >= 10% skip the armor-type rule; the logs also give item levels and name-only stubs (`origin: "logs"`).

## Layout
- `sync/` writer (Node): `blizzard.ts` (API), `wcl.ts` (all Warcraft Logs calls), `catalog.ts` (payload → CatalogItem), `upgrades.ts` (pure scoring/BiS, caps, armor-type and shield rules), `specs.ts` (spec choice, talents, caps per character), `index.ts` (orchestration).
- `shared/` types + game rules used by both sides. `web/` Vite + React + Tailwind reader. `config/` officer-editable JSON.
- `config/bis/<spec>.json`: raid BiS lists copied by hand from the Icy Veins WoW Forever guides (IDs, EN names, source + date; read 18 Dec 2026, 11 specs). They decide the BiS (`computeBis`), their items skip the armor-type rule and get name-only stubs (`origin: "guide"`) when no source knows them; the score fills empty slots and specs without a list. `npm run bis-ids` puts their IDs in the addon (`BisIDs.lua`) so the export reads their stats.
- No About page (removed at the owner's request): credits and the Blizzard disclaimer are in the footer.
- `tools/uploader/`: Windows uploader (PowerShell 5.1, no admin) that PUTs `imports/MinuitBisExport.lua` through the Contents API when the export changes (fingerprint = sorted lines without scan times). Scheduled task every 15 min + at logon via `conhost.exe --headless` (no window; VBScript is being retired). Token = fine-grained PAT (Contents write, this repo only), DPAPI-encrypted. It refuses v1 exports, unfinished scans, cut files and any `|x` formatting code. `.ps1` files must stay UTF-8 **with BOM** (PS 5.1 reads BOM-less files as ANSI); `.bat` files CRLF. The workflow zips it with the addon as `dist/MinuitBisUploader.zip`.
- Output: `web/public/data/` (committed by the workflow), cache: `data/catalog.json`, `data/static-misses.json`, `data/top-gear.json`.
- Deploy: `.github/workflows/sync-and-deploy.yml` (every 3 h + manual + on push) → GitHub Pages.

## Code rules
- **All Blizzard HTTP calls go through `sync/blizzard.ts`.** Nowhere else.
- No secret may reach the browser: the frontend only reads generated JSON.
- Secrets: `BLIZZARD_CLIENT_ID`, `BLIZZARD_CLIENT_SECRET` (GitHub Actions secrets / gitignored `.env`).
- Don't scrape the Armory, Wowhead or other sites.
- The guild's maintainers aren't developers: keep config in plain JSON files with comments in the README.

## Commands
- `npm run sync` — full sync (reads `.env` if present).
- `npm run dev` / `npm run build` — website.
- `npm run import-atlasloot -- <addon folder>` — regenerate `config/loot-atlasloot.json`.
- `npm run spike` — API test (TEST_CHAR_NAME/SURNAME env); writes raw JSON + `samples/SUMMARY.md` (gitignored).
- `npm run typecheck` — both sync and web.

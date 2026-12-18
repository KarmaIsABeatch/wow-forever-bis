# CLAUDE.md

Raid parses & consumables website for the **WoW Forever** guild "Minuit" (EU), built from the guild's public Warcraft Logs reports. Officer guide: `README.md`.
It replaced the guild's BiS/gear website on 18 Dec 2026 (old code in git history, last commit `8d9e84e`).
**Privacy:** never commit the owner's character name, email or account details; the repo is public. Never print player names in Actions logs or annotations (spike output is public).
The site is **bilingual EN/FR**: every UI string lives in `i18n/en.json` + `i18n/fr.json` (same keys; `key_one` = singular form, picked by `Intl.PluralRules`). Raid names in FR come from `config/raids.json`; WCL gives English names only.

## Warcraft Logs (spikes 18 Dec 2026)
- Forever logs: `https://forever.warcraftlogs.com`, GraphQL `/api/v2/client`, token from `/oauth/token` (client credentials, Basic auth). Secrets `WCL_CLIENT_ID`, `WCL_CLIENT_SECRET`. All calls go through `sync/wcl.ts` (client) and `sync/logs.ts` (queries).
- The key must be opted in ("Use New Limits", Web API section of the Forever profile), else every query is 401. Free key: 1000 points/hour.
- The WCL host is not reachable from Claude's container: test through the workflow "Warcraft Logs spike" (`scripts/wcl-guild-spike.ts`, mode `guild`, optional follow-up on one report), which writes its findings into the run's annotations (`gh api .../check-runs/{job id}/annotations`).
- Guild: id 838091, server slug `normal` (= ruleset; EU servers pvp, normal, roleplay, roleplay-pvp), Alliance. Only public reports are listed.
- Player names in reports are "First Surname" (space). `keyOf` (fold accents, non-alphanumerics → `-`) gives the Blizzard slug `first-surname`: 20/20 matched the roster.
- Zones 3001 Onyxia (encounter 251084), 3002 Hyjal Summit (3337–3349), 3003 Barrow Deeps (3483–3491).
- `report.rankings` with the default metric ranks everyone on dps: query `playerMetric: dps` and `hps` (aliases) and take healers from hps. Cost ≈ 21 points for 10 fights, 6 for one.
- `combatantinfo` events: `auras` (buffs at pull, with names) and `gear[15]/[16].temporaryEnchant` (oils, stones). 200 events fit in one page.
- Potions: `playerDetails.potionUse` is always 0, so potions = max(casts during the pull, potion aura at the pull), from `table(dataType: Casts, viewBy: Ability)` and filtered cast events (`filterExpression: "ability.id in (...)"`).
- Deaths table entries: `id`, `fight`, `timestamp`, `killingBlow`.
- GraphQL rejects declared variables a query doesn't use (`allEvents` declares only what it passes).
- Character lookup by name fails ("permission to view the claimed characters"): don't use it.
- Never store or show names of players outside the guild (API terms); guild members only, WCL credited in the footer.

## Blizzard API (roster only)
- Token: client credentials at `https://oauth.battle.net/token`, sent as `Authorization: Bearer`. Host `https://eu.api.blizzard.com`, namespace `profile-forever-eu`.
- `/data/wow/guild/minuit/roster` (profile namespace): members `{name}-{surname}` slugs, rank, class, level. Used only for `membersOnly` filtering; if it fails, the sync keeps going with everyone.
- Secrets `BLIZZARD_CLIENT_ID`, `BLIZZARD_CLIENT_SECRET`. **All Blizzard HTTP calls go through `sync/blizzard.ts`.**

## How the sync works (`sync/index.ts`)
1. Roster (optional) → guild id → zones (cached `data/zones.json`) → report list since `config/guild.json` `since` / `keepWeeks`.
2. Each report is cached in `data/reports/<code>.json` (fights, ranks, auras, weapon enchants, ilvl, casts, deaths per actor). Refetched when new or changed (end, revision, cast ids), within the points budget (reserve 120, ~110 per report); the rest waits for the next run. Rankings of reports < 7 days old are re-read if older than 20 h. Reports deleted on WCL or out of the window are pruned.
3. `sync/build.ts` (pure) turns the cache into `web/public/data/summary.json`, `meta.json`, `nights/<code>.json`, `raiders/<key>.json`.
- Consumables (`sync/consumables.ts`, `config/consumables.json`): classified by spell id, then name regex; keys `s<spell id>` / `w<enchant id>`. Required: flask or elixir, food, weapon. Pulls count from 20 s, wipes included. Ignore 1243969 (XP food buff).
- Raid weeks start Wednesday 05:00 UTC (`shared/weeks.ts`, used by both sides).
- `npm run rebuild` (`--offline`) rebuilds from the cache without API calls.

## Layout
- `sync/` writer (Node + tsx): `wcl.ts`, `logs.ts`, `consumables.ts`, `build.ts`, `blizzard.ts`, `index.ts`.
- `shared/` types and `weeks.ts`. `web/` Vite + React + Tailwind reader (hash router: `#/`, `#/parses`, `#/consumables`, `#/nights`, `#/nights/<code>`, `#/raider/<key>`). `config/` officer-editable JSON (`guild.json`, `consumables.json`, `raids.json`).
- Charts follow the dataviz rules: one axis, quiet dots for kills, moonwell line for weekly averages, tooltips plus a table of every value. Parse colours are Warcraft Logs' tiers (`web/src/lib.ts`).
- Deploy: `.github/workflows/sync-and-deploy.yml` (every 3 h + manual + on push): sync, commit `data/` and `web/public/data/`, build; Pages deploy only from `main`.

## Code rules
- No secret may reach the browser: the frontend only reads generated JSON.
- Don't scrape the Armory, Warcraft Logs pages, Wowhead or other sites: APIs only.
- The guild's maintainers aren't developers: keep config in plain JSON files with a `_help` line, explained in the README.

## Commands
- `npm run sync` — full sync (reads `.env` if present).
- `npm run rebuild` — site data from the cache, offline.
- `npm run dev` / `npm run build` — website.
- `npm run wcl-guild-spike` — WCL API test (env `WCL_GUILD_URL`, optional `WCL_FOLLOWUP=1` + `WCL_REPORT`).
- `npm run typecheck` — both sync and web.

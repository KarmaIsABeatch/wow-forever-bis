# CLAUDE.md

Gear & best-in-slot website for the **WoW Forever** guild "Minuit" (EU, Alliance). Officer guide: `README.md`. Design and its reasons: `docs/superpowers/specs/2026-12-22-bis-site-redesign-design.md`.
**Privacy:** never commit the owner's character name, email or account details; the repo is public. Never print player names in Actions logs or annotations.
The site is **bilingual EN/FR**: every UI string lives in `i18n/en.json` + `i18n/fr.json` (same keys; `key_one` = singular, picked by `Intl.PluralRules`; French says "tu"). `tests/i18n.test.ts` fails on a missing or unused text. Boss names exist in English only.

## History
- First BiS site until 18 Dec 2026 (`8d9e84e`). Parse site (raid parses, consumables) 18–22 Dec: online version `623d8c4`, unfinished redesign `46f027d`. This second BiS site since 22 Dec, at the owner's request.
- The owner's wishes: all level 60 members are raiders; BiS = the recommended site's list (Icy Veins), never an armor type rule on top of it; no About page; nothing to do by hand; free hosting; EN + FR.

## Blizzard API (Forever isn't documented; tested Dec 2026)
- No realms: characters are `{name}-{surname}` (lowercase, accents kept, URL-encoded), unique per region. Profiles have `surname` + `ruleset`, no `active_spec`.
- Token: client credentials at `https://oauth.battle.net/token`, sent as `Authorization: Bearer`. Host `https://eu.api.blizzard.com`; namespaces `profile-forever-eu`, `static-forever-eu`.
- Omit `locale` to get every locale in one response: that is how we get EN + FR in one call.
- Character: `/profile/wow/character/{slug}` + `/equipment`, `/specializations`, `/character-media`. Guild roster: `/data/wow/guild/minuit/roster` in the **profile** namespace (rank 0–9, class id, level, slug).
- `/equipment` has stats, armor, weapon dps, enchants, Equip:/Use: text, all locales, but **no item level** (the static item gives it when it exists), and **never the spell power of melee weapons and staves** (nor does the static item): only the in-game export has it. `completeWorn` takes it from there, else marks the item `spellPowerUnknown`: its gains are null, never 0.
- The roster's `character.id` is the profile's id: raiders are recognised by it, names change.
- `/data/wow/item/{id}` (static) misses about half of the items and every new raid item (278xxx–281xxx). **A 404 must never break the sync**; misses are retried daily (`data/static-misses.json`). Item media works for most.
- `journal-instance/index` is empty: boss loot comes from AtlasLoot.
- Characters appear from level 10 and change after logout; some EU characters 404 (we keep their last known gear, `stale`).
- Limits: 36,000 req/h, 100 req/s. We throttle to 25/s and retry 429/5xx.

## Warcraft Logs (top players' gear only)
- `https://forever.warcraftlogs.com`, GraphQL `/api/v2/client`, token `/oauth/token` (client credentials, Basic auth). The key must be opted in ("Use New Limits"), else 401. 1000 points/hour.
- The host isn't reachable from Claude's container: test through the workflow "Warcraft Logs spike", which writes into the run's annotations (`gh api .../check-runs/{id}/annotations`).
- `encounter.characterRankings(className, specName, metric, includeCombatantInfo: true)`: 100 rankings, ~7 points, each with `gear[18]` (index 3 shirt, 14 back, 15–17 weapons). The Wild King 3349, Umbrinoth 3488. Druids: `Feral` and `Guardian`.
- `sync/top-gear.ts`: per spec, items counted once per player; refreshed when older than 22 h within 60% of the hourly points. **Never store or show names of players outside the guild** (API terms); Warcraft Logs is credited in the footer.
- What the parse site knew about reports, rankings and consumables is in the CLAUDE.md of `623d8c4`.

## How it works
1. `sync/fetch.ts`: roster → each raider's equipment, talents, portrait and full-length picture (`main-raw`) → `data/raiders.json` (what Blizzard answered), items into `data/catalog.json`. `sync/index.ts` orders the steps; `--offline` skips every API.
2. `sync/build.ts` `buildSite()` is **pure**: caches + config in, site files out, `notes` for the officers (by character id, never by name; shown as "To check" warnings on the run). `sync/upgrades.ts` scores (BiS, gains, caps, who can wear what), `sync/specs.ts` picks the spec (with dual specialization, which 44 of 53 raiders have: the active setup, unless the gear is clearly made for the other one, `chooseSetup`), `sync/history.ts` remembers when an item was first seen (news).
3. Output in `web/public/data/`: `roster`, `characters/<id>`, `items`, `loot` (boss → items), `demand` (item → who wants it in order, who wears it), `bis`, `top-gear`, `news`, `meta`.
- **BiS** = `config/bis/<spec>.json` (28 specs, copied from Icy Veins with date and link; re-read every day by a scheduled Claude task that follows `docs/bis-refresh.md`); our score only fills open slots. **Gain** = score difference over the score of the whole gear, in %. Order for an item: BiS first, then gain; when stats aren't known, the lowest item level worn in the slot.
- A gain that can't be told is **null, never 0** (unknown stats, unknown spell power, gear of another spec than the talents: `otherSpecGear`). Those raiders come after the known gains, lowest worn item level first, and only if the drop may help them (`mayHelp`). A boss's drops with unknown stats have their own group (`sortLoot`).
- A worn BiS piece is never replaced (`keep`): only the other ring, trinket or hand can change.
- Items on a guide's list, or worn by 10% of a spec's top players, are wearable whatever the armor or weapon type tables in `shared/gamedata.ts` say. Otherwise plate wearers get plate, and so on, and the stats decide (`madeForSpec`): spell bonuses go to the specs that count them, strength and agility to fighters.
- Boss loot = AtlasLoot (from the in-game export when it has it, else `config/loot-atlasloot.json`) + `config/loot.json` (corrections and additions from Icy Veins' boss guides). Tier tokens: `tokens`.
- Item facts, best first: worn gear (EN + FR), in-game export (`imports/MinuitBisExport.lua` ← `addon/`, sent by `tools/uploader/`), static API, then name-only stubs from guides and logs (`statsUnknown`).
- `tools/uploader/`: PowerShell 5.1, no admin, scheduled task through `conhost.exe --headless`. `.ps1` files stay UTF-8 **with BOM**, `.bat` files CRLF. The workflow zips it with the addon (`dist/MinuitBisUploader.zip`).
- A roster with fewer than half of our known raiders is refused (Blizzard sometimes sends part of a guild); so is an empty one. JSON files are read through `sync/json.ts`, whose errors give the file and line but never quote it (names).
- Deploy: `.github/workflows/sync-and-deploy.yml` (every 3 h, manual, on push). Pages deploy from `main` only; run on a branch, it refreshes that branch's data. `check.yml` checks each pull request; run by hand with an address, it checks the live site.

## The site (`web/`, Vite + React + Tailwind v4)
- Hash router (`web/src/router.ts`): `#/`, `#/raiders`, `#/character/<id>`, `#/loot[/<raid>[/<boss>]]`, `#/item/<id>`, `#/bis[/<spec>]`. State that matters is in the address (`?slot=`, `?role=`, `?list=`); old links must keep working, unknown ones get a clear message.
- `web/src/site.tsx` loads the shared files once; `web/src/ui/` has the pieces used everywhere; what can be computed is in `shared/` with tests (`demand`, `lists`, `compare`, `search`, `raid`).
- Look: World of Warcraft: Forever as its own interface has looked since 2004 (the owner's wish: closer to the game, no "Minuit" theme). One page is one window: `.window` (bronze frame, `art/frame.svg`), `TitleBar` with a round `medallion` on the corner, `well` for a recess, `parchment` for a quest. Behind the windows, `.world`: Mount Hyjal, painted by `scripts/paint.cjs`. **Never a logo, picture or texture made by Blizzard**, apart from the icons and portraits its API gives.
- Red buttons and gold titles as in the game. The gold star (`Star`, `BisMark`) means **best in slot** and nothing else. `XpBar` = the way to a full BiS set, `Meter` = BiS pieces per boss (a damage meter), raid frames on the home page (`shared/raid.ts`; the bar is the item level between the guild's lowest and highest).
- Colours are tokens in `styles.css`, mirrored in `shared/colors.ts` (a test keeps them equal and readable). Items are square with their quality colour, raiders round with their class colour. The site is called "Forever BiS" (`SITE`), the guild stands under it as over a character's head: `<Minuit>`.
- We only see what people wear: write "worn", never "owned". No all-caps labels, no middle dots, no arrows in texts.
- 44 px touch targets on phones (class `tap` widens what answers a finger; `check-pages` measures every link), nothing by hover only, no sideways scroll at 360 px, contrast 4.5:1.

## Code rules
- **All Blizzard HTTP calls go through `sync/blizzard.ts`, all Warcraft Logs calls through `sync/wcl.ts`.** Nowhere else.
- No secret may reach the browser: the site only reads generated JSON. Secrets: `BLIZZARD_CLIENT_ID`, `BLIZZARD_CLIENT_SECRET`, `WCL_CLIENT_ID`, `WCL_CLIENT_SECRET`.
- The sync uses APIs only: no scraping of the Armory, Warcraft Logs pages, Wowhead, Icy Veins or others.
- The guild's maintainers aren't developers: config stays in plain JSON with a `_help` line, explained in the README.
- Test data is made up (`tests/fixtures.ts`): never real players.

## Commands
- `npm run sync`: everything from the APIs (reads `.env` if present). `npm run rebuild`: the site's data from the caches, offline.
- `npm test`, `npm run typecheck`, `npm run build`, `npm run dev`.
- `npm run check-pages`: every page in a real browser at 360/768/1280 px in both languages, on `npx vite preview --port 4173` (`ONLY=loot,item` for some routes).
- `node scripts/paint.cjs`: paints the site's own pictures again (`web/src/art/`).
- `npm run import-atlasloot -- <addon folder>`, `npm run bis-ids`, `npm run spike` (Blizzard API test, `TEST_CHAR_NAME`/`TEST_CHAR_SURNAME`), `npm run wcl-spike`.

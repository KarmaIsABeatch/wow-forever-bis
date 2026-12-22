# Project brief (as written by the guild, 18 Dec 2026)

> **Update from the guild:** "I would like to have the site in English and in French."
> The site ships bilingual from day one (EN/FR switch). This overrides the "Site language" line below.

# Project: raid gear & BiS website for our World of Warcraft: Forever guild

## Fill in first (ask me if anything is missing)
- Guild name (exactly as in game): [GUILD NAME]
- Region: EU
- Test character: (removed for privacy; pass any character name to `npm run spike`, on your own computer)
- Who counts as a raider: [guild rank numbers, e.g. 0–4 (the API usually gives numbers, not rank names) OR a list of characters]
- Raids we run: [Barrow Deeps (10) / Hyjal Summit (20) / Onyxia's Lair (40)]
- Site language: [French] (keep all UI text in one file so we can add English later)
- Budget: free hosting only. I'm not a developer, so tell me exactly what to click/do.

## Goal
A public website (anyone with the link can see it) for our raid team that:
1. Pulls each raider's equipped gear from Blizzard's official API (the data behind the Armory).
2. For each raider, proposes a BiS list and a ranked wishlist of the best upgrades compared to what they wear now.
3. For every raid boss and item, shows which raiders gain the most from it (to help us give out loot).
4. Refreshes itself a few times a day.

## WoW Forever + API facts (Dec 2026, tested by the community, not official, so check them live)
- WoW Forever (launched Nov 2026) is a separate "Classic+" game with a level cap of 60. It has no realms: characters are identified by first name + surname, unique per region, and "rulesets" replace realms.
- The first raids opened 9 Dec 2026: Barrow Deeps (10), Hyjal Summit (20), Onyxia's Lair (40). Many items are new or changed, so Classic Era item data and BiS lists don't apply.
- Blizzard hasn't documented Forever in its API, but this works:
  - OAuth client-credentials token from https://oauth.battle.net/token, sent as an `Authorization: Bearer` header (tokens in the query string are rejected).
  - Host https://eu.api.blizzard.com; namespaces `profile-forever-eu`, `dynamic-forever-eu`, `static-forever-eu`. Use `locale=fr_FR` (match the site language).
  - Character: `/profile/wow/character/{name}-{surname}` (lowercase, accents kept, URL-encoded) plus `/equipment`, `/specializations`, `/character-media`, `/encounters`. Profiles have `surname` and `ruleset` instead of `realm`, and no `active_spec`.
  - Guild: `/data/wow/guild/{guild-slug}` and `/roster` (profile namespace). The guild slug format is undocumented, so try reading it from a member's profile (`guild` → `key.href`).
- Gotchas:
  - A character shows up only from level 10 and after logging out. Gear updates after logout.
  - Character calls have returned 404 for some EU characters.
  - `/data/wow/item/{id}` (static-forever) is missing about half of all items, even when `/equipment` returns their name and stats. Use the equipment payload as the main source of item stats. A 404 must never break the sync.
  - Rate limits: 36,000 requests/hour, 100/second. Throttle, and retry 429s with backoff.
- An open-source TypeScript client supports Forever (`@pinta365/blizzard-api` on JSR, `@pinta365/blizzard_api` on npm). Compare it with a thin fetch wrapper. Either way, keep all API code in one module, because endpoints may change.

## Architecture (free)
- GitHub repo, TypeScript everywhere.
- A `sync` script (Node), run by GitHub Actions every ~3 hours and from a manual "Run workflow" button. It does: token → roster → each raider's profile, equipment and specializations → item catalog → upgrade calculation → static JSON files. Store a "last updated" time per character. On errors, keep the last good data and mark it stale.
- A static frontend (Vite + React + Tailwind, or Astro if simpler) that only reads those JSON files. No secret ever reaches the browser.
- Free deploy on Cloudflare Pages or GitHub Pages. Custom domain later.
- `BLIZZARD_CLIENT_ID` / `BLIZZARD_CLIENT_SECRET` stored as GitHub Actions secrets and in a gitignored `.env`.

## Item data
Keep a local catalog with: id, name, slot, item level, quality, armor/weapon type, class restrictions, stats (check whether some bonuses only appear as "Equip:" text), weapon DPS, set, and source (raid/boss/dungeon/crafted/reputation). Fill it from:
1. every raider's equipment (free stats for each equipped item);
2. `static-forever-eu` item calls when they answer (cache the results);
3. boss loot tables. First test whether `/data/wow/journal-instance/...` and `/data/wow/journal-encounter/{id}` work in `static-forever-eu`. If not, look for an openly licensed dataset and ask me before using it. Last resort: a simple file that officers fill in (raid → boss → item IDs, plus stats for items the API lacks).
Don't scrape the Armory site, Wowhead or any other site unless its terms allow it. Wowhead's official tooltip script is fine for hover tooltips if `wowhead.com/forever/item=ID` links work. If they don't, build our own tooltip from the catalog.

## Upgrade / BiS logic
- Class + spec per raider: guess the spec from talent points (`/specializations`), with a manual override in config.
- Stat weights per spec go in an editable file. Start with provisional values based on public stat priorities, label them as provisional, and show them on the site.
- Item score = Σ(stat × weight), plus a weapon DPS term where relevant, plus an optional manual bonus per item (procs, on-use effects, set bonuses).
- Upgrade value = score(candidate) − score(what's equipped in that slot).
  - Rings/trinkets: compare to the weaker of the two.
  - Weapons: compare 2H vs main-hand + off-hand.
  - Respect armor type, class restrictions and unique-equipped.
  - Map tier tokens to each class's piece.
- Optional curated BiS list per spec (ranked item IDs per slot, in an editable file). When a list exists, it sets the order and the score fills the gaps.
- Per raider: proposed BiS per slot, a ranked wishlist (filter by raid, boss, dungeons, crafted, reputation) and a "BiS completion %".
- Per item: raiders ranked by upgrade value, with a BiS flag.

## Pages (MVP)
1. Roster: class/spec, average item level, BiS completion %, top 3 upgrades, last updated.
2. Character: equipped gear vs proposed BiS, side by side per slot, plus the wishlist.
3. Loot: raid → boss → items → who benefits most (what our loot master opens during raids).
4. About: how scores work, stat weights per spec, data freshness, "fan site, not affiliated with Blizzard". *(Removed 18 Dec 2026 at the owner's request: credits and the disclaimer are in the footer.)*
Dark WoW-style theme, item quality colours, icons, works on phones.

## Phase 2 (ask me before starting)
- Login so raiders can confirm their spec, hide items they don't want and mark items received, and so officers can lock priorities. Options: Battle.net login (the account API lists a user's Forever characters, which proves who owns them) or Discord login. Storage in Cloudflare D1 or Supabase.
- Wishlist export (CSV/JSON), ideally in a format in-game loot-council addons can import.
- Raid progress per raider from `/encounters`.

## How to work
1. Ask me your questions first (short list), then propose a plan and folder structure before writing code.
2. Start with a spike: a script that gets a token and fetches the test character's profile, equipment and specializations, then the guild roster. Save the raw JSON in `samples/` and tell me which fields exist (item level? stats? enchants?). Change the design to fit what the API really returns.
3. Build the MVP, deploy it, then improve it in small commits.
4. Write a README for non-developers covering: creating the Blizzard API client, adding secrets, editing config / stat weights / BiS lists, deploying, and forcing a refresh.
5. Save this brief as `docs/BRIEF.md` and keep the key API facts in `CLAUDE.md`.

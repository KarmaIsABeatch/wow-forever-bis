# BiS site, second edition: design

22 December 2026. The owner asked to stop the parse work and redo the guild's first website (gear and
best-in-slot) from the ground up, with full freedom on the design. This document is what the plan and the
review argue from.

## Why

The guild "Minuit" (WoW Forever, EU, Alliance) raids Hyjal Summit, Barrow Deeps and Onyxia. Three kinds of
visitors, all from the guild, half of them on a phone during the raid:

1. **A raider**: what should I wear, where does it drop, what is my next step?
2. **An officer giving loot**: this just dropped, who gets the most out of it?
3. **Anyone curious**: how is the guild doing, what is new, what is the best gear for my spec?

The first site answered 1 and 2 but in wide tables: 13 bosses on one endless page, search inside one raid
only, 253 of 764 missing BiS pieces without "where does it drop", heavy scrolling on phones, and only 11 of
28 specs had a real BiS list.

## Goals

- Every spec has a BiS list from Icy Veins, and every BiS piece says where it comes from.
- A question is answered in one screen and at most two taps, on a phone as on a computer.
- The site keeps itself up to date (every 3 hours) with no manual step.
- French and English, all level-60 members count as raiders.
- A look that belongs to this guild and no other.

## Not goals

Parses and consumables (kept in git history), accounts or a login, loot history written by hand, an About
page, simulations (the stat weights are a guide, not a sim).

A failure even if it works: plate wearers told to wear leather when no guide says so; a player's name in a
log; any detail about the owner in the repository.

## Approaches considered

- **Restyle the first site.** Fast, but its pages are the problem, not its colours.
- **Keep the proven sync, restructure what it writes, build every page anew.** The Blizzard and Warcraft Logs
  calls have worked in production; the pages get data shaped for their questions. *Chosen.*
- **Start from zero, sync included.** Throws away working API code we cannot test from here. No gain.

## The look

Midnight over Hyjal. The guild is called Minuit and its raids are night elf ruins, so the site is a night
sky: deep indigo, moonlight for text, moonwell teal for what you can act on, and one warm colour, the moon,
kept for one meaning: **best in slot**.

- **Colour**: night `#0c1024`, panel `#141a36`, panel-2 `#1c2349`, rule `#2a3160`, moonlight `#e6eaf7`, haze
  `#a3abcf`, moonwell `#74dccd`, moon `#f3e8c2`. Item names keep the game's quality colours and raiders their
  class colours (lightened where they fall under 4.5:1).
- **Type**: the guild's name in Grenze Gotisch, headings in Grenze (its roman sibling: blackletter bones, easy
  to read), everything else in Fira Sans with tabular figures.
- **The one bold thing**: the home page opens on the guild's sky. Each raider is a star in their class's
  column; the better the gear, the higher the star; the more BiS pieces, the bigger. Beside it a moon that fills as the
  guild completes its BiS. It is a chart first: labelled axis, names on hover or tap, link to the raider.
- Around it, quiet: no boxes inside boxes, no all-caps labels, no decorative motion. Icons in the game's
  square frames, tooltips like the game's. Rows on the night itself, panels only for what floats or is selected.

## Pages

Menu: Home, Raiders, Loot, BiS lists, plus search. A side menu from 1024 px, a bottom bar below. Every state
that matters is in the address, so links can be pasted in Discord and Back works. Old links
(`#/character/<id>`, `#/loot/<raid>`) keep working; unknown ones show the home page.

**Search** (every page, `/` on a keyboard): raiders, items, bosses and specs, accents ignored, in either
language.

**Home** `#/`: the sky and the moon; "my character" (chosen once, kept in this browser only) with the next
pieces to get; bosses that give us the most BiS; most wanted items; latest gear seen on raiders.

**Raiders** `#/raiders`: everyone with spec, item level, BiS pieces worn, next upgrades; filter by role and
class, sort, find by name.

**Character** `#/character/<id>`: who, spec, item level, hit/expertise/defense against their caps, BiS count as a
moon. The gear as in the game, two columns of slots; choosing a slot shows what is worn, the BiS piece and
where it drops, other upgrades and what top players wear there. Bosses worth the trip for this raider. All upgrades,
in or out of raids. "This is me" button.

**Loot** `#/loot`: every boss in raid order with how many BiS pieces it holds for us.
`#/loot/<raid>/<boss>`: its items and, for each, who should get it: BiS first, then the biggest gain.

**Item** `#/item/<id>`: the game tooltip, where it comes from, everyone who wants it in order, who already wears it,
the specs that list it, the share of top players wearing it. Tier tokens show each class's pieces.

**BiS lists** `#/bis`: all classes and specs. `#/bis/<spec>`: the list slot by slot with sources, other lists
from the same guide (e.g. threat and survivability for tanks), how many of our raiders of that spec have each piece,
top players' share, link and date of the guide.

## Numbers

- **BiS**: the spec's Icy Veins raid list. Slots it leaves open are filled by our score.
- **Gain**: how much better a raider's whole gear gets with the item, in percent: the score difference (stats ×
  the spec's weights, caps counted) over the score of everything they wear. Percent, because points of two
  specs cannot be compared and officers compare across specs.
- Order for an item: people whose list has it and who do not wear it yet, then gain.
- **Unknown stats** (new items nobody wears yet) are said in words, never shown as zero.
- **New gear**: the first time the sync sees an epic or BiS piece on a raider. What was there on the first day is not news.
- We only see what people wear, so the site says "worn", not "owned".

## Data

- The sync writes one small file per question: roster, one file per character, items, loot (bosses → items),
  demand (item → who wants it, who wears it), BiS lists, top gear, news, meta.
- What Blizzard answered about each raider is cached (`data/raiders.json`), so lists or weights can be changed and the
  site rebuilt without the API, and a raider the API misses today is still ranked with their last known gear.
- Boss loot: AtlasLoot's lists, corrected and completed from Icy Veins' boss guides in `config/loot.json`.
- A test reads the config: each spec has a list, each slot is filled, each BiS item has a name and a source.

## Constraints

- Free static hosting (GitHub Pages), no secret in the browser, APIs only, no scraping by the sync.
- The repository is public: nothing about the owner; no player name in logs; test data is made up.
- Guild members only on the site; top players are only counted, never named. Icy Veins, Warcraft Logs and
  AtlasLoot are credited.
- Text contrast 4.5:1 or more, touch targets 44 px, keyboard use, reduced motion, no sideways scroll at 375 px.
- Officers are not developers: settings stay in plain JSON with a `_help` line, explained in the README.

## Left to the builder

Component split, exact spacing, wording, and how the sync is divided into files.

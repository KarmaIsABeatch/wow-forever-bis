# Parse site redesign — design (short)

Date: 22 Dec 2026. Approved by the guild's owner in the project thread ("as u wish you are the boss"),
on the design below as proposed. Sizes and visual details marked *builder's call* were not discussed.

## Intent
The parse site (Warcraft Logs → parses, consumables, deaths, attendance) works but reads like a
spreadsheet. The owner wants it redone so it is clearly better, using the superpowers workflow and the
UI UX Pro Max design skill. It was taken offline only to test other things, not because of a problem
with its content. Readers: the raiders and officers of Minuit, on a computer after raid or on a phone.

## Goals
- Read like a **raid recap**: the last night at a glance first, details one click away.
- Same data as today (no new API calls or sources); every number on the old site is still reachable.
- Faster to scan on a phone; bilingual FR/EN as before.

## Non-goals
- No change to what the sync reads from Warcraft Logs or Blizzard (`sync/` stays as is, except small
  additions to the generated JSON if a page needs a derived number).
- No logins, accounts or private areas. No gear/BiS.

## Anti-goals (a failure even if it works)
- Flashier but slower or harder to read than the current tables (no 3D, no heavy animation, no
  background videos; the design skill's "3D & hyperrealism" gaming style is rejected for that reason).
- Colour as the only carrier of meaning (parse numbers stay visible; legends and tables stay).
- Losing French, or text that only exists in one language.

## Constraints
- Static site built from the generated JSON (`web/public/data/`), React 19 + Tailwind v4 + Vite, hash
  routes, i18n in `i18n/en.json` / `i18n/fr.json`. No secret reaches the browser.
- Fonts self-hosted (Fontsource), no third-party requests: the footer promises no tracking.
- Accessibility: text contrast ≥ 4.5:1, visible keyboard focus, touch targets ≥ 44 px on phone,
  `prefers-reduced-motion` respected, no horizontal page scroll at 375 px.
- Hosting: the repo is private, so GitHub Pages (free plan) can't serve it. Going back online needs
  the owner to make the repo public again (same link), then the sync workflow re-enabled.

## Approaches (how to build it)
1. **Restyle in place** (picked, builder's call: the owner handed over the how). Keep the app, data
   files, router, i18n and sync; replace the shell, components and pages. Cheapest, keeps every
   working part, no migration risk.
2. Same stack plus a component kit (shadcn/ui on Radix). Polished primitives, but adds dependencies
   for little gain: our tables, heatmap and charts are custom anyway.
3. New framework (Next.js or Astro). No benefit for a static JSON-fed site; a rewrite of everything,
   including what works.

## The design (as approved)
- **Home: last raid night at a glance.** Bosses killed and wipes, length, average parse, consumables,
  deaths; the night's best parses; the most improved raiders (week over week); a short **"to fix"**
  list: who was missing flask/elixir, food or weapon oil on pulls, and who died first most often.
  Links to that night's page.
- **Raiders:** a grid of cards, one per raider: class colour, spec, best and median parse, trend
  arrow, consumables bar. A card opens the raider page. A sortable table view is one click away.
  Filters for raid and role stay.
- **Bosses:** one grid of every raider against every boss, coloured like Warcraft Logs (best, median
  or last), as the "Parses" page does today.
- **Consumables** page and **Raid nights** list stay, restyled.
- **Raid night and raider pages:** cleaner, big numbers first, one chart, details folded away.
- **Look:** dark "midnight" theme kept; sharper gaming-style headings; numbers easy to scan
  (tabular figures); class colours for names; Warcraft Logs colours for parses. Menu on the side on
  a computer, at the bottom on a phone (5 items: Home, Raiders, Bosses, Consumables, Raid nights).
  FR/EN switch stays.

## Left to the builder
- Exact palette, type scale and spacing, from the design skill's dark dashboard direction:
  Chakra Petch for headings (gaming feel, French accents supported) and Fira Sans for text and
  numbers, both from Fontsource; one accent colour; WCL parse tiers and class colours unchanged.
- How "most improved" and "to fix" are ranked and capped (e.g. top 3–5), and their empty states.
- Route names (`#/bosses` with `#/parses` kept as an alias; `#/raiders`).
- Whether the README needs updated screenshots or wording.

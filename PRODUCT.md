# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users
The owner and their playgroup: a handful of friends who play Magic: The Gathering together. They log a game right after it ends, usually on a phone at the table, and review decks later, often on a desktop.

## Product Purpose
MTG Tracker records how each deck performs and which cards are pulling their weight. Each logged game carries the deck, result and opponents. It can also carry optional per-card verdicts (Good / Bad / Replace) and a note for each card. The deck page totals the verdicts across games so a player can see which cards keep letting them down.

The product succeeds when a player knows what to cut from a deck, and why, because the answer comes from their own real games rather than from memory.

## Positioning
Deck sites like Moxfield and Archidekt store decklists. This site keeps a game-by-game record of how each card actually performed in a specific player's deck, against their own playgroup. Its main question is "which cards underperform?" Win records give that answer context.

## Operating Context
- Logging happens right after a game at the table: pick a deck, set the result and opponents, then optionally rate cards and add notes. Ratings can be edited later.
- Reviewing happens away from the table: the deck page shows per-card tallies, notes game by game, and a "Needs replacing" list.
- Card data and images come from Scryfall and are stored as snapshots on deck cards. Decklists can be imported from Moxfield/Archidekt text and exported.
- Social features: mutual friends, profiles with friend comments, members-only playgroups with group standings, and per-deck visibility (public / friends / private). Card ratings are visible only to the deck's owner.

## Capabilities and Constraints
- Stack: Express 4, Mongoose 9, express-handlebars. Pages are rendered on the server with little client JS and no front-end framework. New runtime dependencies need a reason. Deployed on Vercel.
- Existing features: deck CRUD with Scryfall card search, commander and partner commanders, a "Considering" board, proxies, custom tags, deck sorting, match history with filters and CSV export, game detail pages with card ratings, playgroups, friends and profiles, and an owner-only deck helper powered by Claude.
- Removed in the 2026-12-08 revamp, and not to come back: global leaderboards, deck browsing and tracking, card-breakdown charts, the marketing landing page. `/` redirects to the dashboard or the login page.
- Workflow: feature branches come off `origin/development`, and PRs target `development`.

## Brand Commitments
- Name: MTG Tracker.
- Every site footer keeps the line "Unofficial fan tool. Not affiliated with or endorsed by Wizards of the Coast."
- Card images come only from Scryfall. No other Wizards of the Coast art or trademarks are used as branding.

## Evidence on Hand
- Real data comes from the playgroup's own logged games and decks.
- There are no testimonials, user counts or public metrics. None should be made up.

## Product Principles
1. **Keep it decluttered.** Each surface serves deck performance or card verdicts. Adding charts, widgets or sections is a failure even when they work.
2. **Logging is fast and phone-first.** Logging a game takes seconds one-handed. Card ratings are optional and never required for every card.
3. **History outlives the decklist.** Ratings keep a snapshot of the card name, so cutting a card never erases what was learned about it.
4. **Private by default.** A player's ratings and private decks are never visible to anyone else.

## Accessibility & Inclusion
No requirement beyond sound web basics has been set. Because of phone use at the table, touch targets must be comfortable and the site must stay readable in mixed lighting.

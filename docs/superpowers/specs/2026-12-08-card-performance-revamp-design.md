# Card Performance Revamp — Design

Date: 2026-12-08
Status: draft, awaiting approval

## Intent

The site feels cluttered. Strip it down to one job: **tracking how each deck
performs, and which cards are pulling their weight.** Every logged game can carry
per-card verdicts — Good / Bad / Replace — plus a free-text note per card, so the
deck page can answer "which cards keep letting me down?"

Friends use the site too. Accounts stay; every deck and game is private to its owner.

## Goals

- Log a game fast (deck, result, opponents) — unchanged from today.
- On a game's own page, see the deck's full card list and, for any cards the user
  chooses, set a rating (Good / Bad / Replace) and/or write a note. All optional,
  editable later.
- Deck page shows, per card, the tally across all games ("Cultivate: 1 good · 4 bad
  · 2 replace") and the notes game by game, plus a "Needs replacing" list at the top.

## Non-goals

- Rating every card every game (no forced completeness).
- Cross-user or cross-deck card analytics.
- Any social/discovery features.

## Anti-goals (failure even if it works)

- Re-adding clutter: no new charts, widgets, or sections beyond the above.
- Ratings tied to the deck's current card list such that cutting a card loses its history.
- Anyone seeing another user's decks or games.

## Constraints

- Existing stack: Express 4, express-handlebars, Mongoose 9, session auth, Scryfall
  snapshots on deck cards, `node --test` suite. No new dependencies.
- Branch off `development`; PR targets `development`.
- Uncommitted commander-image work (`commanderImageUrl`, `getCardByName`) on
  `development` is kept and committed first.

## Approaches considered

- **A. Ratings embedded in each GameRecord (chosen).** `cardNotes: [{scryfallId,
  name, rating, note}]`, only rated/annotated cards stored. Deleting a game removes
  its ratings; name snapshot keeps history for cards later cut from the deck. Deck
  page aggregates over that deck's games.
- B. Separate CardRating collection. Same result, more moving parts, needs cascade
  delete; only pays off for cross-deck/cross-user queries nobody asked for.
- C. Ratings on the deck's card entries. Removing a card loses history; deleting a
  game orphans ratings. Rejected.

User picked A.

## Cuts (user-approved)

Delete outright (git history keeps them):

- Leaderboards: `routes/leaderboards.js`, `lib/leaderboards.js`, `views/leaderboard*`,
  `views/deckLeaderboard*`, their tests, nav links.
- Deck browser + tracking: `GET /decks` list, `POST /decks/:id/track|untrack`,
  `views/deckBrowse`, dashboard "Tracked Decks" section, `User.trackedDecks` schema
  field (existing data left in the DB, just unread), `test/deckTracking.test.js`.
- Card breakdown: `lib/cardInsights.js`, its test, the "Card breakdown" section.
- Landing page: `views/home.handlebars` and its CSS. `/` redirects to `/dashboard`
  when logged in, `/login` otherwise.

## Design

### Data

`GameRecord` gains:

```js
cardNotes: [{
  scryfallId: { type: String, required: true },
  name:       { type: String, required: true },   // snapshot
  rating:     { type: String, enum: ['good', 'bad', 'replace'] }, // optional
  note:       { type: String, trim: true, maxlength: 500 },        // optional
}]  // _id: false, default []
```

`CARD_RATINGS = ['good', 'bad', 'replace']` exported from the model. An entry
exists only if it has a rating or a non-empty note. One entry per card per game
(not per copy).

### Privacy

`GET /decks/:id` becomes owner-only (404 for anyone else) — today any logged-in
user can view any deck.

### Routes

- `GET /game-records/:id` — **new game page** (owner-only). Header: deck, result,
  date, opponents, Edit/Delete links. Body: one form listing every card currently in
  the deck, plus any card rated on this game that has since been cut (shown with its
  snapshot name, marked "no longer in deck"). Each row: card name, three rating
  radio buttons plus "none", a note text input. One "Save ratings" button.
- `POST /game-records/:id/cards` — replaces the game's `cardNotes` with the
  submitted set. Fields: `cards[<scryfallId>][rating]`, `cards[<scryfallId>][note]`.
  Server rules: only accept scryfallIds that are in the deck now or already in this
  game's `cardNotes` (name comes from the server side, never the form); drop invalid
  ratings; drop rows with no rating and empty note; truncate notes to 500. Redirect
  back to the game page.
- `POST /game-records` (quick log) — now redirects to the new game's page so the
  user can rate straight away.
- `PUT /game-records/:id` — if the deck changes, clear `cardNotes` (they belong to
  the old deck's cards).
- Match history rows link to the game page.

### Deck page (`GET /decks/:id`)

Top to bottom:

1. Header (name, format, commander image) + Manage Cards.
2. Record: W–L–D and win rate (existing `getDeckStats`).
3. **Needs replacing**: cards with ≥1 "replace" vote, sorted by replace count desc,
   then bad count desc. Hidden when empty.
4. **Cards**: every current card with its good/bad/replace tally; each card is a
   `<details>` that expands to its notes, newest game first (date, result, rating,
   note, link to the game). Cut cards that still have ratings are listed after, under
   "Cut cards".

Aggregation is a pure function `getCardPerformance(deckCards, games)` in
`lib/cardPerformance.js`, fed by one `GameRecord.find({ deck, user })` query.

### Dashboard

Keeps: summary stats, My Decks, quick-log form. Loses: Tracked Decks.

### Nav

Logged out: Login, Register. Logged in: Dashboard, Match History, Logout.

## Calls I made (check these)

- Matchups table on the deck page: **kept**; weekly trend: **cut** (clutter, and not
  about cards). Easy to flip either.
- Quick log redirects to the game page rather than the dashboard.
- Changing a game's deck wipes its card ratings.
- Note cap 500 characters.
- Rating UI is radio buttons with a "none" option, so it works without JavaScript.

## Left to the builder

- Exact markup/CSS for rows and `<details>`, keeping to the existing style sheet.
- Sorting of the card list on the game page (suggest: type line, then name).
- Test coverage: unit test for `getCardPerformance`; route tests for save rules
  (foreign scryfallId rejected, empty rows dropped, owner-only), deck-change wipe,
  and the deck page 404 for non-owners. Remove tests for deleted features.

## Revisions after first review (2026-12-08)

User feedback changed the design after the first build; this supersedes the
sections above where they conflict.

- **Opponents are optional.** A game may have 0–5 opponents; fully blank rows
  are dropped, a row with only a name or only a deck is still rejected.
- **No per-card tallies, "Needs replacing" or "Cut cards" on the deck page.**
  Ratings are only seen by clicking a card, which opens a pop-up (native HTML
  popover) with its good/bad/replace counts and every note, linked to its game.
- **Rating happens in a pop-up.** On the game page, clicking a card opens a
  pop-up with the rating choices and a note box. All pop-ups sit in one form,
  so Save sends every card's current values (the save route replaces the set).
- **Deck and game pages use a card-grid workspace** modelled on deck-builder
  sites: a dark toolbar (card search, view as grid/list, group by
  type/mana value/color/none, sort by name/mana value, name filter — all GET
  query params), groups shown as overlapping card-image stacks with a Qty
  header, and on the deck page a sidebar with deck info, colors, mana curve,
  matchups and weekly win rate (the weekly trend and card-breakdown helpers
  are back for this). Grouping lives in `lib/deckView.js`.
- Saving the edit-game form returns to that game's page; the commander image
  lookup is capped at 3 seconds.

# Card Performance Revamp Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Strip the site to deck win tracking plus per-game card ratings (good / bad / replace) and notes, aggregated on the deck page.

**Architecture:** Ratings live inside each `GameRecord` as a `cardNotes` array (spec approach A). Two pure functions in `lib/cardPerformance.js` handle the logic: one parses and cleans the submitted form, the other aggregates a deck's games into per-card tallies. Routes stay thin. Server-rendered Handlebars, no client JS needed.

**Tech Stack:** Node (ESM), Express 4, express-handlebars 8, Mongoose 9, `node --test` (integration tests need a local MongoDB at `mongodb://localhost:27017`).

**Spec:** `docs/superpowers/specs/2026-12-08-card-performance-revamp-design.md`

## Global Constraints

- No new dependencies.
- Branch `feat/card-performance-revamp` (already created off `development`). PR targets `development`.
- `CARD_RATINGS = ['good', 'bad', 'replace']`. Note max length is `500` (server truncates).
- A `cardNotes` entry exists only if it has a rating or a non-empty trimmed note. At most one entry per card per game.
- Every deck and game route is owner-only. A non-owner or malformed id gets a 404 `render('404', { title: 'Not Found' })`.
- Notes render with `{{ }}` (escaped), never `{{{ }}}`.
- Run the full suite with `npm test`. Each test file uses its own throwaway DB, following the existing pattern.

## Review Focus

1. **A card rated on a game and later removed from the deck** must still show on that game's page (marked "no longer in deck") and under "Cut cards" on the deck page. Saving the game page must not silently drop it. Tested in Task 2 (`parseCardNotes keeps a cut card already on the game`) and Task 3.
2. **Forged form keys:** a scryfallId that is in neither the deck nor this game's notes must be ignored. The card name always comes from the server. Tested in Task 2.
3. **Junk values:** a rating outside the enum must drop the rating but keep the note, and a whitespace-only note with no rating must drop the row. Tested in Task 2.
4. **Legacy games with no `cardNotes` field** (lean docs: `undefined`) must render and aggregate as empty, without crashing. Tested in Task 2 (`getCardPerformance` with a game missing `cardNotes`) and Task 3.
5. **A deck with zero cards** must show a game page with "No cards in this deck yet" and a link to Manage Cards, not an empty form. Tested in Task 3.

---

### Task 1: Remove leaderboards, deck browser and tracking, card breakdown, landing page, weekly trend

**Files:**
- Delete: `routes/leaderboards.js`, `lib/leaderboards.js`, `lib/cardInsights.js`, `views/leaderboard.handlebars`, `views/deckLeaderboard.handlebars`, `views/deckBrowse.handlebars`, `views/home.handlebars`, `test/leaderboards.test.js`, `test/leaderboardRoutes.test.js`, `test/deckTracking.test.js`, `test/cardInsights.test.js`
- Modify: `routes/index.js` (drop the leaderboards router), `routes/pages.js`, `routes/decks.js` (drop `GET /decks`, track/untrack, `safeBack`, the `getCardInsights` import and `insights`, and `isTracked`), `routes/dashboard.js` (drop the `trackedDecks` populate), `models/User.js` (drop `trackedDecks`), `middleware/auth.js` (nav), `views/userDashboard.handlebars` (drop the Tracked Decks section), `views/deckDetail.handlebars` (drop the Card breakdown, Weekly trend and Track/Untrack blocks), `lib/stats.js` (drop `trend` and `isoWeekKey` from `getDeckStats`), `public/css/style.css` (delete rules used only by removed views: landing/hero, leaderboard grid, breakdown)
- Test: `test/integration.test.js`, `test/stats.test.js`, `test/deckCards.test.js`, new `test/pages.test.js`

**Interfaces:**
- Produces: nav `loggedOutNav = [{'/login','Login'},{'/register','Register'}]`, `loggedInNav = [{'/dashboard','Dashboard'},{'/game-records','Match History'},{'/logout','Logout'}]`. `getDeckStats(deckId)` returns `{ wins, losses, draws, total, winRate, matchups }`.

- [ ] **Step 1: Write the failing tests and update the stale ones**

`test/pages.test.js` (copy the `makeClient` and before/after pattern from `test/gameRecords.test.js`, DB `mtg_tracker_pages_test`):

```js
test('/ redirects a logged-out visitor to /login', ...)        // 302, location '/login'
test('/ redirects a logged-in user to /dashboard', ...)        // 302, location '/dashboard'
test('removed routes 404', ...)  // for each of '/leaderboard', '/deckLeaderboard', '/decks' (logged in): status 404
test('nav has no leaderboard or browse links', ...)  // GET /dashboard text doesNotMatch /Leaderboard|Browse Decks/
```

Also:
- `test/integration.test.js`: replace `logging a game updates the player leaderboard` with `logging a game shows it in match history`. Post the same game, then `GET /game-records` matches `/Ana/`. Keep the existing status assertion; Task 3 changes the redirect location.
- `test/stats.test.js`: delete the `isoWeekKey` and weekly-trend tests and the `isoWeekKey` import. Change the empty-deck `deepEqual` to `{ wins: 0, losses: 0, draws: 0, total: 0, winRate: 0, matchups: [] }`.
- `test/deckCards.test.js`: delete `deck detail shows the card breakdown for a deck with cards`.

- [ ] **Step 2: Run `npm test`.** Expected: the new pages tests fail (`/` renders 200), and the stats empty-deck test fails on `trend`.

- [ ] **Step 3: Do the deletions and modifications in the Files list.** `GET /` becomes: `res.redirect(req.currentUser ? '/dashboard' : '/login')`. Grep for any remaining `leaderboard`, `trackedDecks`, `insights`, `trend` and `home` references in `routes/ lib/ views/ middleware/ models/ public/` and remove them.

- [ ] **Step 4: Run `npm test`.** Expected: all pass.

- [ ] **Step 5: Run `npm start` and open `/dashboard` and a deck page in a browser. They should render without template errors, and the CSS still applies to the remaining pages.**

- [ ] **Step 6: Commit** — `git commit -m "Remove leaderboards, deck browser, card breakdown, landing page and weekly trend"`

---

### Task 2: `cardNotes` on GameRecord + pure card-performance logic

**Files:**
- Modify: `models/GameRecord.js`, `models/index.js` (export `CARD_RATINGS`, `NOTE_MAX`)
- Create: `lib/cardPerformance.js`
- Test: `test/cardPerformance.test.js` (pure, no DB)

**Interfaces:**
- Produces:
  - `CARD_RATINGS: string[]` and `NOTE_MAX = 500`, exported from `models/GameRecord.js`.
  - `GameRecord.cardNotes: [{ scryfallId: String (required), name: String (required), rating?: enum CARD_RATINGS, note?: String (trim, maxlength NOTE_MAX) }]` with `_id: false`, `default: []`.
  - `parseCardNotes(body, deckCards, existingNotes) -> Array<{scryfallId, name, rating?, note?}>`. `body` is `req.body`, and the cards arrive as `body.cards[<scryfallId>] = { rating, note }` (qs object). `deckCards` is the deck's `cards` array. `existingNotes` is the game's current `cardNotes`, which may be `undefined`.
  - `getCardPerformance(deckCards, games) -> { needsReplacing: Row[], cards: Row[], cutCards: Row[] }`. `games` is lean records with `_id, createdAt, result, cardNotes?`. `Row = { scryfallId, name, good, bad, replace, notes: [{ gameId, date, result, rating?, note? }] }`. `notes` is newest game first and includes every entry for the card, rated or not.
  - `cards` follows deck order. `cutCards` holds entries whose scryfallId is no longer in the deck, named from the newest entry. `needsReplacing` holds rows from `cards` and `cutCards` with `replace >= 1`, sorted by `replace` descending, then `bad` descending.

- [ ] **Step 1: Write failing tests** in `test/cardPerformance.test.js`. Use fixtures `deck = [{scryfallId:'a',name:'Sol Ring'},{scryfallId:'b',name:'Cultivate'}]`.

```js
test('parseCardNotes keeps rated and noted rows, drops empty ones', () => {
  const out = parseCardNotes({ cards: { a: { rating: 'good', note: '' }, b: { rating: '', note: '  ' } } }, deck, []);
  assert.deepEqual(out, [{ scryfallId: 'a', name: 'Sol Ring', rating: 'good' }]);
});
test('parseCardNotes drops an invalid rating but keeps the note', () => {
  // { b: { rating: 'great', note: ' slow ' } } -> [{ scryfallId:'b', name:'Cultivate', note:'slow' }]
});
test('parseCardNotes ignores scryfallIds not in the deck or existing notes', () => {
  // { zzz: { rating: 'bad' } } -> []
});
test('parseCardNotes keeps a cut card already on the game', () => {
  // existing [{scryfallId:'x',name:'Old Card',rating:'bad'}], body { x: { rating:'replace' } }
  // -> [{ scryfallId:'x', name:'Old Card', rating:'replace' }]
});
test('parseCardNotes truncates notes to 500 chars and takes the name from the server', () => {
  // body { a: { note: 'n'.repeat(600), name: 'Forged' } } -> note.length === 500, name 'Sol Ring'
});
test('parseCardNotes tolerates a missing cards field', () => {
  // parseCardNotes({}, deck, undefined) -> []
});
test('getCardPerformance tallies, orders notes newest-first, and splits cut cards', () => {
  // g1 (2026-01-01, win):  a good 'great', b replace
  // g2 (2026-02-01, loss): b bad 'slow', x replace (x not in deck, name 'Old Card')
  // g3 (no cardNotes field)
  // cards[0] = { scryfallId:'a', good:1, bad:0, replace:0, notes:[{ gameId:g1._id, ..., rating:'good', note:'great' }] }
  // cards[1].notes[0].note === 'slow' (g2 first)
  // cutCards = [{ scryfallId:'x', name:'Old Card', replace:1, ... }]
  // needsReplacing order: b (replace 1, bad 1) before x (replace 1, bad 0)
});
```

- [ ] **Step 2: Run `node --test test/cardPerformance.test.js`.** Expected: FAIL (module not found).

- [ ] **Step 3: Add the schema field and implement both functions in `lib/cardPerformance.js`.** `parseCardNotes` iterates the allowed ids (deck card ids ∪ existing note ids), not the body keys. That way, forged keys never get read.

- [ ] **Step 4: Run `npm test`.** Expected: all pass.

- [ ] **Step 5: Commit** — `git commit -m "Add per-game card notes to game records with parse and aggregate helpers"`

---

### Task 3: Game page — view and save ratings

**Files:**
- Modify: `routes/gameRecords.js`, `views/gameHistory.handlebars` (link each row to `/game-records/{{_id}}`), `views/gameRecordDelete.handlebars` (if it links back, the target stays `/game-records`), `public/css/style.css`
- Create: `views/gameDetail.handlebars`
- Test: `test/gameRecords.test.js`, `test/integration.test.js` (quick-log redirect)

**Interfaces:**
- Consumes: `parseCardNotes`, `CARD_RATINGS` (Task 2).
- Produces: `GET /game-records/:id`, `POST /game-records/:id/cards`. `POST /game-records` now redirects to `/game-records/<newId>` on success; invalid input still redirects to `/dashboard`.

- [ ] **Step 1: Write failing tests** in `test/gameRecords.test.js`. Seed cards straight onto the deck with `Deck.updateOne(..., { $set: { cards: [...] } })`; do not call Scryfall.

```js
test('quick log redirects to the new game page', ...)   // location matches /^\/game-records\/[0-9a-f]{24}$/
test('game page lists every deck card with rating controls', ...) // 200; text matches both card names and name="cards[<id>][rating]"
test('saving ratings stores only filled rows and redirects back', ...)
  // POST cards[a][rating]=good, cards[b][note]='', -> 302 to /game-records/<id>; record.cardNotes deepEqual [{scryfallId:'a', name:'Sol Ring', rating:'good'}]
test('game page shows a rated card that was cut from the deck', ...) // remove card 'a' from deck; GET text matches /Sol Ring/ and /no longer in deck/
test('game page for a deck with no cards points to Manage Cards', ...) // text matches /No cards in this deck yet/ and /\/decks\/<deckId>\/cards/
test('a legacy game without cardNotes renders', ...) // insert via GameRecord.collection.insertOne without cardNotes; GET 200
test('another user cannot view or save ratings on my game', ...) // GET 404, POST 404, record unchanged
test('changing a game\'s deck clears its card notes', ...) // PUT with the other deck_id; record.cardNotes.length === 0
test('editing a game without changing its deck keeps its card notes', ...)
```

In `test/integration.test.js`, change the quick-log assertion to `assert.match(log.location, /^\/game-records\/[0-9a-f]{24}$/)`.

- [ ] **Step 2: Run `npm test`.** Expected: the new tests fail (404 on the game page, wrong redirect).

- [ ] **Step 3: Implement.**
  - `GET /game-records/:id`: `findOwnedRecord`, then load the deck with `Deck.findOne({ _id: record.deck, owner })`.
  - Build `rows`: each deck card sorted by `typeLine` then `name`, joined with its existing note. Then append existing notes whose card is no longer in the deck, with `cut: true`.
  - Render `gameDetail` with `{ title, game: {..., opponents: opponentList(record)}, deck, rows, ratings: CARD_RATINGS }`.
  - Each row has radio `cards[<id>][rating]` values `''` (labelled "—"), `good`, `bad` and `replace`, plus text input `cards[<id>][note]` with `maxlength="500"`.
  - Header shows deck name (linking to the deck), result, `formatDate createdAt`, `formatOpponents`, and Edit/Delete links.
  - `POST /game-records/:id/cards`: `findOwnedRecord` (404 if missing), load the deck, set `record.cardNotes = parseCardNotes(req.body, deck?.cards ?? [], record.cardNotes)`, save, and redirect to `/game-records/<id>`.
  - `PUT /game-records/:id`: if `!input.deck._id.equals(record.deck)`, set `record.cardNotes = []`.
  - `POST /game-records`: capture the created doc and redirect to its page.

- [ ] **Step 4: Run `npm test`.** Expected: all pass.

- [ ] **Step 5: Run `npm start`, log a game from the dashboard, rate two cards, save, and reload. The choices should persist.**

- [ ] **Step 6: Commit** — `git commit -m "Add game page for rating cards and writing notes per game"`

---

### Task 4: Deck page — owner-only, card performance sections

**Files:**
- Modify: `routes/decks.js` (`GET /decks/:id`), `views/deckDetail.handlebars`, `public/css/style.css`
- Test: `test/statsRoutes.test.js` (or `test/deckCards.test.js`, whichever already drives the deck page with two users)

**Interfaces:**
- Consumes: `getCardPerformance` (Task 2), `getDeckStats` (Task 1 shape).
- Produces: nothing downstream.

- [ ] **Step 1: Write failing tests.**

```js
test('deck page 404s for a non-owner', ...)  // second client GET /decks/<aliceDeckId> -> 404
test('deck page shows per-card tallies and notes', ...)
  // seed deck cards a,b and two games with cardNotes via GameRecord.create
  // text matches /Needs replacing/, /Cultivate/, a tally like /1 good/ and /2 replace/, and the note text 'too slow'
test('deck page hides Needs replacing when nothing is flagged', ...) // doesNotMatch /Needs replacing/
test('deck page lists cut cards that still have ratings', ...) // matches /Cut cards/ and the cut card's name
```

- [ ] **Step 2: Run `npm test`.** Expected: the new tests fail.

- [ ] **Step 3: Implement.**
  - Replace `Deck.findById` with an owner-scoped `findOne({ _id, owner })`. Drop `isOwner` (always true now).
  - Fetch `GameRecord.find({ deck: deck._id, user: req.currentUser._id }).select('createdAt result cardNotes').lean()` and pass `performance = getCardPerformance(deck.cards || [], games)`.
  - View order: header (with commander image if present) and Manage Cards, Record, Matchups (kept), Needs replacing (hidden when empty), Cards, Cut cards (hidden when empty).
  - Each card row is a `<details>`. The `<summary>` shows name, quantity and `good · bad · replace` counts. The body lists notes as date (linking to `/game-records/<gameId>`), result, rating and note. If the card has no notes, show "No notes yet."
  - The old plain card list is replaced by this one.

- [ ] **Step 4: Run `npm test`.** Expected: all pass.

- [ ] **Step 5: Run `npm start` and check that the deck page shows tallies matching the games rated in Task 3.**

- [ ] **Step 6: Commit** — `git commit -m "Show per-card performance on the deck page and make decks owner-only"`

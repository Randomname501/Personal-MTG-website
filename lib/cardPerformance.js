// Per-game card verdicts: cleaning a submitted game-page form, and rolling a
// deck's games up into per-card tallies for the deck page. No I/O.
import { CARD_RATINGS, NOTE_MAX } from '../models/GameRecord.js';

// The game page posts cards[<scryfallId>][rating|note]. Only cards in the deck
// now, or already noted on this game (cut since), are accepted; names always
// come from the server. Rows with neither a rating nor a note are dropped.
export const parseCardNotes = (body, deckCards, existingNotes) => {
  const submitted = body?.cards && typeof body.cards === 'object' ? body.cards : {};
  const allowed = new Map();
  for (const n of existingNotes || []) allowed.set(n.scryfallId, n.name);
  for (const c of deckCards || []) allowed.set(c.scryfallId, c.name);

  const out = [];
  for (const [scryfallId, name] of allowed) {
    const raw = submitted[scryfallId];
    if (!raw || typeof raw !== 'object') continue;
    const rating = CARD_RATINGS.includes(raw.rating) ? raw.rating : undefined;
    const note = typeof raw.note === 'string' ? raw.note.trim().slice(0, NOTE_MAX) : '';
    if (!rating && !note) continue;
    const row = { scryfallId, name };
    if (rating) row.rating = rating;
    if (note) row.note = note;
    out.push(row);
  }
  return out;
};

// Each deck card (all its own fields kept) plus its good/bad/replace tally and
// every note from this deck's games, newest game first. Notes on cards since
// cut from the deck are not shown here; they stay on their game pages.
export const getCardPerformance = (deckCards, games) => {
  const rows = (deckCards || []).map((c) => ({ ...c, good: 0, bad: 0, replace: 0, notes: [] }));
  const byId = new Map(rows.map((r) => [r.scryfallId, r]));
  const newestFirst = [...(games || [])].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

  for (const g of newestFirst) {
    for (const n of g.cardNotes || []) {
      const row = byId.get(n.scryfallId);
      if (!row) continue;
      if (n.rating) row[n.rating] += 1;
      const entry = { gameId: g._id, date: g.createdAt, result: g.result };
      if (n.rating) entry.rating = n.rating;
      if (n.note) entry.note = n.note;
      row.notes.push(entry);
    }
  }
  return rows;
};

const FLAGGED_NAMES_SHOWN = 3;

// Per deck: the cards still in it that were rated Replace in at least one game.
// Decks with none are left out, so the list is only what needs attention.
export const flaggedByDeck = (decks, games) =>
  decks
    .map((deck) => {
      const own = games.filter((g) => String(g.deck) === String(deck._id));
      const cards = getCardPerformance(deck.cards, own)
        .filter((c) => c.replace > 0)
        .sort((a, b) => b.replace - a.replace || a.name.localeCompare(b.name));
      return {
        _id: deck._id,
        name: deck.name,
        count: cards.length,
        names: cards.slice(0, FLAGGED_NAMES_SHOWN).map((c) => c.name),
        more: Math.max(cards.length - FLAGGED_NAMES_SHOWN, 0),
      };
    })
    .filter((d) => d.count > 0);

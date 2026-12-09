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

const emptyRow = (scryfallId, name) => ({ scryfallId, name, good: 0, bad: 0, replace: 0, notes: [] });

export const getCardPerformance = (deckCards, games) => {
  const newestFirst = [...(games || [])].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  const inDeck = new Map((deckCards || []).map((c) => [c.scryfallId, emptyRow(c.scryfallId, c.name)]));
  const cut = new Map();

  for (const g of newestFirst) {
    for (const n of g.cardNotes || []) {
      let row = inDeck.get(n.scryfallId) || cut.get(n.scryfallId);
      if (!row) {
        // First sighting is the newest game, so the cut card takes that name.
        row = emptyRow(n.scryfallId, n.name);
        cut.set(n.scryfallId, row);
      }
      if (n.rating) row[n.rating] += 1;
      const entry = { gameId: g._id, date: g.createdAt, result: g.result };
      if (n.rating) entry.rating = n.rating;
      if (n.note) entry.note = n.note;
      row.notes.push(entry);
    }
  }

  const cards = [...inDeck.values()];
  const cutCards = [...cut.values()];
  const needsReplacing = [...cards, ...cutCards]
    .filter((r) => r.replace >= 1)
    .sort((a, b) => b.replace - a.replace || b.bad - a.bad);
  return { needsReplacing, cards, cutCards };
};

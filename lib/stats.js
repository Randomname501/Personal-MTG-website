import mongoose from 'mongoose';
import { Deck, GameRecord, opponentList } from '../models/index.js';

// Integer win-rate percent over all games; 0 when there are none (divide-by-zero safe).
export const winRatePercent = (wins, losses, draws) => {
  const total = wins + losses + draws;
  return total === 0 ? 0 : Math.round((wins / total) * 100);
};

// Full analytics for one deck: overall record and per-opponent matchups.
export const getDeckStats = async (deckId) => {
  const id = new mongoose.Types.ObjectId(deckId);
  // Sort by creation order: the matchup label tie-break below picks the
  // first-seen spelling for a given opponent, which requires a deterministic
  // order (Mongo's default "natural" order is NOT guaranteed to match
  // insertion order without an explicit sort).
  const records = await GameRecord.find({ deck: id })
    .select('opponents opponentDeck result createdAt')
    .sort({ createdAt: 1, _id: 1 })
    .lean();

  let wins = 0;
  let losses = 0;
  let draws = 0;
  const matchupMap = new Map(); // normalized opponent -> { labels, wins, losses, draws }

  for (const r of records) {
    if (r.result === 'win') wins++;
    else if (r.result === 'loss') losses++;
    else draws++;

    // One matchup entry per opponent deck faced, so a multiplayer game credits
    // the result against every deck at the table. Matchup totals can therefore
    // exceed the game count — that's intended, and the deck page says so.
    for (const { deck: opponentDeck } of opponentList(r)) {
      const original = opponentDeck.trim();
      const key = original.toLowerCase();
      let m = matchupMap.get(key);
      if (!m) {
        m = { labels: new Map(), wins: 0, losses: 0, draws: 0 };
        matchupMap.set(key, m);
      }
      m.labels.set(original, (m.labels.get(original) || 0) + 1);
      if (r.result === 'win') m.wins++;
      else if (r.result === 'loss') m.losses++;
      else m.draws++;
    }

  }

  const matchups = [...matchupMap.values()]
    .map((m) => {
      // Display the most frequently used original spelling of the opponent name.
      let opponent = '';
      let best = -1;
      for (const [label, count] of m.labels) {
        if (count > best) {
          best = count;
          opponent = label;
        }
      }
      return {
        opponent,
        wins: m.wins,
        losses: m.losses,
        draws: m.draws,
        total: m.wins + m.losses + m.draws,
        winRate: winRatePercent(m.wins, m.losses, m.draws),
      };
    })
    .sort((a, b) => b.total - a.total);

  return { wins, losses, draws, total: wins + losses + draws, winRate: winRatePercent(wins, losses, draws), matchups };
};

// A deck must have at least this many games to be eligible as "best deck",
// so a lucky 1-0 deck can't outrank a well-tested one.
const MIN_GAMES_FOR_BEST = 3;

// Maps a GameRecord result to the per-deck tally field it increments.
const RESULT_FIELD = { win: 'wins', loss: 'losses', draw: 'draws' };

// Account-wide totals across every deck the user owns, plus the best qualifying deck.
export const getUserSummary = async (userId) => {
  const id = new mongoose.Types.ObjectId(userId);
  const decks = await Deck.find({ owner: id }).select('name').lean();
  if (decks.length === 0) {
    return { totalGames: 0, wins: 0, losses: 0, draws: 0, winRate: 0, bestDeck: null };
  }

  const deckIds = decks.map((d) => d._id);
  const records = await GameRecord.find({ deck: { $in: deckIds } }).select('deck result').lean();

  const perDeck = new Map(); // deckId string -> { wins, losses, draws }
  for (const d of decks) perDeck.set(d._id.toString(), { wins: 0, losses: 0, draws: 0 });

  let wins = 0;
  let losses = 0;
  let draws = 0;
  for (const r of records) {
    if (r.result === 'win') wins++;
    else if (r.result === 'loss') losses++;
    else draws++;
    const pd = perDeck.get(r.deck.toString());
    if (pd) pd[RESULT_FIELD[r.result]]++;
  }

  let bestDeck = null;
  for (const d of decks) {
    const pd = perDeck.get(d._id.toString());
    const total = pd.wins + pd.losses + pd.draws;
    if (total < MIN_GAMES_FOR_BEST) continue;
    const winRate = winRatePercent(pd.wins, pd.losses, pd.draws);
    const candidate = { name: d.name, winRate, total };
    // Deterministic tie-break: higher winRate, then higher total games,
    // then lower name (localeCompare) — so results don't depend on
    // unspecified Deck.find ordering.
    if (
      !bestDeck ||
      candidate.winRate > bestDeck.winRate ||
      (candidate.winRate === bestDeck.winRate && candidate.total > bestDeck.total) ||
      (candidate.winRate === bestDeck.winRate &&
        candidate.total === bestDeck.total &&
        candidate.name.localeCompare(bestDeck.name) < 0)
    ) {
      bestDeck = candidate;
    }
  }

  return {
    totalGames: wins + losses + draws,
    wins,
    losses,
    draws,
    winRate: winRatePercent(wins, losses, draws),
    bestDeck,
  };
};

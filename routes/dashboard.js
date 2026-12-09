import express from 'express';
import { Deck, GameRecord, User, MAX_OPPONENTS, opponentList } from '../models/index.js';
import { requireAuth } from '../middleware/auth.js';
import { listMemberGroups } from '../lib/playgroups.js';
import { flaggedByDeck } from '../lib/cardPerformance.js';
import { DECK_COLLATION, DECK_SORTS, deckSort } from '../lib/deckSort.js';

const router = express.Router();

const RECENT_GAMES = 5;

// Renders the dashboard. `form` carries a failed quick-log submission back so
// nothing typed is lost; without it the form opens on the last deck played.
export const renderDashboard = async (req, res, { status = 200, form = null } = {}) => {
  const userId = req.currentUser._id;
  const order = deckSort(req.query.sort);
  // .lean() so Handlebars can read the fields (its prototype guard blocks
  // Mongoose document getters, rendering them blank otherwise).
  const [decks, recent, replaceGames, requesters, playgroups, opponentNames, opponentDecks] = await Promise.all([
    Deck.find({ owner: userId }).sort(order.sort).collation(DECK_COLLATION).lean(),
    GameRecord.find({ user: userId }).sort({ createdAt: -1, _id: -1 }).limit(RECENT_GAMES).populate('deck', 'name cards.scryfallId').lean(),
    GameRecord.find({ user: userId, 'cardNotes.rating': 'replace' }).select('deck cardNotes createdAt result').lean(),
    User.find({ _id: { $in: req.currentUser.friendRequests ?? [] } }).select('username').sort({ username: 1 }).lean(),
    listMemberGroups(userId),
    GameRecord.distinct('opponents.name', { user: userId }),
    GameRecord.distinct('opponents.deck', { user: userId }),
  ]);

  const recentGames = recent.map((g) => ({ ...g, opponents: opponentList(g), toRate: !g.cardNotes?.length && Boolean(g.deck?.cards?.length) }));
  const lastDeck = recentGames.find((g) => g.deck)?.deck?._id;

  res.status(status).render('userDashboard', {
    title: 'Dashboard',
    user: req.currentUser,
    decks,
    deckSorts: DECK_SORTS,
    sort: order.value,
    flagged: flaggedByDeck(decks, replaceGames),
    recentGames,
    requesters,
    playgroups,
    maxOpponents: MAX_OPPONENTS,
    opponentNames: opponentNames.filter(Boolean).sort(),
    opponentDecks: opponentDecks.filter(Boolean).sort(),
    logError: Boolean(form),
    selectedDeck: form ? form.deckId : lastDeck,
    selectedResult: form?.result,
    selectedPlaygroup: form?.playgroupId,
    // The quick-log form opens on a 1v1; the count input grows it from there.
    opponents: form?.opponents ?? [{ name: '', deck: '' }],
  });
};

router.get('/dashboard', requireAuth, async (req, res, next) => {
  try {
    await renderDashboard(req, res);
  } catch (err) {
    next(err);
  }
});

export { router as dashboardRouter };

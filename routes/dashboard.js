import express from 'express';
import { Deck, User, MAX_OPPONENTS } from '../models/index.js';
import { requireAuth } from '../middleware/auth.js';
import { getUserSummary } from '../lib/stats.js';
import { listMemberGroups } from '../lib/playgroups.js';
import { DECK_COLLATION, DECK_SORTS, deckSort } from '../lib/deckSort.js';

const router = express.Router();

router.get('/dashboard', requireAuth, async (req, res, next) => {
  try {
    const order = deckSort(req.query.sort);
    // .lean() so Handlebars can read the fields (its prototype guard blocks
    // Mongoose document getters, rendering them blank otherwise).
    const [decks, summary, requesters, playgroups] = await Promise.all([
      Deck.find({ owner: req.currentUser._id }).sort(order.sort).collation(DECK_COLLATION).lean(),
      getUserSummary(req.currentUser._id),
      User.find({ _id: { $in: req.currentUser.friendRequests ?? [] } }).select('username').sort({ username: 1 }).lean(),
      listMemberGroups(req.currentUser._id),
    ]);

    res.render('userDashboard', {
      title: 'Dashboard',
      user: req.currentUser,
      decks,
      logError: req.query.logError === '1',
      deckSorts: DECK_SORTS,
      sort: order.value,
      summary,
      requesters,
      playgroups,
      maxOpponents: MAX_OPPONENTS,
      // The quick-log form opens on a 1v1; the count input grows it from there.
      blankOpponents: [{ name: '', deck: '' }],
    });
  } catch (err) {
    next(err);
  }
});

export { router as dashboardRouter };

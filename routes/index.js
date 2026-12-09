import express from 'express';
import { authRouter } from './auth.js';
import { dashboardRouter } from './dashboard.js';
import { decksRouter } from './decks.js';
import { gameRecordsRouter } from './gameRecords.js';
import { usersRouter } from './users.js';
import { playgroupsRouter } from './playgroups.js';
import { tagsRouter } from './tags.js';

const router = express.Router();

router.get('/', (req, res) => res.redirect(req.currentUser ? '/dashboard' : '/login'));
router.use(authRouter);
router.use(dashboardRouter);
router.use(decksRouter);
router.use(gameRecordsRouter);
router.use(usersRouter);
router.use(playgroupsRouter);
router.use(tagsRouter);

export { router };

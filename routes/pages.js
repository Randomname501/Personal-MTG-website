import express from 'express';

const router = express.Router();

router.get('/', (req, res) => {
  res.redirect(req.currentUser ? '/dashboard' : '/login');
});

export { router as pagesRouter };

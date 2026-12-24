import express from 'express';
import { demoLimiter } from '../middleware/rateLimits.js';
import { createDemoVisitor, demoEnabled } from '../services/demo.js';
import { sessionUser, signToken } from '../services/session.js';

const router = express.Router();

/** POST /api/demo/session — a fresh demo account with example games. Answers like login. */
router.post('/session', demoLimiter, async (req, res) => {
  if (!demoEnabled()) return res.status(404).json({ message: 'Die Demo ist gerade nicht verfügbar.' });
  const user = await createDemoVisitor();
  if (!user) return res.status(503).json({ message: 'Gerade probieren sehr viele die Demo aus. Bitte versuche es später noch einmal.' });
  return res.status(201).json({ token: signToken(user), user: sessionUser(user) });
});

export default router;

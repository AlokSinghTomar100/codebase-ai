import { Router } from 'express';
import { login, register, refresh, logout } from '../controllers/auth.controller';
import { requireAuth } from '../middleware/auth.middleware';
import { rateLimit } from '../middleware/rateLimit.middleware';

const router = Router();

// Public endpoints, rate-limited to prevent credential stuffing.
router.post('/login', rateLimit({ windowSec: 60, max: 5 }), login);
router.post('/register', rateLimit({ windowSec: 3600, max: 3 }), register);
router.post('/refresh', refresh);

// Logout requires a valid session.
router.post('/logout', requireAuth, logout);

export default router;

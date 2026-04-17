import { Router } from 'express';
import { requireAuth, requireAdmin } from '../middleware/auth.middleware';
import { userRepository } from '../repositories/user.repository';
import { AppError } from '../utils/appError';

const router = Router();

router.use(requireAuth);

// Self profile.
router.get('/me', async (req, res, next) => {
  try {
    const userId = (req as any).userId as string;
    const user = await userRepository.findById(userId);
    if (!user) throw new AppError('user not found', 404);
    res.json({ user });
  } catch (err) {
    next(err);
  }
});

// Admin-only listing.
router.get('/', requireAdmin, async (_req, res) => {
  // omitted for brevity — would paginate
  res.json({ users: [] });
});

export default router;

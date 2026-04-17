import type { Request, Response, NextFunction } from 'express';
import { authService } from '../services/auth.service';
import { logger } from '../config/logger';

// Thin HTTP layer — validates shape, delegates to AuthService, formats the response.
export async function login(req: Request, res: Response, next: NextFunction) {
  try {
    const { email, password } = req.body;
    if (!email || !password) {
      return res.status(400).json({ error: 'email and password are required' });
    }
    const { user, token, refreshToken } = await authService.login(email, password);
    logger.info({ userId: user.id }, 'user logged in');
    res.json({ user, token, refreshToken });
  } catch (err) {
    next(err);
  }
}

export async function register(req: Request, res: Response, next: NextFunction) {
  try {
    const { email, password, name } = req.body;
    const user = await authService.register(email, password, name);
    res.status(201).json({ user });
  } catch (err) {
    next(err);
  }
}

export async function refresh(req: Request, res: Response, next: NextFunction) {
  try {
    const { refreshToken } = req.body;
    const token = await authService.refreshAccessToken(refreshToken);
    res.json({ token });
  } catch (err) {
    next(err);
  }
}

export async function logout(req: Request, res: Response, next: NextFunction) {
  try {
    const userId = (req as any).userId as string;
    await authService.logout(userId);
    res.status(204).end();
  } catch (err) {
    next(err);
  }
}

import type { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { env } from '../config/env';
import { AppError } from '../utils/appError';

// Verifies the JWT on every protected route. Attaches userId to req.
export function requireAuth(req: Request, res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  if (!header?.startsWith('Bearer ')) {
    return next(new AppError('missing Authorization header', 401));
  }
  const token = header.slice('Bearer '.length);
  try {
    const payload = jwt.verify(token, env.JWT_SECRET) as { sub: string };
    (req as any).userId = payload.sub;
    next();
  } catch (err) {
    next(new AppError('invalid or expired token', 401));
  }
}

// Additional guard for admin-only routes. Runs AFTER requireAuth.
export function requireAdmin(req: Request, res: Response, next: NextFunction) {
  const role = (req as any).userRole as string | undefined;
  if (role !== 'admin') return next(new AppError('admin access required', 403));
  next();
}

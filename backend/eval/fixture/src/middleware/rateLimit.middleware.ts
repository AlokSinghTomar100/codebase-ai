import type { Request, Response, NextFunction } from 'express';
import { redis } from '../config/redis';
import { AppError } from '../utils/appError';

// Fixed-window rate limiter backed by Redis INCR + EXPIRE.
// Keyed by IP for anonymous routes, userId for authenticated routes.
export function rateLimit(opts: { windowSec: number; max: number }) {
  return async (req: Request, res: Response, next: NextFunction) => {
    const userId = (req as any).userId as string | undefined;
    const key = `ratelimit:${userId ?? req.ip}:${req.path}`;
    const count = await redis.incr(key);
    if (count === 1) await redis.expire(key, opts.windowSec);
    if (count > opts.max) {
      return next(new AppError('rate limit exceeded', 429));
    }
    res.setHeader('X-RateLimit-Remaining', String(Math.max(0, opts.max - count)));
    next();
  };
}

import { z } from 'zod';

// Environment validation — fail fast on startup if anything critical is missing.
const schema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  PORT: z.coerce.number().default(3000),
  JWT_SECRET: z.string().min(32),
  APP_URL: z.string().url(),
  POSTMARK_TOKEN: z.string().min(1),
  EMAIL_FROM: z.string().email(),
  DATABASE_URL: z.string().url(),
  REDIS_URL: z.string().url(),
});

export const env = schema.parse(process.env);

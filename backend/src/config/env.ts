import 'dotenv/config';
import { z } from 'zod';

const envSchema = z.object({
  // Neon Postgres
  DATABASE_URL: z.string().url(),

  // Qdrant Cloud
  QDRANT_URL: z.string().url(),
  QDRANT_API_KEY: z.string().min(1),

  // Redis Cloud
  REDIS_URL: z.string().min(1),

  // OpenAI
  OPENAI_API_KEY: z.string().min(1),
  OPENAI_EMBEDDING_MODEL: z.string().default('text-embedding-3-small'),
  OPENAI_CHAT_MODEL: z.string().default('gpt-4o-mini'),
  OPENAI_CHAT_MODEL_LARGE: z.string().default('gpt-4o'),

  // App
  PORT: z.coerce.number().default(3001),
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  UPLOAD_DIR: z.string().default('/tmp/codebase-lens-uploads'),
  MAX_FILE_SIZE_MB: z.coerce.number().default(200),
  MAX_FILES_PER_PROJECT: z.coerce.number().default(5000),
  LOG_LEVEL: z.enum(['trace', 'debug', 'info', 'warn', 'error', 'fatal']).default('info'),
  CORS_ORIGIN: z.string().default('http://localhost:5173'),

  // Retrieval feature flags
  CONTEXTUAL_RETRIEVAL_ENABLED: z
    .string()
    .default('true')
    .transform((v) => v !== 'false' && v !== '0'),
  RERANK_ENABLED: z
    .string()
    .default('true')
    .transform((v) => v !== 'false' && v !== '0'),
  COHERE_API_KEY: z.string().optional(),
  AGENTIC_MODE_ENABLED: z
    .string()
    .default('true')
    .transform((v) => v !== 'false' && v !== '0'),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error('❌ Invalid environment configuration:');
  console.error(parsed.error.flatten().fieldErrors);
  throw new Error('Environment validation failed. Copy .env.example to .env and fill in values.');
}

export const env = parsed.data;
export const isDev = env.NODE_ENV === 'development';
export const isProd = env.NODE_ENV === 'production';

export * from './constants';

import express from 'express';
import cors from 'cors';
import fs from 'fs/promises';
import { env } from './config/env';
import { logger } from './config/logger';
import { connectPrisma, disconnectPrisma } from './config/prisma';
import { pingQdrant } from './config/qdrant';
import { pingRedis, closeRedis } from './config/redis';
import { errorHandler } from './middleware/errors';
import projectsRouter from './routes/projects';
import ingestRouter from './routes/ingest';
import progressRouter from './routes/progress';
import queryRouter from './routes/query';
import evalRouter from './routes/eval';

async function bootstrap() {
  await fs.mkdir(env.UPLOAD_DIR, { recursive: true });

  await connectPrisma();
  await pingQdrant();
  await pingRedis();

  const app = express();

  const allowedOrigins = env.CORS_ORIGIN.split(',').map((o) => o.trim()).filter(Boolean);
  app.use(
    cors({
      origin: (origin, cb) => {
        if (!origin || allowedOrigins.includes('*') || allowedOrigins.includes(origin)) {
          return cb(null, true);
        }
        cb(new Error(`Origin ${origin} not allowed by CORS`));
      },
      credentials: true,
    })
  );
  app.use(express.json({ limit: '10mb' }));

  // Health
  app.get('/health', (_req, res) => {
    res.json({ ok: true, service: 'codebase-lens', version: '0.1.0' });
  });

  // API routes
  app.use('/api/projects', projectsRouter);
  app.use('/api/projects', progressRouter); // /:id/progress
  app.use('/api/projects', queryRouter); // /:id/query, /:id/suggestions
  app.use('/api/ingest', ingestRouter); // /:id/upload, /:id/github
  app.use('/api/eval', evalRouter); // /latest

  app.use((_req, res) => res.status(404).json({ error: 'Not found' }));
  app.use(errorHandler);

  const server = app.listen(env.PORT, () => {
    logger.info(`🚀 API ready at http://localhost:${env.PORT}`);
  });

  const shutdown = async (signal: string) => {
    logger.info(`${signal} received, shutting down...`);
    server.close();
    await disconnectPrisma();
    await closeRedis();
    process.exit(0);
  };
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

bootstrap().catch((err) => {
  logger.error({ err }, '❌ Failed to start');
  process.exit(1);
});

import { Router } from 'express';
import { getLatestProgress, subscribeProgress } from '../services/progress';
import { asyncHandler, HttpError } from '../middleware/errors';
import { prisma } from '../config/prisma';
import { logger } from '../config/logger';

const router = Router();

// GET /api/projects/:id/progress — Server-Sent Events stream
router.get(
  '/:id/progress',
  asyncHandler(async (req, res) => {
    const projectId = req.params.id;
    const project = await prisma.project.findUnique({
      where: { id: projectId },
      select: { id: true, status: true },
    });
    if (!project) throw new HttpError(404, 'Project not found');

    // SSE headers
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no'); // disable nginx buffering
    res.flushHeaders();

    const write = (event: string, data: unknown) => {
      res.write(`event: ${event}\n`);
      res.write(`data: ${JSON.stringify(data)}\n\n`);
    };

    // Replay the latest cached event so clients catch up when reconnecting
    const latest = await getLatestProgress(projectId);
    if (latest) write('progress', latest);

    // Subscribe to live events
    const unsubscribe = await subscribeProgress(projectId, (event) => {
      write('progress', event);
      if (event.phase === 'ready' || event.phase === 'error') {
        // Close stream shortly after terminal event
        setTimeout(() => res.end(), 200);
      }
    });

    // Heartbeat every 15s (keep proxies from closing the stream)
    const heartbeat = setInterval(() => {
      res.write(': heartbeat\n\n');
    }, 15000);

    req.on('close', async () => {
      clearInterval(heartbeat);
      try {
        await unsubscribe();
      } catch (err) {
        logger.debug({ err }, 'SSE unsubscribe failed');
      }
    });
  })
);

export default router;

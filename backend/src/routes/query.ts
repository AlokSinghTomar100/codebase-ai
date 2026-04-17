import { Router } from 'express';
import { z } from 'zod';
import { asyncHandler, HttpError } from '../middleware/errors';
import { answerQuestion, answerQuestionStream, suggestStarterQuestions } from '../services/qa';
import { logger } from '../config/logger';

const router = Router();

const askSchema = z.object({
  question: z.string().min(3).max(2000),
});

// POST /api/projects/:id/query — ask a question
router.post(
  '/:id/query',
  asyncHandler(async (req, res) => {
    const { question } = askSchema.parse(req.body);
    try {
      const result = await answerQuestion(req.params.id, question);
      res.json(result);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Query failed';
      if (msg === 'Project not found') throw new HttpError(404, msg);
      if (msg.startsWith('Project is not ready')) throw new HttpError(409, msg);
      throw err;
    }
  })
);

// POST /api/projects/:id/query/stream — ask a question, stream the answer via SSE
router.post(
  '/:id/query/stream',
  asyncHandler(async (req, res) => {
    const { question } = askSchema.parse(req.body);

    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders();

    const write = (event: string, data: unknown) => {
      res.write(`event: ${event}\n`);
      res.write(`data: ${JSON.stringify(data)}\n\n`);
    };

    // Heartbeat to keep proxies/EventSource alive while the LLM thinks
    const heartbeat = setInterval(() => res.write(': heartbeat\n\n'), 15000);
    let clientClosed = false;
    req.on('close', () => {
      clientClosed = true;
      clearInterval(heartbeat);
    });

    try {
      for await (const ev of answerQuestionStream(req.params.id, question)) {
        if (clientClosed) break;
        write(ev.type, ev);
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Stream failed';
      logger.error({ err, projectId: req.params.id }, 'Stream failed');
      if (!clientClosed) write('error', { type: 'error', message });
    } finally {
      clearInterval(heartbeat);
      if (!clientClosed) res.end();
    }
  })
);

// GET /api/projects/:id/suggestions — starter questions
router.get(
  '/:id/suggestions',
  asyncHandler(async (req, res) => {
    const suggestions = await suggestStarterQuestions(req.params.id);
    res.json({ suggestions });
  })
);

export default router;

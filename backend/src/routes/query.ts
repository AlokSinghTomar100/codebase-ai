import { Router } from 'express';
import { z } from 'zod';
import { asyncHandler, HttpError } from '../middleware/errors';
import { answerQuestion, answerQuestionStream, suggestStarterQuestions } from '../services/qa';
import { answerQuestionAgentic } from '../services/agenticQA';
import { generateArchitectureDiagram } from '../services/diagram';
import { env } from '../config/env';
import { logger } from '../config/logger';

const router = Router();

const askSchema = z.object({
  question: z.string().min(3).max(2000),
  mode: z.enum(['single', 'agentic']).optional(),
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
    const { question, mode } = askSchema.parse(req.body);
    const useAgentic = mode === 'agentic' && env.AGENTIC_MODE_ENABLED;

    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders();
    // Send a comment immediately so the client knows the stream is open
    // even if the retrieval stage takes a while.
    res.write(`: open\n\n`);

    const write = (event: string, data: unknown) => {
      res.write(`event: ${event}\n`);
      res.write(`data: ${JSON.stringify(data)}\n\n`);
    };

    // Heartbeat to keep proxies/EventSource alive while the LLM thinks
    const heartbeat = setInterval(() => res.write(': heartbeat\n\n'), 15000);
    let clientClosed = false;
    // Listen on the RESPONSE, not the request. `req.on('close')` fires when
    // Express finishes reading the POST body — a false positive that caused
    // us to abort streaming before it started. `res.on('close')` fires only
    // when the underlying socket is actually closed by the client.
    res.on('close', () => {
      if (!res.writableEnded) {
        clientClosed = true;
        logger.warn({ projectId: req.params.id }, 'SSE client closed connection');
      }
      clearInterval(heartbeat);
    });

    try {
      let eventCount = 0;
      const generator = useAgentic
        ? answerQuestionAgentic(req.params.id, question)
        : answerQuestionStream(req.params.id, question);
      logger.info({ projectId: req.params.id, mode: useAgentic ? 'agentic' : 'single' }, 'Stream started');
      for await (const ev of generator) {
        if (clientClosed) {
          logger.warn({ projectId: req.params.id, eventCount }, 'SSE loop breaking — client closed');
          break;
        }
        write(ev.type, ev);
        eventCount++;
        if (eventCount <= 2 || ev.type === 'done' || ev.type === 'error') {
          logger.info({ projectId: req.params.id, type: ev.type, eventCount }, 'SSE event written');
        }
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

// POST /api/projects/:id/diagram — generate a Mermaid architecture diagram
router.post(
  '/:id/diagram',
  asyncHandler(async (req, res) => {
    try {
      const result = await generateArchitectureDiagram(req.params.id);
      res.json(result);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Diagram failed';
      if (msg === 'Project not found') throw new HttpError(404, msg);
      if (msg.startsWith('Project is not ready')) throw new HttpError(409, msg);
      if (msg.startsWith('No files')) throw new HttpError(409, msg);
      throw err;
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

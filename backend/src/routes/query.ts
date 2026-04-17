import { Router } from 'express';
import { z } from 'zod';
import { asyncHandler, HttpError } from '../middleware/errors';
import { answerQuestion, suggestStarterQuestions } from '../services/qa';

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

// GET /api/projects/:id/suggestions — starter questions
router.get(
  '/:id/suggestions',
  asyncHandler(async (req, res) => {
    const suggestions = await suggestStarterQuestions(req.params.id);
    res.json({ suggestions });
  })
);

export default router;

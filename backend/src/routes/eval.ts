// Serves the most recent retrieval-quality eval results.
//
// The eval script (scripts/eval.ts) writes backend/eval/latest.json after
// measuring recall@k / MRR / nDCG@k against a fixed fixture codebase. This
// route just exposes that file to the frontend so the homepage can display
// a "measured retrieval quality" badge backed by real numbers rather than
// handwaving.
import { Router } from 'express';
import fs from 'fs/promises';
import path from 'path';
import { asyncHandler, HttpError } from '../middleware/errors';

const router = Router();

// GET /api/eval/latest — returns the most recent eval results, or 404 if
// the eval hasn't been run yet. Cheap: one file read per request; trivially
// cacheable if traffic ever warrants it.
router.get(
  '/latest',
  asyncHandler(async (_req, res) => {
    const file = path.resolve(process.cwd(), 'eval/latest.json');
    try {
      const raw = await fs.readFile(file, 'utf8');
      res.type('application/json').send(raw);
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code === 'ENOENT') {
        throw new HttpError(404, 'Eval has not been run yet. `npm run eval` in backend/.');
      }
      throw err;
    }
  })
);

export default router;

import { Router } from 'express';
import multer from 'multer';
import path from 'path';
import { z } from 'zod';
import { prisma } from '../config/prisma';
import { env } from '../config/env';
import { asyncHandler, HttpError } from '../middleware/errors';
import { createWorkDir, extractZip, cloneGithubRepo, parseGithubUrl } from '../utils/extract';
import { ingestProject } from '../services/ingestion';
import { publishProgress } from '../services/progress';
import { logger } from '../config/logger';
import fs from 'fs/promises';

const router = Router();

// ------------------------------------------------------------------
// Multer config — accept ZIP files up to configured size limit
// ------------------------------------------------------------------

const upload = multer({
  dest: env.UPLOAD_DIR,
  limits: { fileSize: env.MAX_FILE_SIZE_MB * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    if (ext === '.zip') cb(null, true);
    else cb(new Error('Only .zip uploads are accepted'));
  },
});

// ------------------------------------------------------------------
// POST /api/projects/:id/ingest/upload — ZIP upload
// ------------------------------------------------------------------

router.post(
  '/:id/upload',
  upload.single('file'),
  asyncHandler(async (req, res) => {
    const projectId = req.params.id;
    if (!req.file) throw new HttpError(400, 'No file uploaded');

    const project = await prisma.project.findUnique({ where: { id: projectId } });
    if (!project) throw new HttpError(404, 'Project not found');

    // Respond immediately; process in background.
    res.status(202).json({ projectId, status: 'EXTRACTING', message: 'Upload received, processing...' });

    // Fire-and-forget processing
    void (async () => {
      const workDir = await createWorkDir();
      try {
        await prisma.project.update({
          where: { id: projectId },
          data: { status: 'EXTRACTING', sourceType: 'ZIP' },
        });
        await publishProgress({
          projectId,
          phase: 'extracting',
          message: `Extracting ${req.file!.originalname}...`,
        });

        await extractZip(req.file!.path, workDir);
        await fs.unlink(req.file!.path).catch(() => undefined); // delete uploaded zip

        await ingestProject(projectId, workDir, { cleanup: true });
      } catch (err) {
        logger.error({ projectId, err }, 'Background ingestion failed');
      }
    })();
  })
);

// ------------------------------------------------------------------
// POST /api/projects/:id/ingest/github — GitHub URL
// ------------------------------------------------------------------

const githubSchema = z.object({
  url: z.string().url(),
  branch: z.string().optional(),
});

router.post(
  '/:id/github',
  asyncHandler(async (req, res) => {
    const projectId = req.params.id;
    const body = githubSchema.parse(req.body);

    const parsed = parseGithubUrl(body.url);
    if (!parsed) throw new HttpError(400, 'Invalid GitHub URL');

    const project = await prisma.project.findUnique({ where: { id: projectId } });
    if (!project) throw new HttpError(404, 'Project not found');

    res.status(202).json({ projectId, status: 'EXTRACTING', message: 'Cloning...' });

    void (async () => {
      const workDir = await createWorkDir();
      try {
        await prisma.project.update({
          where: { id: projectId },
          data: { status: 'EXTRACTING', sourceType: 'GITHUB', sourceUrl: body.url },
        });
        await publishProgress({
          projectId,
          phase: 'extracting',
          message: `Cloning ${parsed.owner}/${parsed.repo}...`,
        });

        await cloneGithubRepo(parsed.cloneUrl, workDir, body.branch);
        await ingestProject(projectId, workDir, { cleanup: true });
      } catch (err) {
        logger.error({ projectId, err }, 'GitHub ingestion failed');
      }
    })();
  })
);

export default router;

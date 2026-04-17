import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../config/prisma';
import { deleteCollection } from '../services/vectorStore';
import { asyncHandler, HttpError } from '../middleware/errors';

const router = Router();

const createSchema = z.object({
  name: z.string().min(1).max(100),
  description: z.string().max(500).optional(),
});

// POST /api/projects — create empty project
router.post(
  '/',
  asyncHandler(async (req, res) => {
    const body = createSchema.parse(req.body);
    const project = await prisma.project.create({
      data: {
        name: body.name,
        description: body.description,
      },
    });
    res.status(201).json(project);
  })
);

// GET /api/projects — list
router.get(
  '/',
  asyncHandler(async (_req, res) => {
    const projects = await prisma.project.findMany({
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        name: true,
        description: true,
        status: true,
        sourceType: true,
        totalFiles: true,
        totalChunks: true,
        totalTokens: true,
        errorMessage: true,
        createdAt: true,
        updatedAt: true,
      },
    });
    res.json({ projects });
  })
);

// GET /api/projects/:id — detail
router.get(
  '/:id',
  asyncHandler(async (req, res) => {
    const project = await prisma.project.findUnique({
      where: { id: req.params.id },
      include: {
        _count: { select: { files: true, queries: true } },
      },
    });
    if (!project) throw new HttpError(404, 'Project not found');
    res.json(project);
  })
);

// GET /api/projects/:id/files — list files
router.get(
  '/:id/files',
  asyncHandler(async (req, res) => {
    const files = await prisma.codeFile.findMany({
      where: { projectId: req.params.id },
      orderBy: { path: 'asc' },
      select: {
        id: true,
        path: true,
        language: true,
        fileType: true,
        layer: true,
        sizeBytes: true,
        lineCount: true,
        _count: { select: { chunks: true } },
      },
    });
    res.json({ files });
  })
);

// GET /api/projects/:id/queries — query history
router.get(
  '/:id/queries',
  asyncHandler(async (req, res) => {
    const queries = await prisma.query.findMany({
      where: { projectId: req.params.id },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });
    res.json({ queries });
  })
);

// DELETE /api/projects/:id — delete project + Qdrant collection
router.delete(
  '/:id',
  asyncHandler(async (req, res) => {
    const project = await prisma.project.findUnique({ where: { id: req.params.id } });
    if (!project) throw new HttpError(404, 'Project not found');

    await deleteCollection(req.params.id).catch(() => undefined);
    await prisma.project.delete({ where: { id: req.params.id } });

    res.status(204).end();
  })
);

export default router;

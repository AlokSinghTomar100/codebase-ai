import type { Prisma } from '@prisma/client';
import { prisma } from '../config/prisma';
import { logger } from '../config/logger';
import { scanDirectory, type ScannedFile } from './scanner';
import { chunkSource, type CodeChunk } from './chunker';
import { embedPassages } from './embedder';
import {
  createCollection,
  upsertPoints,
  deleteCollection,
  type VectorPoint,
} from './vectorStore';
import { publishProgress } from './progress';
import { cleanupWorkDir } from '../utils/extract';
import { invalidateBM25 } from './bm25';

export interface IngestResult {
  totalFiles: number;
  totalChunks: number;
  totalTokens: number;
  elapsedMs: number;
  collectionName: string;
}

/**
 * Orchestrate the full ingestion pipeline for a project.
 * Phases: extracting → scanning → chunking → embedding → storing → ready.
 * Publishes progress events to Redis throughout; updates DB on completion.
 */
export async function ingestProject(
  projectId: string,
  sourceDir: string,
  options: { cleanup?: boolean } = {}
): Promise<IngestResult> {
  const startTime = Date.now();
  const cleanup = options.cleanup ?? true;

  try {
    // Clear anything left from a prior failed attempt on this project.
    // CodeChunk rows cascade-delete from CodeFile.
    await prisma.codeFile.deleteMany({ where: { projectId } });
    invalidateBM25(projectId);

    // -----------------------------------------------------------------
    // Phase A: SCANNING
    // -----------------------------------------------------------------
    await setStatus(projectId, 'SCANNING');
    await publishProgress({
      projectId,
      phase: 'scanning',
      message: 'Walking directory tree...',
    });

    const files = await scanDirectory({ rootDir: sourceDir });

    if (files.length === 0) {
      throw new Error('No supported source files found in the upload.');
    }

    await publishProgress({
      projectId,
      phase: 'scanning',
      message: `Found ${files.length} source files`,
      total: files.length,
      done: files.length,
    });

    // -----------------------------------------------------------------
    // Phase B: CHUNKING
    // -----------------------------------------------------------------
    await setStatus(projectId, 'CHUNKING');
    await publishProgress({
      projectId,
      phase: 'chunking',
      message: `Splitting ${files.length} files at AST boundaries...`,
      total: files.length,
      done: 0,
    });

    interface PreparedChunk extends CodeChunk {
      fileIndex: number;
      file: ScannedFile;
    }
    const prepared: PreparedChunk[] = [];
    let processed = 0;

    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      const chunks = chunkSource(file.content, { language: file.language });
      for (const c of chunks) prepared.push({ ...c, fileIndex: i, file });
      processed++;

      // Publish every 25 files to avoid spamming
      if (processed % 25 === 0 || processed === files.length) {
        await publishProgress({
          projectId,
          phase: 'chunking',
          message: `Chunked ${processed}/${files.length} files (${prepared.length} chunks so far)`,
          done: processed,
          total: files.length,
          percent: Math.round((processed / files.length) * 100),
        });
      }
    }

    if (prepared.length === 0) {
      throw new Error('No chunks were produced from the source files.');
    }

    // -----------------------------------------------------------------
    // Phase C: DB — insert CodeFile + CodeChunk rows
    // -----------------------------------------------------------------
    await publishProgress({
      projectId,
      phase: 'chunking',
      message: `Persisting ${prepared.length} chunks to database...`,
    });

    const fileRecords = await prisma.$transaction(
      files.map((file) =>
        prisma.codeFile.create({
          data: {
            projectId,
            path: file.relativePath,
            language: file.language,
            fileType: file.fileType,
            layer: file.layer,
            sizeBytes: file.sizeBytes,
            lineCount: file.lineCount,
          },
        })
      )
    );

    // Create chunk rows. Qdrant id is per-collection integer (1..N);
    // Prisma vectorId is globally unique, so scope it by projectId.
    const chunkData: Prisma.CodeChunkCreateManyInput[] = prepared.map((p, i) => ({
      fileId: fileRecords[p.fileIndex].id,
      vectorId: `${projectId}:${i + 1}`,
      content: p.content,
      chunkType: p.chunkType,
      chunkName: p.chunkName,
      startLine: p.startLine,
      endLine: p.endLine,
      tokenCount: p.tokenCount,
    }));

    await prisma.codeChunk.createMany({ data: chunkData });

    // Read them back to get IDs (ordered by vectorId ascending — since vectorId is numeric string, we map manually)
    const createdChunks = await prisma.codeChunk.findMany({
      where: { fileId: { in: fileRecords.map((f) => f.id) } },
      select: { id: true, vectorId: true },
    });
    const chunkIdByVectorId = new Map(createdChunks.map((c) => [c.vectorId, c.id]));

    // -----------------------------------------------------------------
    // Phase D: EMBEDDING
    // -----------------------------------------------------------------
    await setStatus(projectId, 'EMBEDDING');
    await publishProgress({
      projectId,
      phase: 'embedding',
      message: `Generating embeddings for ${prepared.length} chunks...`,
      total: prepared.length,
      done: 0,
    });

    const embeddings = await embedPassages(
      prepared.map((p) => p.content),
      {
        onProgress: async (done, total) => {
          if (done % 200 === 0 || done === total) {
            await publishProgress({
              projectId,
              phase: 'embedding',
              message: `Embedded ${done}/${total} chunks`,
              done,
              total,
              percent: Math.round((done / total) * 100),
            });
          }
        },
      }
    );

    // -----------------------------------------------------------------
    // Phase E: STORING in Qdrant
    // -----------------------------------------------------------------
    await setStatus(projectId, 'STORING');
    await publishProgress({
      projectId,
      phase: 'storing',
      message: `Uploading ${prepared.length} vectors to Qdrant...`,
    });

    const collectionName = await createCollection(projectId);

    const points: VectorPoint[] = prepared.map((p, i) => {
      const vectorId = `${projectId}:${i + 1}`;
      const chunkId = chunkIdByVectorId.get(vectorId);
      if (!chunkId) throw new Error(`Missing chunk id for vectorId ${vectorId}`);
      return {
        id: i + 1,
        vector: embeddings[i],
        payload: {
          chunk_id: chunkId,
          file_path: p.file.relativePath,
          file_type: p.file.fileType,
          language: p.file.language,
          layer: p.file.layer,
          chunk_type: p.chunkType,
          chunk_name: p.chunkName,
          content: p.content,
          start_line: p.startLine,
          end_line: p.endLine,
        },
      };
    });

    await upsertPoints(collectionName, points);

    // -----------------------------------------------------------------
    // Done
    // -----------------------------------------------------------------
    const totalTokens = prepared.reduce((sum, p) => sum + p.tokenCount, 0);
    const elapsedMs = Date.now() - startTime;

    await prisma.project.update({
      where: { id: projectId },
      data: {
        status: 'READY',
        totalFiles: files.length,
        totalChunks: prepared.length,
        totalTokens,
        qdrantCollection: collectionName,
      },
    });

    await publishProgress({
      projectId,
      phase: 'ready',
      message: `Ready! ${files.length} files, ${prepared.length} chunks indexed.`,
      meta: { files: files.length, chunks: prepared.length, tokens: totalTokens, elapsedMs },
    });

    logger.info(
      { projectId, files: files.length, chunks: prepared.length, tokens: totalTokens, elapsedMs },
      '✅ Ingestion complete'
    );

    return { totalFiles: files.length, totalChunks: prepared.length, totalTokens, elapsedMs, collectionName };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    logger.error({ projectId, err }, '❌ Ingestion failed');

    await prisma.project.update({
      where: { id: projectId },
      data: { status: 'ERROR', errorMessage: message },
    });

    await publishProgress({
      projectId,
      phase: 'error',
      message,
    });

    // Best-effort: remove partial Qdrant collection
    await deleteCollection(projectId).catch(() => undefined);

    throw err;
  } finally {
    if (cleanup) await cleanupWorkDir(sourceDir);
  }
}

async function setStatus(projectId: string, status: 'SCANNING' | 'CHUNKING' | 'EMBEDDING' | 'STORING' | 'READY' | 'ERROR'): Promise<void> {
  await prisma.project.update({
    where: { id: projectId },
    data: { status },
  });
}

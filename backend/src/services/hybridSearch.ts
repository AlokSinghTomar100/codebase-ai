// Hybrid retrieval: dense (Qdrant) + sparse (BM25), fused via Reciprocal Rank Fusion.
//
// RRF (Cormack et al., SIGRR 2009):
//   score(d) = Σ_r  1 / (k + rank_r(d))
// where k=60 is the standard constant.
//
// Why: semantic search fails on exact identifiers ("useStorageState"), BM25 nails them.
// BM25 fails on paraphrases ("user persistence"), dense nails them. Fusion wins both.

import { search as denseSearch, type SearchFilters, type SearchHit } from './vectorStore';
import { bm25Search } from './bm25';
import { prisma } from '../config/prisma';
import { logger } from '../config/logger';

export interface HybridSearchOpts {
  denseLimit?: number;
  sparseLimit?: number;
  focusedFilters?: SearchFilters | null;
  focusedLimit?: number;
  finalLimit?: number;
  rrfK?: number;
}

export interface HybridHit extends SearchHit {
  rrfScore: number;
  sources: { dense?: number; sparse?: number; focused?: number };
}

/**
 * Run dense (general + optional focused) AND sparse BM25 in parallel,
 * then fuse via RRF. Resolves BM25 vector_ids to full hits by looking
 * up the chunk's Qdrant payload via Prisma.
 */
export async function hybridSearch(
  projectId: string,
  collectionName: string,
  queryVector: number[],
  query: string,
  opts: HybridSearchOpts = {}
): Promise<HybridHit[]> {
  const denseLimit = opts.denseLimit ?? 30;
  const sparseLimit = opts.sparseLimit ?? 30;
  const focusedLimit = opts.focusedLimit ?? 15;
  const finalLimit = opts.finalLimit ?? 12;
  const k = opts.rrfK ?? 60;

  // Run everything in parallel — log each independently so a hang is traceable
  const timed = async <T>(label: string, p: Promise<T>): Promise<T> => {
    const t0 = Date.now();
    try {
      const out = await p;
      logger.info({ projectId, label, ms: Date.now() - t0 }, `hybrid: ${label} done`);
      return out;
    } catch (err) {
      logger.error({ projectId, label, ms: Date.now() - t0, err }, `hybrid: ${label} FAILED`);
      throw err;
    }
  };
  const [dense, sparse, focused] = await Promise.all([
    timed('dense', denseSearch(collectionName, queryVector, { limit: denseLimit })),
    timed('sparse', bm25Search(projectId, query, sparseLimit)),
    timed(
      'focused',
      opts.focusedFilters
        ? denseSearch(collectionName, queryVector, { limit: focusedLimit, filters: opts.focusedFilters })
        : Promise.resolve([] as SearchHit[])
    ),
  ]);

  // Index dense results by chunk_id for quick enrichment
  const denseByChunkId = new Map(dense.map((h) => [h.payload.chunk_id, h]));
  const focusedByChunkId = new Map(focused.map((h) => [h.payload.chunk_id, h]));

  // Resolve BM25 vectorIds → chunk_ids, then pull payloads out of dense hits
  // when available (saves a round-trip). For misses, we hydrate from Prisma.
  const sparseVectorIds = sparse.map((s) => s.vectorId);
  const hydrateT0 = Date.now();
  const missingChunkRows = sparseVectorIds.length
    ? await prisma.codeChunk.findMany({
        where: { vectorId: { in: sparseVectorIds } },
        select: {
          id: true,
          vectorId: true,
          content: true,
          chunkType: true,
          chunkName: true,
          startLine: true,
          endLine: true,
          file: {
            select: { path: true, language: true, fileType: true, layer: true },
          },
        },
      })
    : [];
  logger.info(
    { projectId, rows: missingChunkRows.length, ms: Date.now() - hydrateT0 },
    'hybrid: prisma hydrate done'
  );
  const chunkByVectorId = new Map(missingChunkRows.map((c) => [c.vectorId, c]));

  // Initialize fusion map keyed by chunk_id (DB id)
  const fused = new Map<string, HybridHit>();

  const bump = (chunkId: string, hit: SearchHit, rank: number, source: keyof HybridHit['sources']) => {
    const contribution = 1 / (k + rank + 1);
    const existing = fused.get(chunkId);
    if (existing) {
      existing.rrfScore += contribution;
      existing.sources[source] = (existing.sources[source] ?? 0) + 1 / (rank + 1);
    } else {
      fused.set(chunkId, {
        score: hit.score,
        payload: hit.payload,
        rrfScore: contribution,
        sources: { [source]: 1 / (rank + 1) },
      });
    }
  };

  dense.forEach((h, rank) => bump(h.payload.chunk_id, h, rank, 'dense'));
  focused.forEach((h, rank) => bump(h.payload.chunk_id, h, rank, 'focused'));

  sparse.forEach((s, rank) => {
    // Prefer the dense payload if we already have it (it's identical, but saves map lookups)
    let hit = denseByChunkId.get(resolveChunkId(s.vectorId, chunkByVectorId)) ??
      focusedByChunkId.get(resolveChunkId(s.vectorId, chunkByVectorId));
    if (!hit) {
      const row = chunkByVectorId.get(s.vectorId);
      if (!row) return;
      hit = {
        score: s.score,
        payload: {
          chunk_id: row.id,
          file_path: row.file.path,
          file_type: row.file.fileType,
          language: row.file.language,
          layer: row.file.layer,
          chunk_type: row.chunkType,
          chunk_name: row.chunkName,
          content: row.content,
          start_line: row.startLine,
          end_line: row.endLine,
        },
      };
    }
    bump(hit.payload.chunk_id, hit, rank, 'sparse');
  });

  const ordered = [...fused.values()].sort((a, b) => b.rrfScore - a.rrfScore).slice(0, finalLimit);

  logger.debug(
    {
      projectId,
      dense: dense.length,
      sparse: sparse.length,
      focused: focused.length,
      fused: fused.size,
      returned: ordered.length,
    },
    'Hybrid search'
  );

  return ordered;
}

function resolveChunkId(
  vectorId: string,
  byVectorId: Map<string, { id: string }>
): string {
  return byVectorId.get(vectorId)?.id ?? '';
}

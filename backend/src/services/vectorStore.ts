import { getQdrant } from '../config/qdrant';
import {
  EMBEDDING_DIMENSIONS,
  QDRANT_COLLECTION_PREFIX,
  VECTOR_UPSERT_BATCH_SIZE,
  DEFAULT_SEARCH_LIMIT,
  SEARCH_SCORE_THRESHOLD,
} from '../config/constants';
import { logger } from '../config/logger';

export interface VectorPayload {
  chunk_id: string;       // Prisma CodeChunk.id
  file_path: string;
  file_type: string;
  language: string;
  layer: string;
  chunk_type: string;
  chunk_name: string | null;
  content: string;
  start_line: number;
  end_line: number;
}

export interface VectorPoint {
  id: number;             // unsigned integer (Qdrant requirement)
  vector: number[];
  payload: VectorPayload;
}

export interface SearchFilters {
  fileType?: string[];
  language?: string[];
  layer?: string[];
}

export interface SearchHit {
  score: number;
  payload: VectorPayload;
}

// ------------------------------------------------------------------
// Collection management
// ------------------------------------------------------------------

export function collectionNameFor(projectId: string): string {
  // Qdrant collection names: alphanumeric + underscore, max 255 chars
  return `${QDRANT_COLLECTION_PREFIX}${projectId}`.replace(/[^a-zA-Z0-9_]/g, '_');
}

export async function createCollection(projectId: string): Promise<string> {
  const client = getQdrant();
  const name = collectionNameFor(projectId);

  // If exists (from a failed previous attempt), recreate
  const existing = await client.getCollections();
  if (existing.collections.some((c) => c.name === name)) {
    logger.warn({ name }, 'Collection exists — deleting and recreating');
    await client.deleteCollection(name);
  }

  await client.createCollection(name, {
    vectors: {
      size: EMBEDDING_DIMENSIONS,
      distance: 'Cosine',
    },
    optimizers_config: {
      indexing_threshold: 1000,
    },
    hnsw_config: {
      m: 16,
      ef_construct: 100,
    },
  });

  // Payload indexes enable fast filtering during search
  for (const field of ['file_type', 'language', 'layer']) {
    await client.createPayloadIndex(name, {
      field_name: field,
      field_schema: 'keyword',
    });
  }

  logger.info({ name }, '✅ Qdrant collection created');
  return name;
}

export async function deleteCollection(projectId: string): Promise<void> {
  const client = getQdrant();
  const name = collectionNameFor(projectId);
  try {
    await client.deleteCollection(name);
    logger.info({ name }, 'Collection deleted');
  } catch (err) {
    logger.warn({ name, err }, 'Delete collection failed (may not exist)');
  }
}

export async function collectionStats(name: string): Promise<{ pointCount: number; status: string }> {
  const client = getQdrant();
  const info = await client.getCollection(name);
  return {
    pointCount: info.points_count ?? 0,
    status: info.status,
  };
}

// ------------------------------------------------------------------
// Upsert
// ------------------------------------------------------------------

export async function upsertPoints(collectionName: string, points: VectorPoint[]): Promise<void> {
  if (points.length === 0) return;
  const client = getQdrant();

  for (let i = 0; i < points.length; i += VECTOR_UPSERT_BATCH_SIZE) {
    const batch = points.slice(i, i + VECTOR_UPSERT_BATCH_SIZE);
    await client.upsert(collectionName, {
      wait: true,
      points: batch.map((p) => ({
        id: p.id,
        vector: p.vector,
        payload: p.payload as unknown as Record<string, unknown>,
      })),
    });
  }

  logger.debug({ collectionName, count: points.length }, 'Upserted vectors');
}

// ------------------------------------------------------------------
// Search
// ------------------------------------------------------------------

export async function search(
  collectionName: string,
  queryVector: number[],
  opts: { limit?: number; filters?: SearchFilters; scoreThreshold?: number } = {}
): Promise<SearchHit[]> {
  const client = getQdrant();
  const limit = opts.limit ?? DEFAULT_SEARCH_LIMIT;
  const scoreThreshold = opts.scoreThreshold ?? SEARCH_SCORE_THRESHOLD;
  const filter = buildFilter(opts.filters);

  const results = await client.search(collectionName, {
    vector: queryVector,
    limit,
    with_payload: true,
    score_threshold: scoreThreshold,
    ...(filter ? { filter } : {}),
  });

  return results.map((r) => ({
    score: r.score,
    payload: r.payload as unknown as VectorPayload,
  }));
}

function buildFilter(filters?: SearchFilters): object | null {
  if (!filters) return null;
  const must: object[] = [];

  if (filters.fileType?.length) {
    must.push({ key: 'file_type', match: { any: filters.fileType } });
  }
  if (filters.language?.length) {
    must.push({ key: 'language', match: { any: filters.language } });
  }
  if (filters.layer?.length) {
    must.push({ key: 'layer', match: { any: filters.layer } });
  }

  if (must.length === 0) return null;
  return { must };
}

/**
 * Dual-search pattern: run a general search AND an intent-filtered search,
 * then merge results keeping the highest score per unique chunk.
 * Gives better recall for questions where intent is detectable.
 */
export async function dualSearch(
  collectionName: string,
  queryVector: number[],
  focusedFilters: SearchFilters | null,
  opts: { generalLimit?: number; focusedLimit?: number } = {}
): Promise<SearchHit[]> {
  const generalLimit = opts.generalLimit ?? 6;
  const focusedLimit = opts.focusedLimit ?? 4;

  const searches = [search(collectionName, queryVector, { limit: generalLimit })];
  if (focusedFilters) {
    searches.push(search(collectionName, queryVector, { limit: focusedLimit, filters: focusedFilters }));
  }

  const resultsArrays = await Promise.all(searches);

  // Deduplicate by chunk_id, keeping highest score
  const byId = new Map<string, SearchHit>();
  for (const arr of resultsArrays) {
    for (const hit of arr) {
      const existing = byId.get(hit.payload.chunk_id);
      if (!existing || hit.score > existing.score) {
        byId.set(hit.payload.chunk_id, hit);
      }
    }
  }

  return [...byId.values()].sort((a, b) => b.score - a.score);
}

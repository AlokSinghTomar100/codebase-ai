// Cohere Rerank 3.5 — https://cohere.com/blog/rerank-3pt5
//
// One API call, ~100-200ms, typically +15-25% nDCG over raw hybrid ranking.
// Fully optional: disabled via RERANK_ENABLED=false or missing COHERE_API_KEY.
// On any error we transparently fall back to the input order.

import { CohereClient } from 'cohere-ai';
import { env } from '../config/env';
import { logger } from '../config/logger';
import type { HybridHit } from './hybridSearch';

let client: CohereClient | null = null;

function getClient(): CohereClient | null {
  if (!env.RERANK_ENABLED) return null;
  if (!env.COHERE_API_KEY) {
    logger.debug('Rerank disabled: COHERE_API_KEY not set');
    return null;
  }
  if (!client) client = new CohereClient({ token: env.COHERE_API_KEY });
  return client;
}

export interface RerankedHit extends HybridHit {
  rerankScore: number;
  originalRank: number;
}

const MAX_DOC_CHARS = 4000; // Cohere's input limit is generous; this saves bandwidth

/**
 * Rerank hybrid hits via Cohere Rerank 3.5. Returns the same shape plus
 * `rerankScore` and `originalRank`. On any failure, returns the input
 * unchanged (with rerankScore=0, originalRank=i).
 */
export async function rerankHits(
  query: string,
  hits: HybridHit[],
  topN: number = 8
): Promise<RerankedHit[]> {
  if (hits.length === 0) return [];

  // Fallback preserves input ranking by mapping rerankScore to a decreasing proxy
  // so downstream code (which sorts by `score`) still sees a monotonic ordering.
  const fallback = (): RerankedHit[] =>
    hits.slice(0, topN).map((h, i) => ({
      ...h,
      score: 1 / (i + 1),
      rerankScore: 1 / (i + 1),
      originalRank: i,
    }));

  const c = getClient();
  if (!c) return fallback();

  try {
    const documents = hits.map((h) => formatDoc(h));
    const response = await Promise.race([
      c.rerank({
        model: 'rerank-v3.5',
        query,
        documents,
        topN: Math.min(topN, hits.length),
      }),
      new Promise<never>((_, rej) => setTimeout(() => rej(new Error('Cohere rerank timeout (8s)')), 8000)),
    ]);

    // IMPORTANT: overwrite `score` with `rerankScore`. Cohere relevance is a
    // cross-encoder probability in [0,1] — comparable across queries, unlike
    // raw Qdrant cosine/dot-product scores. Downstream code (sources UI,
    // agentic merge) sorts by `score`; keeping the raw Qdrant value here
    // meant those sorts compared apples to oranges across sub-queries.
    const out: RerankedHit[] = response.results.map((r) => ({
      ...hits[r.index],
      score: r.relevanceScore,
      rerankScore: r.relevanceScore,
      originalRank: r.index,
    }));
    logger.debug(
      { inputCount: hits.length, topN, reranked: out.length, top1Score: out[0]?.rerankScore },
      'Reranked'
    );
    return out;
  } catch (err) {
    logger.warn({ err }, 'Cohere rerank failed — falling back to hybrid order');
    return fallback();
  }
}

function formatDoc(hit: HybridHit): string {
  const { file_path, start_line, end_line, chunk_name, content } = hit.payload;
  const label = chunk_name ? ` — ${chunk_name}` : '';
  const snippet = content.length > MAX_DOC_CHARS ? content.slice(0, MAX_DOC_CHARS) + '…' : content;
  return `${file_path}:L${start_line}-L${end_line}${label}\n${snippet}`;
}

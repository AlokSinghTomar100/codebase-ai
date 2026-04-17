import { getOpenAI } from '../config/openai';
import { env } from '../config/env';
import { EMBED_BATCH_SIZE, EMBEDDING_DIMENSIONS } from '../config/constants';
import { logger } from '../config/logger';

// OpenAI limits: 300,000 tokens per request for embeddings endpoint.
// We batch by count (100) AND pre-truncate inputs to ~8000 chars (~2000 tokens)
// so a batch worst-case is ~200K tokens — safely under the limit.
const MAX_INPUT_CHARS = 8000;

export interface EmbedOptions {
  onProgress?: (done: number, total: number) => void;
}

/**
 * Generate embeddings for an array of code chunks with:
 *   - Automatic batching
 *   - "passage:" prefix for asymmetric retrieval quality
 *   - Retry with exponential backoff on rate limits / transient errors
 *   - Progress callbacks
 */
export async function embedPassages(texts: string[], opts: EmbedOptions = {}): Promise<number[][]> {
  if (texts.length === 0) return [];

  const openai = getOpenAI();
  const out: number[][] = new Array(texts.length);

  const prepared = texts.map((t) => `passage: ${t.slice(0, MAX_INPUT_CHARS)}`);

  for (let i = 0; i < prepared.length; i += EMBED_BATCH_SIZE) {
    const batch = prepared.slice(i, i + EMBED_BATCH_SIZE);

    const embeddings = await withRetry(
      async () => {
        const res = await openai.embeddings.create({
          model: env.OPENAI_EMBEDDING_MODEL,
          input: batch,
          encoding_format: 'float',
        });
        return res.data.map((d) => d.embedding);
      },
      { label: `embed batch ${i / EMBED_BATCH_SIZE + 1}` }
    );

    for (let j = 0; j < embeddings.length; j++) {
      out[i + j] = embeddings[j];
    }

    opts.onProgress?.(Math.min(i + batch.length, prepared.length), prepared.length);
  }

  // Sanity-check dimensions on the first vector
  if (out[0] && out[0].length !== EMBEDDING_DIMENSIONS) {
    throw new Error(
      `Embedding dimension mismatch: expected ${EMBEDDING_DIMENSIONS}, got ${out[0].length}. ` +
        `Check OPENAI_EMBEDDING_MODEL (current: ${env.OPENAI_EMBEDDING_MODEL}).`
    );
  }

  return out;
}

/**
 * Embed a single query string with the "query:" prefix for asymmetric retrieval.
 */
export async function embedQuery(question: string): Promise<number[]> {
  const openai = getOpenAI();
  const res = await withRetry(
    () =>
      openai.embeddings.create({
        model: env.OPENAI_EMBEDDING_MODEL,
        input: `query: ${question.slice(0, MAX_INPUT_CHARS)}`,
        encoding_format: 'float',
      }),
    { label: 'embed query' }
  );
  return res.data[0].embedding;
}

// ----------------------------------------------------------
// Retry helper
// ----------------------------------------------------------

interface RetryOpts {
  maxAttempts?: number;
  baseDelayMs?: number;
  label?: string;
}

async function withRetry<T>(fn: () => Promise<T>, opts: RetryOpts = {}): Promise<T> {
  const maxAttempts = opts.maxAttempts ?? 4;
  const baseDelay = opts.baseDelayMs ?? 500;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await fn();
    } catch (err) {
      const status = (err as { status?: number })?.status;
      const retryable = status === 429 || (status !== undefined && status >= 500);
      if (!retryable || attempt === maxAttempts) throw err;

      const delay = baseDelay * Math.pow(2, attempt - 1);
      logger.warn(
        { attempt, maxAttempts, status, label: opts.label, delay },
        'OpenAI call failed — retrying'
      );
      await sleep(delay);
    }
  }
  throw new Error('unreachable');
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

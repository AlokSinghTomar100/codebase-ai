// Pure constants — no env dependency.
// Importing this file does NOT trigger env validation.

export const EMBEDDING_DIMENSIONS = 1536; // text-embedding-3-small
export const MAX_CHUNK_TOKENS = 6000;
export const MIN_CHUNK_CHARS = 50;
export const SEARCH_SCORE_THRESHOLD = 0.2;
export const QDRANT_COLLECTION_PREFIX = 'cb_';
export const EMBED_BATCH_SIZE = 100;
export const VECTOR_UPSERT_BATCH_SIZE = 100;
export const DEFAULT_SEARCH_LIMIT = 8;

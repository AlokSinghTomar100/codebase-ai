// In-memory BM25 index per project.
// We build lazily on first query and cache the engine keyed by projectId.
// Cache is invalidated when the project is re-ingested (see invalidate()).
//
// Why in-memory: works on any Qdrant tier without needing sparse-vector support,
// and the overhead for < 50k chunks is negligible (~50ms build, ~10ms query).

import { prisma } from '../config/prisma';
import { logger } from '../config/logger';

// wink-bm25-text-search ships no types; we wrap behind a minimal interface.
// eslint-disable-next-line @typescript-eslint/no-require-imports
const bm25Factory = require('wink-bm25-text-search') as () => WinkBM25Engine;
// eslint-disable-next-line @typescript-eslint/no-require-imports
const nlp = require('wink-nlp-utils') as WinkNlpUtils;

interface WinkBM25Engine {
  defineConfig: (cfg: { fldWeights: Record<string, number>; bm25Params?: { k1: number; b: number; k: number } }) => void;
  definePrepTasks: (tasks: Array<(s: string) => string | string[]>) => void;
  addDoc: (doc: Record<string, string>, id: string) => void;
  consolidate: () => void;
  search: (q: string, limit?: number) => Array<[string, number]>;
}

interface WinkNlpUtils {
  string: {
    lowerCase: (s: string) => string;
    removeExtraSpaces: (s: string) => string;
    removePunctuations: (s: string) => string;
  };
  tokens: {
    removeWords: (tokens: string[]) => string[];
    stem: (tokens: string[]) => string[];
  };
}

export interface BM25Hit {
  vectorId: string;
  score: number;
}

interface CachedIndex {
  engine: WinkBM25Engine;
  builtAt: number;
  chunkCount: number;
}

const cache = new Map<string, CachedIndex>();

/**
 * Code-aware tokenizer: preserves identifiers (camelCase, snake_case, dots)
 * and expands them into their parts so a query like "find user" can match
 * `findUserByEmail`.
 */
function tokenize(text: string): string[] {
  // 1. Grab raw identifier-like tokens
  const raw = text.match(/[A-Za-z_][A-Za-z0-9_]*/g) ?? [];
  const out: string[] = [];
  for (const tok of raw) {
    out.push(tok.toLowerCase());
    // 2. Split camelCase / snake_case into subwords, also lower
    const parts = tok.split(/(?<=[a-z])(?=[A-Z])|_/).filter((p) => p.length > 1);
    for (const p of parts) out.push(p.toLowerCase());
  }
  return out;
}

function prepText(s: string): string[] {
  return tokenize(s);
}

async function build(projectId: string): Promise<CachedIndex> {
  const startedAt = Date.now();
  const engine = bm25Factory();
  engine.defineConfig({
    fldWeights: { content: 1, chunkName: 2, filePath: 1.5 },
    bm25Params: { k1: 1.2, b: 0.75, k: 1 },
  });
  engine.definePrepTasks([prepText]);

  const chunks = await prisma.codeChunk.findMany({
    where: { file: { projectId } },
    select: {
      vectorId: true,
      content: true,
      chunkName: true,
      file: { select: { path: true } },
    },
  });

  for (const c of chunks) {
    engine.addDoc(
      {
        content: c.content,
        chunkName: c.chunkName ?? '',
        filePath: c.file.path,
      },
      c.vectorId
    );
  }
  engine.consolidate();

  const built: CachedIndex = { engine, builtAt: Date.now(), chunkCount: chunks.length };
  cache.set(projectId, built);
  logger.info({ projectId, chunks: chunks.length, ms: Date.now() - startedAt }, 'BM25 index built');
  return built;
}

export async function bm25Search(projectId: string, query: string, limit: number = 30): Promise<BM25Hit[]> {
  const tokens = tokenize(query);
  if (tokens.length === 0) return [];

  let idx = cache.get(projectId);
  if (!idx) idx = await build(projectId);
  if (idx.chunkCount === 0) return [];

  try {
    const raw = idx.engine.search(query, limit);
    return raw.map(([vectorId, score]) => ({ vectorId, score }));
  } catch (err) {
    logger.warn({ err, projectId }, 'BM25 search failed');
    return [];
  }
}

export function invalidateBM25(projectId: string): void {
  cache.delete(projectId);
}

// Suppress unused warning in bundlers that tree-shake destructured imports.
void nlp;

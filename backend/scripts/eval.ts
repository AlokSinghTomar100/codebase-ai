/**
 * Retrieval-quality eval harness.
 *
 * Measures recall@k / MRR / nDCG@k on a fixed ground-truth dataset, comparing
 * single-shot retrieval (hybrid + rerank) against agentic multi-hop retrieval.
 *
 * Why this exists:
 *   Demo claims about retrieval quality should be measured, not asserted. A
 *   fixed fixture + fixed queries + two modes lets us say "agentic mode yields
 *   +N pp recall@5 on multi-hop questions" with evidence.
 *
 * Flow:
 *   1. Create a throwaway Project row
 *   2. Ingest backend/eval/fixture/ (~22 files, mirrors a real Express+Prisma app)
 *   3. For each query in queries.json:
 *        - run single-shot retrieval, collect top file-paths in order
 *        - run agentic retrieval (stop at 'sources' event; don't invoke answer LLM)
 *        - score both against expectedFiles
 *   4. Aggregate metrics; write backend/eval/latest.json
 *   5. Delete the project + Qdrant collection
 *
 * Run:
 *   npm run eval
 */
import fs from 'fs/promises';
import path from 'path';
import { prisma, connectPrisma, disconnectPrisma } from '../src/config/prisma';
import { closeRedis } from '../src/config/redis';
import { ingestProject } from '../src/services/ingestion';
import { deleteCollection } from '../src/services/vectorStore';
import { answerQuestionStream, type QuerySource } from '../src/services/qa';
import { answerQuestionAgentic } from '../src/services/agenticQA';

// ------------------------------------------------------------------
// Types
// ------------------------------------------------------------------

interface EvalQuery {
  id: string;
  question: string;
  category: 'simple' | 'multi-hop';
  expectedFiles: string[];
  expectsAgenticWin: boolean;
}

interface QueryResult {
  id: string;
  question: string;
  category: 'simple' | 'multi-hop';
  expectedFiles: string[];
  retrievedFiles: string[];
  recallAt5: number;
  recallAt10: number;
  rrFirstHit: number;
  ndcgAt10: number;
  durationMs: number;
}

interface ModeMetrics {
  recallAt5: number;
  recallAt10: number;
  mrr: number;
  ndcgAt10: number;
  avgDurationMs: number;
  perQuery: QueryResult[];
}

interface EvalOutput {
  ranAt: string;
  fixture: { files: number; chunks: number };
  queryCount: number;
  metrics: { single: ModeMetrics; agentic: ModeMetrics };
  delta: {
    recallAt5: number;
    recallAt10: number;
    mrr: number;
    ndcgAt10: number;
    overall: { simpleQueries: number; multiHopQueries: number };
  };
}

// ------------------------------------------------------------------
// Metrics
// ------------------------------------------------------------------

function recallAtK(retrieved: string[], expected: string[], k: number): number {
  if (expected.length === 0) return 0;
  const top = new Set(retrieved.slice(0, k));
  const hits = expected.filter((e) => top.has(e)).length;
  return hits / expected.length;
}

function firstHitRank(retrieved: string[], expected: string[]): number {
  for (let i = 0; i < retrieved.length; i++) {
    if (expected.includes(retrieved[i])) return i + 1;
  }
  return 0;
}

// nDCG@k with binary relevance (1 if in expected, 0 otherwise).
function ndcgAtK(retrieved: string[], expected: string[], k: number): number {
  const expectedSet = new Set(expected);
  let dcg = 0;
  for (let i = 0; i < Math.min(k, retrieved.length); i++) {
    if (expectedSet.has(retrieved[i])) dcg += 1 / Math.log2(i + 2);
  }
  // Ideal DCG: all expected items ranked first, up to k.
  let idcg = 0;
  for (let i = 0; i < Math.min(k, expected.length); i++) {
    idcg += 1 / Math.log2(i + 2);
  }
  return idcg === 0 ? 0 : dcg / idcg;
}

function dedupeFilesByFirstSeen(sources: QuerySource[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const s of sources) {
    if (!seen.has(s.filePath)) {
      seen.add(s.filePath);
      out.push(s.filePath);
    }
  }
  return out;
}

// ------------------------------------------------------------------
// Retrieval drivers — reuse production code paths, stop before the answer LLM.
// ------------------------------------------------------------------

async function retrieveSingle(projectId: string, question: string): Promise<QuerySource[]> {
  for await (const ev of answerQuestionStream(projectId, question)) {
    if (ev.type === 'sources') return ev.sources;
    if (ev.type === 'error') throw new Error(ev.message);
  }
  return [];
}

async function retrieveAgentic(projectId: string, question: string): Promise<QuerySource[]> {
  for await (const ev of answerQuestionAgentic(projectId, question)) {
    if (ev.type === 'sources') return ev.sources;
    if (ev.type === 'error') throw new Error(ev.message);
  }
  return [];
}

// ------------------------------------------------------------------
// Aggregation
// ------------------------------------------------------------------

function aggregate(results: QueryResult[]): ModeMetrics {
  const n = results.length;
  const mean = (sel: (r: QueryResult) => number) =>
    results.reduce((sum, r) => sum + sel(r), 0) / Math.max(1, n);
  return {
    recallAt5: mean((r) => r.recallAt5),
    recallAt10: mean((r) => r.recallAt10),
    mrr: mean((r) => (r.rrFirstHit > 0 ? 1 / r.rrFirstHit : 0)),
    ndcgAt10: mean((r) => r.ndcgAt10),
    avgDurationMs: mean((r) => r.durationMs),
    perQuery: results,
  };
}

// ------------------------------------------------------------------
// Runner
// ------------------------------------------------------------------

async function evalOne(
  projectId: string,
  query: EvalQuery,
  mode: 'single' | 'agentic'
): Promise<QueryResult> {
  const t0 = Date.now();
  const sources =
    mode === 'single'
      ? await retrieveSingle(projectId, query.question)
      : await retrieveAgentic(projectId, query.question);
  const durationMs = Date.now() - t0;

  const retrievedFiles = dedupeFilesByFirstSeen(sources);
  return {
    id: query.id,
    question: query.question,
    category: query.category,
    expectedFiles: query.expectedFiles,
    retrievedFiles: retrievedFiles.slice(0, 15),
    recallAt5: recallAtK(retrievedFiles, query.expectedFiles, 5),
    recallAt10: recallAtK(retrievedFiles, query.expectedFiles, 10),
    rrFirstHit: firstHitRank(retrievedFiles, query.expectedFiles),
    ndcgAt10: ndcgAtK(retrievedFiles, query.expectedFiles, 10),
    durationMs,
  };
}

function printRow(cols: string[], widths: number[]): void {
  console.log(cols.map((c, i) => c.padEnd(widths[i])).join(' │ '));
}

function printTable(metrics: EvalOutput['metrics']): void {
  const widths = [12, 10, 10, 10, 10, 10];
  console.log('\n' + '─'.repeat(80));
  printRow(['mode', 'recall@5', 'recall@10', 'MRR', 'nDCG@10', 'avg ms'], widths);
  console.log('─'.repeat(80));
  for (const [name, m] of [['single', metrics.single], ['agentic', metrics.agentic]] as const) {
    printRow(
      [
        name,
        m.recallAt5.toFixed(3),
        m.recallAt10.toFixed(3),
        m.mrr.toFixed(3),
        m.ndcgAt10.toFixed(3),
        Math.round(m.avgDurationMs).toString(),
      ],
      widths
    );
  }
  console.log('─'.repeat(80));
}

async function main() {
  // Scripts are expected to be run from the backend/ directory
  // (`npm run eval`). Paths resolve against cwd rather than __dirname so this
  // works under tsx regardless of CJS vs ESM emit settings.
  const root = process.cwd();
  const fixtureDir = path.join(root, 'eval/fixture');
  const queriesPath = path.join(root, 'eval/queries.json');
  const outPath = path.join(root, 'eval/latest.json');

  const dataset = JSON.parse(await fs.readFile(queriesPath, 'utf8')) as {
    queries: EvalQuery[];
  };
  const queries = dataset.queries;
  console.log(`Loaded ${queries.length} queries from ${path.relative(root, queriesPath)}`);

  await connectPrisma();

  const project = await prisma.project.create({
    data: { name: '__eval__', description: 'Retrieval-quality eval run (auto-deleted)' },
  });
  console.log(`Created project: ${project.id}`);

  try {
    console.log(`\nIngesting fixture from ${path.relative(root, fixtureDir)} …`);
    const ingest = await ingestProject(project.id, fixtureDir, { cleanup: false });
    console.log(`  ✓ ${ingest.totalFiles} files · ${ingest.totalChunks} chunks`);

    const singleResults: QueryResult[] = [];
    const agenticResults: QueryResult[] = [];

    for (let i = 0; i < queries.length; i++) {
      const q = queries[i];
      process.stdout.write(`[${i + 1}/${queries.length}] ${q.id} ${q.question.slice(0, 60)}… `);
      const s = await evalOne(project.id, q, 'single');
      const a = await evalOne(project.id, q, 'agentic');
      singleResults.push(s);
      agenticResults.push(a);
      console.log(
        `single=${s.recallAt5.toFixed(2)}/${s.recallAt10.toFixed(2)}  agentic=${a.recallAt5.toFixed(2)}/${a.recallAt10.toFixed(2)}`
      );
    }

    const metrics = { single: aggregate(singleResults), agentic: aggregate(agenticResults) };
    printTable(metrics);

    const out: EvalOutput = {
      ranAt: new Date().toISOString(),
      fixture: { files: ingest.totalFiles, chunks: ingest.totalChunks },
      queryCount: queries.length,
      metrics,
      delta: {
        recallAt5: metrics.agentic.recallAt5 - metrics.single.recallAt5,
        recallAt10: metrics.agentic.recallAt10 - metrics.single.recallAt10,
        mrr: metrics.agentic.mrr - metrics.single.mrr,
        ndcgAt10: metrics.agentic.ndcgAt10 - metrics.single.ndcgAt10,
        overall: {
          simpleQueries: queries.filter((q) => q.category === 'simple').length,
          multiHopQueries: queries.filter((q) => q.category === 'multi-hop').length,
        },
      },
    };

    await fs.writeFile(outPath, JSON.stringify(out, null, 2), 'utf8');
    console.log(`\nWrote ${path.relative(root, outPath)}`);
  } finally {
    console.log('\nCleaning up …');
    await deleteCollection(project.id).catch(() => undefined);
    await prisma.project.delete({ where: { id: project.id } }).catch(() => undefined);
    await disconnectPrisma();
    await closeRedis();
  }
}

main().catch((err) => {
  console.error('Fatal:', err);
  process.exit(1);
});

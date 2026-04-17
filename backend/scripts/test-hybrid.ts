/**
 * Move 2 verification — hybrid search (dense + BM25 + RRF).
 *
 * Strategy: build a synthetic codebase where the "gold" file for each query
 * uses an unusual identifier that is unlikely to show up in a paraphrased
 * semantic search. If BM25 fusion works, those queries return the gold file
 * even when pure dense search would not.
 *
 * Run: npm run test:hybrid
 */
import fs from 'fs/promises';
import os from 'os';
import path from 'path';
import { prisma, connectPrisma, disconnectPrisma } from '../src/config/prisma';
import { closeRedis } from '../src/config/redis';
import { ingestProject } from '../src/services/ingestion';
import { hybridSearch } from '../src/services/hybridSearch';
import { search as denseSearch, deleteCollection } from '../src/services/vectorStore';
import { embedQuery } from '../src/services/embedder';

function header(title: string) {
  console.log('\n' + '━'.repeat(70));
  console.log(`  ${title}`);
  console.log('━'.repeat(70));
}

function assert(cond: boolean, msg: string) {
  if (!cond) {
    console.error(`❌ FAIL: ${msg}`);
    process.exitCode = 1;
  } else {
    console.log(`   ✓ ${msg}`);
  }
}

async function buildFakeCodebase(root: string) {
  const files: Record<string, string> = {
    // Identifier-heavy: unlikely to match semantic paraphrases
    'src/hooks/useStorageState.ts': `import { useEffect, useState } from 'react';

export type StorageType = 'local' | 'session';

export function useStorageState<T>(key: string, defaultValue: T, type: StorageType = 'local') {
  const storage = type === 'local' ? localStorage : sessionStorage;
  const [state, setState] = useState<T>(() => {
    const raw = storage.getItem(key);
    return raw ? JSON.parse(raw) : defaultValue;
  });
  useEffect(() => {
    storage.setItem(key, JSON.stringify(state));
  }, [key, state]);
  return [state, setState] as const;
}`,

    'src/services/invoiceService.ts': `export class InvoiceService {
  async createInvoice(userId: string, amount: number) {
    if (amount <= 0) throw new Error('Amount must be positive');
    return { userId, amount, status: 'pending' };
  }
}`,

    'src/middleware/rateLimiter.ts': `import { Request, Response, NextFunction } from 'express';
const attempts = new Map<string, number>();
export function rateLimiter(max: number = 5) {
  return (req: Request, res: Response, next: NextFunction) => {
    const count = (attempts.get(req.ip ?? '') ?? 0) + 1;
    attempts.set(req.ip ?? '', count);
    if (count > max) return res.status(429).json({ error: 'Too many requests' });
    next();
  };
}`,

    'src/services/auth.service.ts': `import bcrypt from 'bcrypt';
export class AuthService {
  async login(email: string, password: string) {
    const hash = await bcrypt.hash(password, 10);
    return { email, hash };
  }
}`,

    'src/utils/formatCurrency.ts': `export function formatCurrency(amount: number, currency: string = 'USD') {
  return new Intl.NumberFormat('en-US', { style: 'currency', currency }).format(amount);
}`,

    'README.md': '# Hybrid Test\n',
  };
  for (const [rel, content] of Object.entries(files)) {
    const full = path.join(root, rel);
    await fs.mkdir(path.dirname(full), { recursive: true });
    await fs.writeFile(full, content);
  }
}

async function main() {
  await connectPrisma();

  header('Setup');
  const project = await prisma.project.create({
    data: { name: 'Move2 Hybrid Test', description: 'Hybrid search verification' },
  });
  const workDir = path.join(os.tmpdir(), `move2-${Date.now()}`);
  await fs.mkdir(workDir, { recursive: true });
  await buildFakeCodebase(workDir);

  try {
    header('Ingest');
    const result = await ingestProject(project.id, workDir, { cleanup: true });
    console.log(`   ${result.totalFiles} files → ${result.totalChunks} chunks`);

    header('Queries: dense-only vs hybrid');
    const queries: Array<{ q: string; gold: string; label: string }> = [
      { q: 'useStorageState', gold: 'useStorageState.ts', label: 'identifier (camelCase)' },
      { q: 'rateLimiter', gold: 'rateLimiter.ts', label: 'identifier' },
      { q: 'formatCurrency', gold: 'formatCurrency.ts', label: 'identifier' },
      { q: 'InvoiceService', gold: 'invoiceService.ts', label: 'class name' },
      { q: 'how do we persist React state across reloads?', gold: 'useStorageState.ts', label: 'paraphrase (dense-friendly)' },
      { q: 'where is the billing logic?', gold: 'invoiceService.ts', label: 'paraphrase (dense-friendly)' },
    ];

    let denseCorrect = 0;
    let hybridCorrect = 0;
    let anyWithSparseSignal = false;

    for (const { q, gold, label } of queries) {
      const vec = await embedQuery(q);
      const [dense, hybrid] = await Promise.all([
        denseSearch(result.collectionName, vec, { limit: 8 }),
        hybridSearch(project.id, result.collectionName, vec, q, { finalLimit: 8 }),
      ]);
      const denseTop = dense[0]?.payload.file_path ?? '(none)';
      const hybridTop = hybrid[0]?.payload.file_path ?? '(none)';
      const denseOK = denseTop.includes(gold);
      const hybridOK = hybridTop.includes(gold);
      if (denseOK) denseCorrect++;
      if (hybridOK) hybridCorrect++;
      const topSources = hybrid[0]?.sources ?? {};
      if (topSources.sparse !== undefined) anyWithSparseSignal = true;
      console.log(`\n   Q: "${q}" [${label}]`);
      console.log(`     dense  top: ${denseTop}  ${denseOK ? '✓' : '✗'}`);
      console.log(
        `     hybrid top: ${hybridTop}  ${hybridOK ? '✓' : '✗'}  (rrf=${hybrid[0]?.rrfScore.toFixed(3)}, sources=${JSON.stringify(topSources)})`
      );
    }

    header('Summary');
    console.log(`   dense-only top-1 correct: ${denseCorrect} / ${queries.length}`);
    console.log(`   hybrid    top-1 correct: ${hybridCorrect} / ${queries.length}`);
    assert(hybridCorrect >= denseCorrect, 'Hybrid is at least as good as dense');
    assert(hybridCorrect >= queries.length - 1, `Hybrid gets ≥ ${queries.length - 1} / ${queries.length} queries right`);
    assert(anyWithSparseSignal, 'BM25 contributed to at least one top-ranked result (sparse signal present)');
  } finally {
    header('Cleanup');
    await deleteCollection(project.id).catch(() => undefined);
    await prisma.project.delete({ where: { id: project.id } }).catch(() => undefined);
    await disconnectPrisma();
    await closeRedis();
  }

  console.log('\n' + '═'.repeat(70));
  if (process.exitCode === 1) console.log('❌ Move 2 tests FAILED');
  else console.log('✅ Move 2 tests PASSED — hybrid search working');
  console.log('═'.repeat(70));
}

main().catch((err) => {
  console.error('Fatal:', err);
  process.exit(1);
});

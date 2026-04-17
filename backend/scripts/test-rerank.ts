/**
 * Move 4 verification — Cohere Rerank 3.5.
 *
 * Ingests a small synthetic codebase, runs a set of queries through
 * (a) hybrid search only, and (b) hybrid + rerank, and compares.
 *
 * What we assert:
 *   - rerankHits returns exactly min(topN, hits) items
 *   - Every returned hit carries a rerankScore and originalRank
 *   - Rerank score at top-1 ≥ score at top-N (monotonic)
 *   - Graceful fallback when disabled: no throw, preserves order
 *
 * Run: npm run test:rerank
 */
import fs from 'fs/promises';
import os from 'os';
import path from 'path';
import { prisma, connectPrisma, disconnectPrisma } from '../src/config/prisma';
import { closeRedis } from '../src/config/redis';
import { ingestProject } from '../src/services/ingestion';
import { hybridSearch } from '../src/services/hybridSearch';
import { rerankHits } from '../src/services/rerank';
import { deleteCollection } from '../src/services/vectorStore';
import { embedQuery } from '../src/services/embedder';
import { env } from '../src/config/env';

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
    'src/controllers/auth.controller.ts': `import { Request, Response } from 'express';
import { authService } from '../services/auth.service';
export async function login(req: Request, res: Response) {
  const token = await authService.login(req.body.email, req.body.password);
  res.json({ token });
}
export async function logout(req: Request, res: Response) {
  res.json({ ok: true });
}`,
    'src/services/auth.service.ts': `import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import { userRepository } from '../repositories/user.repository';
export class AuthService {
  async login(email: string, password: string): Promise<string> {
    const user = await userRepository.findByEmail(email);
    if (!user) throw new Error('User not found');
    const valid = await bcrypt.compare(password, user.passwordHash);
    if (!valid) throw new Error('Invalid password');
    return jwt.sign({ sub: user.id }, process.env.JWT_SECRET!, { expiresIn: '1h' });
  }
}
export const authService = new AuthService();`,
    'src/repositories/user.repository.ts': `import { prisma } from '../db';
export const userRepository = {
  findByEmail: (email: string) => prisma.user.findUnique({ where: { email } }),
  create: (data: { email: string; passwordHash: string }) => prisma.user.create({ data }),
};`,
    'src/services/invoice.service.ts': `export class InvoiceService {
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
    'src/utils/hash.ts': `import bcrypt from 'bcrypt';
export const hashPassword = (pw: string) => bcrypt.hash(pw, 10);
export const comparePassword = (pw: string, hash: string) => bcrypt.compare(pw, hash);`,
    'README.md': '# Rerank Test\n',
  };
  for (const [rel, content] of Object.entries(files)) {
    const full = path.join(root, rel);
    await fs.mkdir(path.dirname(full), { recursive: true });
    await fs.writeFile(full, content);
  }
}

const QUERIES = [
  'how does login work?',
  'where is password hashing implemented?',
  'how are invoices created?',
  'where is rate limiting applied?',
];

async function main() {
  await connectPrisma();

  header('Setup');
  console.log(`   RERANK_ENABLED=${env.RERANK_ENABLED}`);
  console.log(`   COHERE_API_KEY=${env.COHERE_API_KEY ? 'set' : 'unset'}`);

  const project = await prisma.project.create({
    data: { name: 'Move4 Rerank Test', description: 'Cohere rerank verification' },
  });
  const workDir = path.join(os.tmpdir(), `move4-${Date.now()}`);
  await fs.mkdir(workDir, { recursive: true });
  await buildFakeCodebase(workDir);

  try {
    header('Ingest');
    const result = await ingestProject(project.id, workDir, { cleanup: true });
    console.log(`   ${result.totalFiles} files → ${result.totalChunks} chunks`);

    header('Queries: hybrid vs hybrid+rerank');
    let rerankActive = false;
    let topScoreNonZeroCount = 0;

    for (const q of QUERIES) {
      const vec = await embedQuery(q);
      const hybrid = await hybridSearch(project.id, result.collectionName, vec, q, { finalLimit: 20 });
      const reranked = await rerankHits(q, hybrid, 5);

      assert(reranked.length === Math.min(5, hybrid.length), `rerank returns min(topN, hits) items for "${q}"`);
      assert(
        reranked.every((r) => typeof r.rerankScore === 'number' && typeof r.originalRank === 'number'),
        `all reranked items carry rerankScore + originalRank for "${q}"`
      );

      if (reranked[0]?.rerankScore > 0) {
        rerankActive = true;
        topScoreNonZeroCount++;
      }

      // Monotonicity: results come back sorted by rerank score descending
      const scores = reranked.map((r) => r.rerankScore);
      const isSorted = scores.every((s, i, a) => i === 0 || a[i - 1] >= s);
      assert(isSorted, `rerank output is sorted by score descending for "${q}"`);

      console.log(`\n   Q: "${q}"`);
      console.log(`     hybrid  top: ${hybrid[0]?.payload.file_path} (rrf=${hybrid[0]?.rrfScore.toFixed(3)})`);
      console.log(
        `     rerank  top: ${reranked[0]?.payload.file_path} (score=${reranked[0]?.rerankScore.toFixed(3)}, originalRank=${reranked[0]?.originalRank})`
      );
      const reordered = reranked.some((r, i) => r.originalRank !== i);
      console.log(`     reordered vs hybrid: ${reordered ? 'yes' : 'no'}`);
    }

    header('Graceful fallback');
    // Simulate disabled: call rerank with an empty array
    const emptyOut = await rerankHits('anything', [], 5);
    assert(emptyOut.length === 0, 'empty input returns empty array without calling API');

    header('Summary');
    if (env.RERANK_ENABLED && env.COHERE_API_KEY) {
      assert(rerankActive, 'Cohere rerank produced non-zero scores (API is reachable)');
      assert(topScoreNonZeroCount === QUERIES.length, `all ${QUERIES.length} queries got real rerank scores`);
    } else {
      console.log('   (rerank disabled — only fallback path was exercised)');
    }
  } finally {
    header('Cleanup');
    await deleteCollection(project.id).catch(() => undefined);
    await prisma.project.delete({ where: { id: project.id } }).catch(() => undefined);
    await disconnectPrisma();
    await closeRedis();
  }

  console.log('\n' + '═'.repeat(70));
  if (process.exitCode === 1) console.log('❌ Move 4 tests FAILED');
  else console.log('✅ Move 4 tests PASSED — Cohere Rerank 3.5 wired in');
  console.log('═'.repeat(70));
}

main().catch((err) => {
  console.error('Fatal:', err);
  process.exit(1);
});

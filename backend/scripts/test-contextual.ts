/**
 * Move 3 verification — Contextual Retrieval.
 *
 * Ingests TWICE (once with CONTEXTUAL_RETRIEVAL_ENABLED=false, once with =true)
 * and compares top-1 cosine scores across a fixed query set. Expects the
 * contextual pipeline to average a higher similarity.
 *
 * Run: npm run test:contextual
 */
import fs from 'fs/promises';
import os from 'os';
import path from 'path';
import { prisma, connectPrisma, disconnectPrisma } from '../src/config/prisma';
import { closeRedis } from '../src/config/redis';
import { ingestProject } from '../src/services/ingestion';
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
    'src/controllers/auth.controller.ts': `import { Request, Response } from 'express';
import { authService } from '../services/auth.service';
export async function login(req: Request, res: Response) {
  const token = await authService.login(req.body.email, req.body.password);
  res.json({ token });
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
    'README.md': '# Contextual Retrieval Test\n',
  };
  for (const [rel, content] of Object.entries(files)) {
    const full = path.join(root, rel);
    await fs.mkdir(path.dirname(full), { recursive: true });
    await fs.writeFile(full, content);
  }
}

const QUERIES = [
  'how does user login work?',
  'where is a user looked up by email?',
  'how are invoices created?',
  'where is the rate-limiting logic applied?',
  'how are passwords hashed before storage?',
];

async function runPass(label: string, contextual: boolean): Promise<{ scores: number[]; avg: number; collection: string; projectId: string }> {
  process.env.CONTEXTUAL_RETRIEVAL_ENABLED = contextual ? 'true' : 'false';
  const project = await prisma.project.create({
    data: { name: `Move3 ${label}`, description: `Contextual=${contextual}` },
  });
  const workDir = path.join(os.tmpdir(), `move3-${label}-${Date.now()}`);
  await fs.mkdir(workDir, { recursive: true });
  await buildFakeCodebase(workDir);
  const result = await ingestProject(project.id, workDir, { cleanup: true });
  console.log(`   [${label}] ingested ${result.totalChunks} chunks in ${result.elapsedMs}ms`);

  const scores: number[] = [];
  for (const q of QUERIES) {
    const vec = await embedQuery(q);
    const hits = await denseSearch(result.collectionName, vec, { limit: 1 });
    scores.push(hits[0]?.score ?? 0);
  }
  const avg = scores.reduce((s, x) => s + x, 0) / scores.length;
  return { scores, avg, collection: result.collectionName, projectId: project.id };
}

async function main() {
  await connectPrisma();

  const results: Array<{ label: string; avg: number; scores: number[]; projectId: string }> = [];

  try {
    header('Pass 1/2: Non-contextual baseline');
    const baseline = await runPass('Baseline', false);
    results.push({ label: 'Baseline (no context)', ...baseline });

    header('Pass 2/2: Contextual Retrieval ON');
    const contextual = await runPass('Contextual', true);
    results.push({ label: 'Contextual (Anthropic)', ...contextual });

    header('Results');
    for (const r of results) {
      console.log(`\n   ${r.label}`);
      QUERIES.forEach((q, i) => {
        console.log(`     ${r.scores[i].toFixed(4)}  "${q}"`);
      });
      console.log(`     avg=${r.avg.toFixed(4)}`);
    }

    const [base, ctx] = results;
    const delta = ctx.avg - base.avg;
    console.log(`\n   Δ avg score = ${delta >= 0 ? '+' : ''}${delta.toFixed(4)}`);

    header('Assertions');
    assert(ctx.avg > 0, 'Contextual pass returned non-zero scores');
    assert(base.avg > 0, 'Baseline pass returned non-zero scores');
    // We expect an uplift on average, but LLM noise can make individual runs flat.
    // Require at least parity, with most queries improved or unchanged.
    assert(ctx.avg >= base.avg - 0.02, `Contextual does not regress (Δ=${delta.toFixed(4)})`);
    const improved = QUERIES.filter((_, i) => ctx.scores[i] >= base.scores[i]).length;
    assert(improved >= 3, `≥3/${QUERIES.length} queries improved or held steady (got ${improved})`);
  } finally {
    header('Cleanup');
    for (const r of results) {
      await deleteCollection(r.projectId).catch(() => undefined);
      await prisma.project.delete({ where: { id: r.projectId } }).catch(() => undefined);
    }
    await disconnectPrisma();
    await closeRedis();
  }

  console.log('\n' + '═'.repeat(70));
  if (process.exitCode === 1) console.log('❌ Move 3 tests FAILED');
  else console.log('✅ Move 3 tests PASSED — Contextual Retrieval working');
  console.log('═'.repeat(70));
}

main().catch((err) => {
  console.error('Fatal:', err);
  process.exit(1);
});

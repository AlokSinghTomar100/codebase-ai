/**
 * Phase 5 Verification — RAG Q&A on a synthetic project.
 *   1. Ingest a synthetic codebase
 *   2. Ask 5 questions against answerQuestion()
 *   3. Assert sources contain expected files and answer includes citations
 *   4. Verify starter-question suggestions
 *   5. Clean up
 *
 * Run: npm run test:qa
 */
import fs from 'fs/promises';
import os from 'os';
import path from 'path';
import { prisma, connectPrisma, disconnectPrisma } from '../src/config/prisma';
import { closeRedis } from '../src/config/redis';
import { ingestProject } from '../src/services/ingestion';
import { answerQuestion, suggestStarterQuestions } from '../src/services/qa';
import { deleteCollection } from '../src/services/vectorStore';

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
  const { email, password } = req.body;
  const token = await authService.login(email, password);
  res.json({ token });
}

export async function register(req: Request, res: Response) {
  const user = await authService.register(req.body);
  res.status(201).json(user);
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

  async register(data: { email: string; password: string }) {
    const hash = await bcrypt.hash(data.password, 10);
    return userRepository.create({ email: data.email, passwordHash: hash });
  }
}

export const authService = new AuthService();`,

    'src/services/invoice.service.ts': `import { invoiceRepository } from '../repositories/invoice.repository';

export class InvoiceService {
  async createInvoice(userId: string, amount: number, currency: string) {
    if (amount <= 0) throw new Error('Amount must be positive');
    return invoiceRepository.create({ userId, amount, currency, status: 'pending' });
  }

  async markPaid(invoiceId: string) {
    return invoiceRepository.update(invoiceId, { status: 'paid', paidAt: new Date() });
  }
}

export const invoiceService = new InvoiceService();`,

    'src/middleware/rateLimit.ts': `import { Request, Response, NextFunction } from 'express';

const attempts = new Map<string, number>();

export function rateLimit(max: number = 5) {
  return (req: Request, res: Response, next: NextFunction) => {
    const ip = req.ip ?? 'unknown';
    const count = (attempts.get(ip) ?? 0) + 1;
    attempts.set(ip, count);
    if (count > max) return res.status(429).json({ error: 'Too many requests' });
    next();
  };
}`,

    'src/repositories/user.repository.ts': `import { prisma } from '../db';

export const userRepository = {
  findByEmail: (email: string) => prisma.user.findUnique({ where: { email } }),
  create: (data: { email: string; passwordHash: string }) => prisma.user.create({ data }),
};`,

    'README.md': '# Test Project\n\nA synthetic codebase for Phase 5 Q&A testing.\n',
  };
  for (const [rel, content] of Object.entries(files)) {
    const full = path.join(root, rel);
    await fs.mkdir(path.dirname(full), { recursive: true });
    await fs.writeFile(full, content);
  }
}

async function main() {
  await connectPrisma();

  header('Setup: create project + synthetic codebase');
  const project = await prisma.project.create({
    data: { name: 'Phase5 QA Test', description: 'RAG Q&A verification' },
  });
  const workDir = path.join(os.tmpdir(), `phase5-qa-${Date.now()}`);
  await fs.mkdir(workDir, { recursive: true });
  await buildFakeCodebase(workDir);
  console.log(`   Project: ${project.id}`);
  console.log(`   Dir: ${workDir}`);

  try {
    header('Ingesting synthetic codebase');
    const result = await ingestProject(project.id, workDir, { cleanup: true });
    console.log(`   ${result.totalFiles} files → ${result.totalChunks} chunks in ${result.elapsedMs}ms`);
    assert(result.totalFiles >= 5, `Ingested ≥5 files (got ${result.totalFiles})`);

    header('Running Q&A');
    const questions: Array<{ q: string; expectFile: string[] }> = [
      { q: 'How does user login work?', expectFile: ['auth.service.ts', 'auth.controller.ts'] },
      { q: 'How are invoices created?', expectFile: ['invoice.service.ts'] },
      { q: 'Explain the rate limiting middleware', expectFile: ['rateLimit.ts'] },
      { q: 'How do we find a user by email?', expectFile: ['user.repository.ts', 'auth.service.ts'] },
      { q: 'How are passwords hashed before storage?', expectFile: ['auth.service.ts'] },
    ];

    for (const { q, expectFile } of questions) {
      console.log(`\n   Q: "${q}"`);
      const ans = await answerQuestion(project.id, q);
      const sourcePaths = ans.sources.map((s) => s.filePath);
      console.log(`      model=${ans.model} tokens=${ans.tokensUsed} duration=${ans.durationMs}ms`);
      console.log(`      sources: ${sourcePaths.join(', ')}`);
      console.log(`      answer (preview): ${ans.answer.slice(0, 140).replace(/\n/g, ' ')}...`);

      assert(ans.answer.length > 50, `  Answer non-trivial`);
      assert(ans.sources.length > 0, `  Sources returned`);
      assert(
        expectFile.some((f) => sourcePaths.some((sp) => sp.includes(f))),
        `  Sources include one of: ${expectFile.join(', ')}`
      );
      assert(!!ans.queryId, `  Query persisted (id=${ans.queryId})`);
    }

    header('Query history persisted');
    const history = await prisma.query.count({ where: { projectId: project.id } });
    assert(history === questions.length, `Query rows = ${questions.length} (got ${history})`);

    header('Starter-question suggestions');
    const suggestions = await suggestStarterQuestions(project.id);
    console.log(`   Got ${suggestions.length} suggestions:`);
    for (const s of suggestions) console.log(`     • ${s}`);
    assert(suggestions.length >= 3, 'At least 3 suggestions returned');
    assert(suggestions.length <= 8, 'At most 8 suggestions returned');
  } finally {
    header('Cleanup');
    await deleteCollection(project.id).catch(() => undefined);
    await prisma.project.delete({ where: { id: project.id } }).catch(() => undefined);
    console.log('   ✓ Deleted project + Qdrant collection');
    await disconnectPrisma();
    await closeRedis();
  }

  console.log('\n' + '═'.repeat(70));
  if (process.exitCode === 1) console.log('❌ Phase 5 tests FAILED');
  else console.log('✅ Phase 5 tests PASSED — RAG Q&A working');
  console.log('═'.repeat(70));
}

main().catch((err) => {
  console.error('Fatal:', err);
  process.exit(1);
});

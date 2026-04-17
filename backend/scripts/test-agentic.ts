/**
 * Phase 1 verification — agentic multi-hop retrieval.
 *   1. Ingest a small multi-layer codebase
 *   2. Ask a question that benefits from multi-hop ("how does login work, and
 *      where is the token verified on subsequent requests?")
 *   3. Assert: plan fires, ≥1 retrieve event, sources fire before tokens,
 *      ≥3 token chunks, done last, queryId persisted
 *
 * Run: npx tsx scripts/test-agentic.ts
 */
import fs from 'fs/promises';
import os from 'os';
import path from 'path';
import { prisma, connectPrisma, disconnectPrisma } from '../src/config/prisma';
import { closeRedis } from '../src/config/redis';
import { ingestProject } from '../src/services/ingestion';
import { answerQuestionAgentic } from '../src/services/agenticQA';
import type { StreamEvent } from '../src/services/qa';
import { deleteCollection } from '../src/services/vectorStore';

function header(t: string) {
  console.log('\n' + '━'.repeat(70));
  console.log(`  ${t}`);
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

    'src/middleware/auth.middleware.ts': `import jwt from 'jsonwebtoken';
import { Request, Response, NextFunction } from 'express';

// Verifies the JWT on every protected route. Called after the user has logged in.
export function requireAuth(req: Request, res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  if (!header?.startsWith('Bearer ')) return res.status(401).json({ error: 'no token' });
  const token = header.slice('Bearer '.length);
  try {
    const payload = jwt.verify(token, process.env.JWT_SECRET!) as { sub: string };
    (req as any).userId = payload.sub;
    next();
  } catch {
    res.status(401).json({ error: 'invalid token' });
  }
}`,

    'src/repositories/user.repository.ts': `export const userRepository = {
  async findByEmail(email: string) {
    return { id: '1', email, passwordHash: 'hashed' };
  },
};`,

    'README.md': '# Agentic Test\n',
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
    data: { name: 'Phase1 Agentic Test', description: 'multi-hop verification' },
  });
  const workDir = path.join(os.tmpdir(), `phase1-${Date.now()}`);
  await fs.mkdir(workDir, { recursive: true });
  await buildFakeCodebase(workDir);
  console.log(`   Project: ${project.id}`);

  try {
    header('Ingest');
    await ingestProject(project.id, workDir, { cleanup: true });

    header('Agentic query');
    const question =
      'How does user login work, and how is the issued token verified on subsequent requests?';
    const received: StreamEvent[] = [];
    const t0 = Date.now();
    let firstTokenMs: number | null = null;

    for await (const ev of answerQuestionAgentic(project.id, question)) {
      received.push(ev);
      const dt = Date.now() - t0;
      if (ev.type === 'token') {
        if (firstTokenMs === null) firstTokenMs = dt;
        process.stdout.write(ev.delta);
      } else {
        process.stdout.write(`\n   [${ev.type}@${dt}ms] ${JSON.stringify(ev).slice(0, 200)}\n`);
      }
    }

    console.log('\n');
    header('Assertions');
    const planEvents = received.filter((e) => e.type === 'plan');
    const retrieveEvents = received.filter((e) => e.type === 'retrieved');
    const sourcesEvent = received.find((e) => e.type === 'sources');
    const tokenCount = received.filter((e) => e.type === 'token').length;
    const last = received[received.length - 1];

    assert(planEvents.length >= 1, `≥1 plan event (got ${planEvents.length})`);
    assert(
      planEvents[0].type === 'plan' && planEvents[0].plan.subQueries.length >= 1,
      `First plan has ≥1 sub-query`
    );
    assert(retrieveEvents.length >= 1, `≥1 retrieved event (got ${retrieveEvents.length})`);
    assert(!!sourcesEvent, `sources event fires`);
    assert(
      !!sourcesEvent &&
        received.indexOf(sourcesEvent) < received.findIndex((e) => e.type === 'token'),
      `sources fires before first token`
    );
    assert(tokenCount >= 3, `≥3 token chunks (got ${tokenCount})`);
    assert(last.type === 'done', `terminal event is 'done' (got ${last.type})`);
    assert(last.type === 'done' && !!last.queryId, `query persisted with id`);
    assert(firstTokenMs !== null && firstTokenMs < 30_000, `first token < 30s (got ${firstTokenMs}ms)`);

    if (last.type === 'done') {
      const saved = await prisma.query.findUnique({ where: { id: last.queryId } });
      assert(!!saved, `query row fetched from DB`);
      assert((saved?.answer.length ?? 0) > 40, `saved answer has content`);
    }
  } finally {
    header('Cleanup');
    await deleteCollection(project.id).catch(() => undefined);
    await prisma.project.delete({ where: { id: project.id } }).catch(() => undefined);
    await disconnectPrisma();
    await closeRedis();
  }

  console.log('\n' + '═'.repeat(70));
  if (process.exitCode === 1) console.log('❌ Phase 1 tests FAILED');
  else console.log('✅ Phase 1 tests PASSED — agentic multi-hop working');
  console.log('═'.repeat(70));
}

main().catch((err) => {
  console.error('Fatal:', err);
  process.exit(1);
});

/**
 * Move 1 verification — streaming Q&A.
 *   1. Ingest synthetic codebase
 *   2. Stream an answer via answerQuestionStream()
 *   3. Assert: sources fire first, ≥ 3 token chunks, done last, persisted queryId
 *   4. Clean up
 *
 * Run: npm run test:qa:stream
 */
import fs from 'fs/promises';
import os from 'os';
import path from 'path';
import { prisma, connectPrisma, disconnectPrisma } from '../src/config/prisma';
import { closeRedis } from '../src/config/redis';
import { ingestProject } from '../src/services/ingestion';
import { answerQuestionStream, type StreamEvent } from '../src/services/qa';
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

    'README.md': '# Streaming Test\n',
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
    data: { name: 'Move1 Stream Test', description: 'Streaming Q&A verification' },
  });
  const workDir = path.join(os.tmpdir(), `move1-${Date.now()}`);
  await fs.mkdir(workDir, { recursive: true });
  await buildFakeCodebase(workDir);
  console.log(`   Project: ${project.id}`);

  try {
    header('Ingest');
    await ingestProject(project.id, workDir, { cleanup: true });

    header('Stream a question');
    const received: StreamEvent[] = [];
    const tTokens: number[] = [];
    const t0 = Date.now();
    let firstTokenMs: number | null = null;

    for await (const ev of answerQuestionStream(project.id, 'How does user login work?')) {
      const dt = Date.now() - t0;
      received.push(ev);
      if (ev.type === 'token') {
        if (firstTokenMs === null) firstTokenMs = dt;
        tTokens.push(dt);
        process.stdout.write(ev.delta);
      } else {
        process.stdout.write(`\n   [event:${ev.type}@${dt}ms]\n`);
      }
    }

    console.log('\n');
    header('Assertions');
    const first = received[0];
    const last = received[received.length - 1];
    const tokenCount = received.filter((e) => e.type === 'token').length;

    assert(first.type === 'sources', `First event is 'sources' (got ${first.type})`);
    assert(
      first.type === 'sources' && first.sources.length > 0,
      `Sources list non-empty`
    );
    assert(tokenCount >= 3, `Received ≥3 token chunks (got ${tokenCount})`);
    assert(last.type === 'done', `Terminal event is 'done' (got ${last.type})`);
    assert(last.type === 'done' && !!last.queryId, `Query persisted with id`);
    assert(firstTokenMs !== null && firstTokenMs < 5000, `First token < 5s (got ${firstTokenMs}ms)`);

    if (last.type === 'done') {
      const saved = await prisma.query.findUnique({ where: { id: last.queryId } });
      assert(!!saved, `Query row fetched from DB`);
      assert((saved?.answer.length ?? 0) > 40, `Saved answer has content`);
    }
  } finally {
    header('Cleanup');
    await deleteCollection(project.id).catch(() => undefined);
    await prisma.project.delete({ where: { id: project.id } }).catch(() => undefined);
    await disconnectPrisma();
    await closeRedis();
  }

  console.log('\n' + '═'.repeat(70));
  if (process.exitCode === 1) console.log('❌ Move 1 tests FAILED');
  else console.log('✅ Move 1 tests PASSED — streaming Q&A working');
  console.log('═'.repeat(70));
}

main().catch((err) => {
  console.error('Fatal:', err);
  process.exit(1);
});

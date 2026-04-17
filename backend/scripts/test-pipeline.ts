/**
 * Phase 4 Verification — full ingestion pipeline on a synthetic project.
 *   1. Create a Project row in Neon
 *   2. Build a fake codebase in a temp dir (mixed languages)
 *   3. Run ingestProject()
 *   4. Verify DB rows, Qdrant points, and run a semantic search
 *   5. Subscribe to progress events and assert they were published
 *   6. Clean up
 *
 * Requires all 4 cloud services live.
 * Run: npm run test:pipeline
 */
import fs from 'fs/promises';
import os from 'os';
import path from 'path';
import { prisma, connectPrisma, disconnectPrisma } from '../src/config/prisma';
import { closeRedis } from '../src/config/redis';
import { ingestProject } from '../src/services/ingestion';
import { subscribeProgress, type ProgressEvent } from '../src/services/progress';
import { search, collectionStats, deleteCollection } from '../src/services/vectorStore';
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

// ----- Synthetic multi-language codebase ------------------------
async function buildFakeCodebase(root: string) {
  const files: Record<string, string> = {
    'src/controllers/auth.ts': `import { Request, Response } from 'express';
import { authService } from '../services/auth.service';

export async function login(req: Request, res: Response) {
  const { email, password } = req.body;
  try {
    const token = await authService.login(email, password);
    res.json({ token });
  } catch (err) {
    res.status(401).json({ error: 'Invalid credentials' });
  }
}

export async function logout(req: Request, res: Response) {
  await authService.logout((req as any).user.id);
  res.status(204).end();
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
    return this.generateToken(user.id);
  }

  async logout(userId: string): Promise<void> {
    // invalidate session
  }

  private generateToken(userId: string): string {
    return jwt.sign({ sub: userId }, process.env.JWT_SECRET!, { expiresIn: '1h' });
  }
}

export const authService = new AuthService();`,

    'src/repositories/user.repository.py': `from typing import Optional
from sqlalchemy.orm import Session
from models.user import User

class UserRepository:
    def __init__(self, db: Session):
        self.db = db

    def find_by_email(self, email: str) -> Optional[User]:
        return self.db.query(User).filter(User.email == email).first()

    def create_user(self, email: str, password_hash: str) -> User:
        user = User(email=email, password_hash=password_hash)
        self.db.add(user)
        self.db.commit()
        return user`,

    'src/middleware/rate-limit.ts': `import { Request, Response, NextFunction } from 'express';

const attempts = new Map<string, number>();

export function rateLimit(max: number = 5) {
  return (req: Request, res: Response, next: NextFunction) => {
    const ip = req.ip ?? 'unknown';
    const count = (attempts.get(ip) ?? 0) + 1;
    attempts.set(ip, count);
    if (count > max) {
      return res.status(429).json({ error: 'Too many requests' });
    }
    next();
  };
}`,

    'src/utils/email.ts': `export async function sendWelcomeEmail(to: string, name: string): Promise<void> {
  console.log('Sending email to', to, 'name=', name);
}

export async function sendPasswordResetEmail(to: string, resetToken: string): Promise<void> {
  console.log('Sending reset email to', to);
}`,

    'README.md': '# Test Project\n\nA synthetic codebase for testing the ingestion pipeline.\n',
  };

  for (const [rel, content] of Object.entries(files)) {
    const full = path.join(root, rel);
    await fs.mkdir(path.dirname(full), { recursive: true });
    await fs.writeFile(full, content);
  }
}

// ----------------------------------------------------------------
async function main() {
  await connectPrisma();

  header('Setup: create project + synthetic codebase');
  const project = await prisma.project.create({
    data: { name: 'Phase4 Test Project', description: 'Synthetic ingestion test' },
  });
  console.log(`   Project ID: ${project.id}`);

  const workDir = path.join(os.tmpdir(), `phase4-test-${Date.now()}`);
  await fs.mkdir(workDir, { recursive: true });
  await buildFakeCodebase(workDir);
  console.log(`   Codebase built at ${workDir}`);

  // Subscribe to progress events BEFORE starting ingestion
  const events: ProgressEvent[] = [];
  const unsubscribe = await subscribeProgress(project.id, (e) => {
    events.push(e);
    console.log(`   [event] phase=${e.phase} ${e.message}`);
  });

  try {
    header('Run ingestion pipeline');
    const result = await ingestProject(project.id, workDir, { cleanup: true });
    console.log(`   Files: ${result.totalFiles}`);
    console.log(`   Chunks: ${result.totalChunks}`);
    console.log(`   Tokens: ${result.totalTokens}`);
    console.log(`   Elapsed: ${result.elapsedMs}ms`);
    console.log(`   Collection: ${result.collectionName}`);

    assert(result.totalFiles === 6, `Ingested 6 files (got ${result.totalFiles})`);
    assert(result.totalChunks >= 6, `Produced ≥6 chunks (got ${result.totalChunks})`);

    // Give Redis a moment to deliver events
    await new Promise((r) => setTimeout(r, 500));

    header('Verify progress events were published');
    const phases = new Set(events.map((e) => e.phase));
    console.log(`   Received ${events.length} events across phases: ${[...phases].join(', ')}`);
    assert(phases.has('scanning'), 'scanning phase published');
    assert(phases.has('chunking'), 'chunking phase published');
    assert(phases.has('embedding'), 'embedding phase published');
    assert(phases.has('storing'), 'storing phase published');
    assert(phases.has('ready'), 'ready phase published');

    header('Verify DB state');
    const dbProject = await prisma.project.findUnique({ where: { id: project.id } });
    assert(dbProject?.status === 'READY', `Project status = READY (got ${dbProject?.status})`);
    assert(dbProject?.totalFiles === 6, 'Project.totalFiles = 6');
    assert(!!dbProject?.qdrantCollection, 'qdrantCollection set');

    const fileCount = await prisma.codeFile.count({ where: { projectId: project.id } });
    assert(fileCount === 6, `CodeFile count = 6 (got ${fileCount})`);

    const chunkCount = await prisma.codeChunk.count({
      where: { file: { projectId: project.id } },
    });
    assert(chunkCount === result.totalChunks, `CodeChunk count matches (${chunkCount})`);

    header('Verify Qdrant state');
    const stats = await collectionStats(result.collectionName);
    console.log(`   Points: ${stats.pointCount}, status: ${stats.status}`);
    assert(stats.pointCount === result.totalChunks, 'Qdrant point count matches chunk count');

    header('Semantic search through the pipeline');
    const queries: Array<{ q: string; anyOf: string[] }> = [
      { q: 'how does user login work?', anyOf: ['auth.ts', 'auth.service.ts'] },
      { q: 'rate limiting middleware', anyOf: ['rate-limit.ts'] },
      { q: 'find user by email in database', anyOf: ['user.repository.py'] },
      { q: 'send welcome email to new users', anyOf: ['email.ts'] },
    ];
    for (const { q, anyOf } of queries) {
      const vec = await embedQuery(q);
      const results = await search(result.collectionName, vec, { limit: 3 });
      console.log(`   Q: "${q}"`);
      for (const h of results) {
        console.log(`     score=${h.score.toFixed(3)}  ${h.payload.file_path}  (${h.payload.chunk_name})`);
      }
      const topPath = results[0]?.payload.file_path ?? '';
      assert(
        anyOf.some((f) => topPath.includes(f)),
        `Top result for "${q}" matches one of: ${anyOf.join(', ')}`
      );
    }
  } finally {
    await unsubscribe();

    header('Cleanup');
    await deleteCollection(project.id).catch(() => undefined);
    await prisma.project.delete({ where: { id: project.id } }).catch(() => undefined);
    console.log('   ✓ Deleted project, chunks, files, and Qdrant collection');

    await disconnectPrisma();
    await closeRedis();
  }

  console.log('\n' + '═'.repeat(70));
  if (process.exitCode === 1) {
    console.log('❌ Phase 4 tests FAILED');
  } else {
    console.log('✅ Phase 4 tests PASSED — full pipeline working');
  }
  console.log('═'.repeat(70));
}

main().catch((err) => {
  console.error('Fatal:', err);
  process.exit(1);
});

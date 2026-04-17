/**
 * Move 5 verification — Mermaid architecture diagram generator.
 *
 * Ingests a multi-layer fake codebase, calls generateArchitectureDiagram,
 * and asserts the output is a well-formed Mermaid `graph TD` block
 * referencing the known layers and components.
 *
 * Run: npm run test:diagram
 */
import fs from 'fs/promises';
import os from 'os';
import path from 'path';
import { prisma, connectPrisma, disconnectPrisma } from '../src/config/prisma';
import { closeRedis } from '../src/config/redis';
import { ingestProject } from '../src/services/ingestion';
import { generateArchitectureDiagram } from '../src/services/diagram';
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
    'src/controllers/auth.controller.ts': `export class AuthController {
  constructor(private service: any) {}
  async login() { return this.service.login(); }
}`,
    'src/controllers/user.controller.ts': `export class UserController {
  constructor(private repo: any) {}
  async get() { return this.repo.find(); }
}`,
    'src/services/auth.service.ts': `export class AuthService {
  async login() { return 'token'; }
}`,
    'src/services/user.service.ts': `export class UserService {
  async find() { return []; }
}`,
    'src/repositories/user.repository.ts': `export class UserRepository {
  async findAll() { return []; }
}`,
    'src/db/prisma.ts': `export const prisma = {};`,
    'src/middleware/auth.middleware.ts': `export function authMiddleware() {}`,
    'README.md': '# Diagram Test\n',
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
    data: { name: 'Move5 Diagram Test', description: 'Mermaid diagram verification' },
  });
  const workDir = path.join(os.tmpdir(), `move5-${Date.now()}`);
  await fs.mkdir(workDir, { recursive: true });
  await buildFakeCodebase(workDir);

  try {
    header('Ingest');
    const ing = await ingestProject(project.id, workDir, { cleanup: true });
    console.log(`   ${ing.totalFiles} files → ${ing.totalChunks} chunks`);

    header('Generate diagram');
    const diagram = await generateArchitectureDiagram(project.id);

    console.log('\n--- MERMAID ---');
    console.log(diagram.mermaid);
    console.log('--- /MERMAID ---\n');
    console.log(`   model=${diagram.model}  durationMs=${diagram.durationMs}`);
    console.log(`   layers=${diagram.stats.layers.join(',')}`);

    header('Assertions');
    assert(typeof diagram.mermaid === 'string' && diagram.mermaid.length > 0, 'mermaid field is non-empty');
    assert(/^(graph|flowchart)\s+(TD|TB|LR|BT|RL)/im.test(diagram.mermaid), 'starts with graph/flowchart directive');
    assert(diagram.markdown.startsWith('```mermaid\n'), 'markdown wraps mermaid fence');
    assert(diagram.markdown.endsWith('```'), 'markdown closes fence');
    const nodeCount = (diagram.mermaid.match(/^\s*[A-Za-z0-9_]+[\[\(\{]/gm) ?? []).length;
    console.log(`   node count (approx): ${nodeCount}`);
    assert(nodeCount >= 3, 'at least 3 nodes rendered');
    assert(nodeCount <= 30, 'not a gigantic unreadable graph (≤30 nodes)');
    assert(diagram.stats.layers.length >= 2, 'stats report multiple layers');
  } finally {
    header('Cleanup');
    await deleteCollection(project.id).catch(() => undefined);
    await prisma.project.delete({ where: { id: project.id } }).catch(() => undefined);
    await disconnectPrisma();
    await closeRedis();
  }

  console.log('\n' + '═'.repeat(70));
  if (process.exitCode === 1) console.log('❌ Move 5 tests FAILED');
  else console.log('✅ Move 5 tests PASSED — Mermaid diagram generator working');
  console.log('═'.repeat(70));
}

main().catch((err) => {
  console.error('Fatal:', err);
  process.exit(1);
});

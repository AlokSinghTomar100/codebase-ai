/**
 * Phase 1 Verification — tests all cloud service connections.
 * Run: npm run test:connections
 */
import { connectPrisma, disconnectPrisma, prisma } from '../src/config/prisma';
import { pingQdrant } from '../src/config/qdrant';
import { pingRedis, closeRedis } from '../src/config/redis';
import { pingOpenAI } from '../src/config/openai';
import { logger } from '../src/config/logger';

interface TestResult {
  name: string;
  ok: boolean;
  detail?: string;
  error?: string;
}

async function run(name: string, fn: () => Promise<unknown>): Promise<TestResult> {
  try {
    const detail = await fn();
    return { name, ok: true, detail: JSON.stringify(detail) };
  } catch (err) {
    const error = err instanceof Error ? err.message : String(err);
    return { name, ok: false, error };
  }
}

async function main() {
  logger.info('🔌 Running Phase 1 connection tests...\n');

  const results: TestResult[] = [];

  // 1. Neon / Prisma
  results.push(
    await run('Neon (Prisma)', async () => {
      await connectPrisma();
      const row = await prisma.$queryRaw<Array<{ now: Date }>>`SELECT NOW() as now`;
      return { serverTime: row[0].now };
    })
  );

  // 2. Qdrant
  results.push(await run('Qdrant Cloud', pingQdrant));

  // 3. Redis
  results.push(await run('Redis Cloud', pingRedis));

  // 4. OpenAI
  results.push(await run('OpenAI', pingOpenAI));

  // Summary
  console.log('\n' + '═'.repeat(60));
  console.log('CONNECTION TEST RESULTS');
  console.log('═'.repeat(60));
  for (const r of results) {
    const icon = r.ok ? '✅' : '❌';
    console.log(`${icon} ${r.name.padEnd(20)} ${r.ok ? r.detail : r.error}`);
  }
  console.log('═'.repeat(60));

  await disconnectPrisma();
  await closeRedis();

  const allOk = results.every((r) => r.ok);
  if (!allOk) {
    logger.error('❌ Some connections failed. Check .env and cloud credentials.');
    process.exit(1);
  }
  logger.info('🎉 All cloud services connected.');
  process.exit(0);
}

main().catch((err) => {
  logger.error({ err }, 'Fatal');
  process.exit(1);
});

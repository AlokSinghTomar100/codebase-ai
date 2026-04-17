/**
 * Phase 3 Verification — embedder + vector store end-to-end.
 *   1. Create a Qdrant collection
 *   2. Embed 6 code chunks
 *   3. Upsert them
 *   4. Run similarity searches
 *   5. Verify ranking makes semantic sense
 *   6. Clean up
 *
 * Requires live OpenAI + Qdrant credentials.
 * Run: npm run test:embeddings
 */
import { embedPassages, embedQuery } from '../src/services/embedder';
import {
  createCollection,
  deleteCollection,
  upsertPoints,
  search,
  dualSearch,
  collectionStats,
  type VectorPoint,
} from '../src/services/vectorStore';
import { pingQdrant } from '../src/config/qdrant';
import { pingOpenAI } from '../src/config/openai';

const TEST_PROJECT_ID = 'phase3test' + Math.random().toString(36).slice(2, 8);

const CHUNKS: Array<{ content: string; file_path: string; file_type: string; language: string; layer: string; chunk_type: string; chunk_name: string }> = [
  {
    content: `export async function authenticateUser(email: string, password: string) {
  const user = await db.user.findUnique({ where: { email } });
  if (!user) throw new Error('User not found');
  const valid = await bcrypt.compare(password, user.passwordHash);
  if (!valid) throw new Error('Invalid password');
  return generateJwtToken(user.id);
}`,
    file_path: 'src/services/auth.ts',
    file_type: 'service',
    language: 'typescript',
    layer: 'business',
    chunk_type: 'FUNCTION',
    chunk_name: 'authenticateUser',
  },
  {
    content: `export function authMiddleware(req: Request, res: Response, next: NextFunction) {
  const token = req.headers.authorization?.replace('Bearer ', '');
  if (!token) return res.status(401).json({ error: 'No token' });
  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET!);
    req.user = decoded;
    next();
  } catch { res.status(401).json({ error: 'Invalid token' }); }
}`,
    file_path: 'src/middleware/auth.ts',
    file_type: 'middleware',
    language: 'typescript',
    layer: 'api',
    chunk_type: 'FUNCTION',
    chunk_name: 'authMiddleware',
  },
  {
    content: `model User {
  id           String   @id @default(cuid())
  email        String   @unique
  passwordHash String
  createdAt    DateTime @default(now())
}`,
    file_path: 'prisma/schema.prisma',
    file_type: 'schema',
    language: 'plaintext',
    layer: 'data',
    chunk_type: 'CLASS',
    chunk_name: 'User',
  },
  {
    content: `export async function createInvoice(customerId: string, lineItems: LineItem[]): Promise<Invoice> {
  const total = lineItems.reduce((sum, li) => sum + li.price * li.quantity, 0);
  const invoice = await db.invoice.create({
    data: { customerId, total, lineItems: { create: lineItems } }
  });
  await sendInvoiceEmail(invoice);
  return invoice;
}`,
    file_path: 'src/services/billing.ts',
    file_type: 'service',
    language: 'typescript',
    layer: 'business',
    chunk_type: 'FUNCTION',
    chunk_name: 'createInvoice',
  },
  {
    content: `export function calculateShippingCost(weight: number, zone: number): number {
  const baseRate = 5.99;
  const weightFee = weight * 0.5;
  const zoneFee = zone * 2.0;
  return baseRate + weightFee + zoneFee;
}`,
    file_path: 'src/utils/shipping.ts',
    file_type: 'util',
    language: 'typescript',
    layer: 'infrastructure',
    chunk_type: 'FUNCTION',
    chunk_name: 'calculateShippingCost',
  },
  {
    content: `describe('UserController', () => {
  it('should return 401 when token is missing', async () => {
    const res = await request(app).get('/api/users/me');
    expect(res.status).toBe(401);
  });
  it('should return user data when token is valid', async () => {
    const token = await loginTestUser();
    const res = await request(app).get('/api/users/me').set('Authorization', 'Bearer ' + token);
    expect(res.status).toBe(200);
  });
});`,
    file_path: 'tests/userController.test.ts',
    file_type: 'test',
    language: 'typescript',
    layer: 'test',
    chunk_type: 'MODULE',
    chunk_name: 'UserController tests',
  },
];

function header(title: string) {
  console.log('\n' + '━'.repeat(70));
  console.log(`  ${title}`);
  console.log('━'.repeat(70));
}

function assert(cond: boolean, msg: string): void {
  if (!cond) {
    console.error(`❌ FAIL: ${msg}`);
    process.exitCode = 1;
  } else {
    console.log(`   ✓ ${msg}`);
  }
}

async function main() {
  header('Pre-flight: ping cloud services');
  await pingOpenAI();
  await pingQdrant();

  header(`Create collection for project "${TEST_PROJECT_ID}"`);
  const collectionName = await createCollection(TEST_PROJECT_ID);
  console.log(`   Collection: ${collectionName}`);

  try {
    header('Embed 6 code chunks');
    const t0 = Date.now();
    const embeddings = await embedPassages(
      CHUNKS.map((c) => c.content),
      {
        onProgress: (done, total) => {
          if (done === total) console.log(`   Embedded ${done}/${total} chunks`);
        },
      }
    );
    const elapsed = Date.now() - t0;
    console.log(`   ⏱  Embedding took ${elapsed}ms`);
    assert(embeddings.length === 6, 'All 6 chunks embedded');
    assert(embeddings[0].length === 1536, 'Vectors have 1536 dimensions');

    header('Upsert vectors to Qdrant');
    const points: VectorPoint[] = CHUNKS.map((c, i) => ({
      id: i + 1,
      vector: embeddings[i],
      payload: {
        chunk_id: `chunk_${i}`,
        file_path: c.file_path,
        file_type: c.file_type,
        language: c.language,
        layer: c.layer,
        chunk_type: c.chunk_type,
        chunk_name: c.chunk_name,
        content: c.content,
        start_line: 1,
        end_line: c.content.split('\n').length,
      },
    }));
    await upsertPoints(collectionName, points);
    const stats = await collectionStats(collectionName);
    console.log(`   Collection has ${stats.pointCount} points, status=${stats.status}`);
    assert(stats.pointCount === 6, 'Qdrant reports 6 stored points');

    header('Semantic search: "how does user login work?"');
    const q1 = await embedQuery('how does user login work?');
    const r1 = await search(collectionName, q1, { limit: 3 });
    for (const hit of r1) {
      console.log(`   score=${hit.score.toFixed(3)}  ${hit.payload.file_path}  (${hit.payload.chunk_name})`);
    }
    assert(r1.length > 0, 'Returned at least one result');
    assert(
      r1[0].payload.chunk_name === 'authenticateUser' || r1[0].payload.chunk_name === 'authMiddleware',
      'Top result is an auth-related function'
    );

    header('Semantic search: "where are invoices generated?"');
    const q2 = await embedQuery('where are invoices generated?');
    const r2 = await search(collectionName, q2, { limit: 3 });
    for (const hit of r2) {
      console.log(`   score=${hit.score.toFixed(3)}  ${hit.payload.file_path}  (${hit.payload.chunk_name})`);
    }
    assert(r2.length > 0, 'Returned at least one result');
    assert(r2[0].payload.chunk_name === 'createInvoice', 'Top result is createInvoice');

    header('Filtered search: test files only');
    const q3 = await embedQuery('authorization token testing');
    const r3 = await search(collectionName, q3, { limit: 3, filters: { fileType: ['test'] } });
    for (const hit of r3) {
      console.log(`   score=${hit.score.toFixed(3)}  ${hit.payload.file_path}  (type=${hit.payload.file_type})`);
    }
    assert(r3.every((h) => h.payload.file_type === 'test'), 'Filter returns only test files');

    header('Dual search: general + middleware-focused');
    const q4 = await embedQuery('authentication middleware');
    const r4 = await dualSearch(collectionName, q4, { fileType: ['middleware', 'service'] });
    for (const hit of r4) {
      console.log(`   score=${hit.score.toFixed(3)}  ${hit.payload.file_path}  (${hit.payload.chunk_name})`);
    }
    assert(r4.length > 0, 'Dual search returned results');
    assert(
      r4.slice(0, 2).some((h) => h.payload.chunk_name === 'authMiddleware'),
      'Middleware surfaces in top results'
    );

    header('Score threshold: irrelevant query should return few/no results');
    const q5 = await embedQuery('how to cook pasta carbonara');
    const r5 = await search(collectionName, q5, { limit: 10 });
    console.log(`   ${r5.length} results above threshold for irrelevant query`);
    for (const hit of r5) {
      console.log(`     score=${hit.score.toFixed(3)}  ${hit.payload.file_path}`);
    }
    assert(r5.length <= 3, 'Irrelevant queries return few results (threshold working)');

    console.log('\n' + '═'.repeat(70));
    if (process.exitCode === 1) {
      console.log('❌ Phase 3 tests FAILED');
    } else {
      console.log('✅ Phase 3 tests PASSED — embedder + Qdrant working correctly');
    }
    console.log('═'.repeat(70));
  } finally {
    header('Cleanup: delete test collection');
    await deleteCollection(TEST_PROJECT_ID);
    console.log('   ✓ Cleaned up');
  }
}

main()
  .then(() => process.exit(process.exitCode ?? 0))
  .catch((err) => {
    console.error('Fatal:', err);
    process.exit(1);
  });

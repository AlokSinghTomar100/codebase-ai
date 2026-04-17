/**
 * Phase 2 Verification — AST chunker + scanner.
 * Tests:
 *   1. TypeScript file with classes + functions
 *   2. Python file with classes + methods
 *   3. Ruby file with modules + classes
 *   4. Plain text (fallback)
 *   5. Small file (single chunk)
 *   6. Scanner on a mini synthetic project
 *
 * Run: npm run test:chunker
 */
import fs from 'fs/promises';
import os from 'os';
import path from 'path';
import { chunkSource } from '../src/services/chunker';
import { scanDirectory } from '../src/services/scanner';
import { detectLanguage, detectFileType, detectLayer } from '../src/utils/fileType';

const TS_SAMPLE = `
import { User } from './types';

interface AuthService {
  login(email: string, password: string): Promise<User>;
  logout(userId: string): Promise<void>;
}

export class JWTAuthService implements AuthService {
  constructor(private secret: string, private ttl: number = 3600) {}

  async login(email: string, password: string): Promise<User> {
    const user = await this.validateCredentials(email, password);
    if (!user) throw new Error('Invalid credentials');
    return user;
  }

  async logout(userId: string): Promise<void> {
    await this.invalidateSession(userId);
  }

  private async validateCredentials(email: string, password: string): Promise<User | null> {
    // Validation logic here
    return null;
  }

  private async invalidateSession(userId: string): Promise<void> {
    // Invalidation logic here
  }
}

export function hashPassword(password: string): string {
  return password; // placeholder
}

export async function verifyToken(token: string): Promise<boolean> {
  return token.length > 0;
}
`.trim();

const PY_SAMPLE = `
import os
from typing import List, Optional

class Database:
    def __init__(self, url: str):
        self.url = url
        self.connected = False

    def connect(self) -> None:
        self.connected = True

    def query(self, sql: str) -> List[dict]:
        if not self.connected:
            raise RuntimeError("not connected")
        return []

def load_config(path: str) -> dict:
    if not os.path.exists(path):
        return {}
    with open(path) as f:
        return {"raw": f.read()}

async def fetch_user(user_id: int) -> Optional[dict]:
    return {"id": user_id}
`.trim();

const RB_SAMPLE = `
module Auth
  class SessionManager
    def initialize(store)
      @store = store
    end

    def create_session(user)
      @store.set(user.id, Time.now)
    end

    def destroy_session(user_id)
      @store.delete(user_id)
    end
  end

  module Helpers
    def self.current_user(request)
      request.session[:user_id]
    end
  end
end

class ApplicationController
  def authenticate!
    redirect_to '/login' unless current_user
  end
end
`.trim();

const SMALL_SAMPLE = `export const PI = 3.14159;`;

const PLAIN_SAMPLE = `
This is not a parseable source file.
It's just plain text that should fall back
to line-based chunking if it reaches the chunker.
`.trim();

// ----------------------------------------------------------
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

function printChunks(chunks: ReturnType<typeof chunkSource>) {
  for (const c of chunks) {
    console.log(
      `   [${c.chunkType.padEnd(8)}] ` +
        `${(c.chunkName ?? '—').padEnd(25)} ` +
        `lines ${c.startLine}–${c.endLine}  ` +
        `(${c.tokenCount} tokens, ${c.content.length} chars)`
    );
  }
}

async function main() {
  let failures = 0;

  // ===== Test 1: TypeScript =====
  header('Test 1: TypeScript — class + functions + interface');
  const tsChunks = chunkSource(TS_SAMPLE, { language: 'typescript' });
  printChunks(tsChunks);
  assert(tsChunks.length >= 1, 'Produces ≥1 chunk');
  const tsAllContent = tsChunks.map((c) => c.content).join('\n');
  const tsAllNames = tsChunks.map((c) => c.chunkName ?? '').join(' ');
  assert(
    tsAllNames.includes('JWTAuthService'),
    'Name "JWTAuthService" surfaced in chunk names'
  );
  assert(
    tsAllNames.includes('hashPassword') || tsAllContent.includes('hashPassword'),
    'Captures top-level function "hashPassword"'
  );
  assert(tsChunks.every((c) => c.tokenCount > 0), 'All chunks have token counts');
  assert(tsChunks.every((c) => c.startLine <= c.endLine), 'All line ranges are valid');

  // ===== Test 2: Python =====
  header('Test 2: Python — class with methods + top-level functions');
  const pyChunks = chunkSource(PY_SAMPLE, { language: 'python' });
  printChunks(pyChunks);
  assert(pyChunks.length >= 1, 'Produces ≥1 chunk');
  const pyAllNames = pyChunks.map((c) => c.chunkName ?? '').join(' ');
  assert(pyAllNames.includes('Database'), 'Name "Database" surfaced in chunk names');
  assert(
    pyAllNames.includes('load_config') || pyAllNames.includes('fetch_user'),
    'Captures top-level Python function name'
  );

  // ===== Test 3: Ruby =====
  header('Test 3: Ruby — nested modules and classes');
  const rbChunks = chunkSource(RB_SAMPLE, { language: 'ruby' });
  printChunks(rbChunks);
  assert(rbChunks.length >= 1, 'Produces ≥1 chunk');
  const rbAllNames = rbChunks.map((c) => c.chunkName ?? '').join(' ');
  assert(
    ['Auth', 'SessionManager', 'ApplicationController'].some((n) => rbAllNames.includes(n)),
    'Detects at least one Ruby class/module name'
  );

  // ===== Test 4: Small file =====
  header('Test 4: Small file — single FILE chunk');
  const smallChunks = chunkSource(SMALL_SAMPLE, { language: 'typescript' });
  printChunks(smallChunks);
  assert(smallChunks.length === 1, 'Small file → exactly 1 chunk');
  assert(smallChunks[0].chunkType === 'FILE', 'Small file chunk kind = FILE');

  // ===== Test 5: Plaintext fallback =====
  header('Test 5: Plaintext — line-based fallback');
  const plainChunks = chunkSource(PLAIN_SAMPLE, { language: 'plaintext' });
  printChunks(plainChunks);
  assert(plainChunks.length >= 1, 'Plaintext produces chunks via fallback');

  // ===== Test 6: Scanner on synthetic project =====
  header('Test 6: Scanner — synthetic project with mixed files');
  const tmpDir = path.join(os.tmpdir(), `codebase-lens-test-${Date.now()}`);
  await fs.mkdir(path.join(tmpDir, 'src', 'controllers'), { recursive: true });
  await fs.mkdir(path.join(tmpDir, 'src', 'models'), { recursive: true });
  await fs.mkdir(path.join(tmpDir, 'node_modules', 'should-be-ignored'), { recursive: true });
  await fs.mkdir(path.join(tmpDir, 'tests'), { recursive: true });

  await fs.writeFile(path.join(tmpDir, 'src', 'controllers', 'auth.ts'), TS_SAMPLE);
  await fs.writeFile(path.join(tmpDir, 'src', 'models', 'user.py'), PY_SAMPLE);
  await fs.writeFile(path.join(tmpDir, 'src', 'session.rb'), RB_SAMPLE);
  await fs.writeFile(path.join(tmpDir, 'tests', 'auth.test.ts'), SMALL_SAMPLE);
  await fs.writeFile(path.join(tmpDir, 'README.md'), '# Test\n\nReadme content.');
  await fs.writeFile(path.join(tmpDir, 'node_modules', 'should-be-ignored', 'trash.js'), 'nope');
  await fs.writeFile(path.join(tmpDir, 'image.png'), Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x00, 0x01, 0x02]));

  const files = await scanDirectory({ rootDir: tmpDir });
  console.log(`   Found ${files.length} files:`);
  for (const f of files) {
    console.log(
      `     - ${f.relativePath.padEnd(35)} ` +
        `lang=${f.language.padEnd(10)} ` +
        `type=${f.fileType.padEnd(10)} ` +
        `layer=${f.layer}`
    );
  }

  assert(files.length === 5, `Scanner finds exactly 5 source files (got ${files.length})`);
  assert(
    !files.some((f) => f.relativePath.includes('node_modules')),
    'Scanner excludes node_modules'
  );
  assert(
    files.some((f) => f.relativePath.includes('auth.ts') && f.fileType === 'controller'),
    'Detects auth.ts as controller'
  );
  assert(
    files.some((f) => f.relativePath.includes('user.py') && f.fileType === 'model'),
    'Detects user.py as model'
  );
  assert(
    files.some((f) => f.relativePath.includes('auth.test.ts') && f.fileType === 'test'),
    'Detects auth.test.ts as test'
  );

  // ===== Test 7: File type / layer detection =====
  header('Test 7: File type and layer detection');
  const cases: Array<[string, string, string]> = [
    ['src/controllers/users.ts', 'controller', 'api'],
    ['app/models/user.rb', 'model', 'data'],
    ['lib/services/auth.ts', 'service', 'business'],
    ['components/Button.tsx', 'component', 'presentation'],
    ['tests/auth.test.ts', 'test', 'test'],
    ['config/database.yml', 'config', 'config'],
    ['middleware/auth.ts', 'middleware', 'api'],
    ['db/migrate/001_create_users.rb', 'migration', 'data'],
  ];
  for (const [p, expectedType, expectedLayer] of cases) {
    const ft = detectFileType(p);
    const ly = detectLayer(p);
    const ok = ft === expectedType && ly === expectedLayer;
    if (!ok) failures++;
    console.log(
      `   ${ok ? '✓' : '✗'} ${p.padEnd(40)} → type=${ft} (expect ${expectedType}), layer=${ly} (expect ${expectedLayer})`
    );
    assert(ok, `${p} classified correctly`);
  }

  // Cleanup
  await fs.rm(tmpDir, { recursive: true, force: true });

  // ===== Summary =====
  console.log('\n' + '═'.repeat(70));
  if (process.exitCode === 1 || failures > 0) {
    console.log('❌ Phase 2 tests FAILED');
    process.exit(1);
  } else {
    console.log('✅ Phase 2 tests PASSED — chunker + scanner working correctly');
  }
  console.log('═'.repeat(70));
}

main().catch((err) => {
  console.error('Fatal:', err);
  process.exit(1);
});

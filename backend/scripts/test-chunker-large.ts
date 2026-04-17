/**
 * Phase 2b — verify chunker splits large files into multiple chunks.
 */
import { chunkSource } from '../src/services/chunker';

// Generate a large TypeScript file with 20 independent functions
function buildLargeTS(): string {
  let out = '// Auto-generated large file\n\n';
  for (let i = 0; i < 20; i++) {
    out += `export function processBatch${i}(items: number[]): number[] {\n`;
    out += `  // Process batch ${i} with business logic\n`;
    for (let j = 0; j < 15; j++) {
      out += `  const step${j} = items.map(x => x * ${j} + ${i});\n`;
    }
    out += `  return items.reduce((acc, x) => acc + x, 0) > 100 ? items : items.reverse();\n`;
    out += `}\n\n`;
  }
  return out;
}

const large = buildLargeTS();
console.log(`Large file: ${large.length} chars, ~${Math.ceil(large.length / 4)} tokens, ${large.split('\n').length} lines`);

const chunks = chunkSource(large, { language: 'typescript', maxTokens: 800 });
console.log(`\nProduced ${chunks.length} chunks:`);
for (const c of chunks) {
  console.log(
    `  [${c.chunkType}] ${(c.chunkName ?? '—').slice(0, 50).padEnd(50)} ` +
      `lines ${c.startLine}–${c.endLine} (${c.tokenCount}t, ${c.content.length}c)`
  );
}

let ok = true;
if (chunks.length < 2) {
  console.error('\n❌ FAIL: expected ≥2 chunks for large file');
  ok = false;
}
if (chunks.some((c) => c.tokenCount > 900)) {
  console.error('\n❌ FAIL: found chunk exceeding 900 tokens (max was 800 target)');
  ok = false;
}
if (!chunks.every((c) => c.content.trim().length > 0)) {
  console.error('\n❌ FAIL: empty chunk content detected');
  ok = false;
}

// All function names should be captured across chunks
const allNames = chunks.map((c) => c.chunkName ?? '').join(' ');
for (let i = 0; i < 20; i++) {
  if (!allNames.includes(`processBatch${i}`)) {
    console.error(`\n❌ FAIL: function processBatch${i} missing from chunk names`);
    ok = false;
    break;
  }
}

if (ok) console.log('\n✅ Large-file chunking PASSED');
process.exit(ok ? 0 : 1);

import Parser from 'tree-sitter';
import JavaScript from 'tree-sitter-javascript';
import Python from 'tree-sitter-python';
import Ruby from 'tree-sitter-ruby';
import Go from 'tree-sitter-go';
import Java from 'tree-sitter-java';
// Typescript package exports .typescript and .tsx
import TypeScriptLang from 'tree-sitter-typescript';
import { MAX_CHUNK_TOKENS, MIN_CHUNK_CHARS } from '../config/constants';
import { estimateTokens, countTokens } from '../utils/tokenizer';
import type { Language } from '../utils/fileType';

export type ChunkKind = 'FILE' | 'CLASS' | 'FUNCTION' | 'METHOD' | 'MODULE' | 'BLOCK';

export interface CodeChunk {
  content: string;
  chunkType: ChunkKind;
  chunkName: string | null;
  startLine: number;
  endLine: number;
  tokenCount: number;
}

// ------------------------------------------------------------------
// Language → tree-sitter grammar mapping
// ------------------------------------------------------------------
const { typescript: TypeScript, tsx: TSX } = TypeScriptLang as {
  typescript: unknown;
  tsx: unknown;
};

const LANGUAGE_GRAMMAR: Partial<Record<Language, unknown>> = {
  javascript: JavaScript,
  jsx: JavaScript,
  typescript: TypeScript,
  tsx: TSX,
  python: Python,
  ruby: Ruby,
  go: Go,
  java: Java,
};

// Language-aware semantic node type sets. Avoids conflicts like Python's
// root being named `module` (also a Ruby node type).
const SEMANTIC_NODE_TYPES_BY_LANGUAGE: Partial<Record<Language, Set<string>>> = {
  javascript: new Set([
    'function_declaration',
    'function_expression',
    'arrow_function',
    'method_definition',
    'class_declaration',
    'generator_function_declaration',
  ]),
  jsx: new Set([
    'function_declaration',
    'function_expression',
    'arrow_function',
    'method_definition',
    'class_declaration',
    'generator_function_declaration',
  ]),
  typescript: new Set([
    'function_declaration',
    'function_expression',
    'arrow_function',
    'method_definition',
    'class_declaration',
    'interface_declaration',
    'type_alias_declaration',
    'enum_declaration',
    'generator_function_declaration',
  ]),
  tsx: new Set([
    'function_declaration',
    'function_expression',
    'arrow_function',
    'method_definition',
    'class_declaration',
    'interface_declaration',
    'type_alias_declaration',
    'enum_declaration',
    'generator_function_declaration',
  ]),
  python: new Set(['function_definition', 'async_function_definition', 'class_definition', 'decorated_definition']),
  ruby: new Set(['method', 'singleton_method', 'class', 'module']),
  go: new Set(['function_declaration', 'method_declaration', 'type_declaration']),
  java: new Set(['class_declaration', 'interface_declaration', 'method_declaration', 'constructor_declaration', 'enum_declaration']),
};

// Node types that wrap semantic declarations — we recurse THROUGH these, not
// into them as a unit. e.g. `export class Foo {}` → we want the class, not the export.
const TRANSPARENT_WRAPPERS = new Set<string>([
  'export_statement',
  'export_default_declaration',
  'decorated_definition',
]);

// Map raw tree-sitter node type → normalized ChunkKind
function mapNodeKind(type: string): ChunkKind {
  if (type.includes('class')) return 'CLASS';
  if (type.includes('module') || type.includes('namespace')) return 'MODULE';
  if (type.includes('method') || type.includes('constructor')) return 'METHOD';
  if (type.includes('function') || type.includes('arrow')) return 'FUNCTION';
  if (type.includes('interface') || type.includes('type_alias') || type.includes('enum')) return 'CLASS';
  return 'BLOCK';
}

// Extract a human-readable name from a node (function name, class name, etc.)
function extractNodeName(node: Parser.SyntaxNode): string | null {
  // Try common child field names used by different grammars
  const nameFields = ['name', 'constant', 'identifier'];
  for (const field of nameFields) {
    const child = node.childForFieldName(field);
    if (child) return child.text;
  }
  // Fallback: find first identifier child
  for (const child of node.namedChildren) {
    if (child.type === 'identifier' || child.type === 'constant' || child.type === 'property_identifier') {
      return child.text;
    }
  }
  return null;
}

// ------------------------------------------------------------------
// Main entry point
// ------------------------------------------------------------------

export interface ChunkOptions {
  language: Language;
  maxTokens?: number;
}

/**
 * Split source code into semantic chunks at AST boundaries.
 * - Small files → single FILE chunk
 * - Parseable files → function/class/method boundaries
 * - Unparseable files → line-based fallback
 */
export function chunkSource(source: string, opts: ChunkOptions): CodeChunk[] {
  const maxTokens = opts.maxTokens ?? MAX_CHUNK_TOKENS;
  const totalLines = source.split('\n').length;

  // Empty / trivial files
  if (source.trim().length === 0) return [];
  if (source.trim().length < MIN_CHUNK_CHARS) {
    return [buildFileChunk(source, totalLines)];
  }

  const grammar = LANGUAGE_GRAMMAR[opts.language];

  // No parser available → if tiny, single chunk; else line-based fallback
  if (!grammar) {
    if (estimateTokens(source) <= 300) return [buildFileChunk(source, totalLines)];
    return chunkByLines(source, maxTokens);
  }

  // Try AST parsing. If it produces only 0–1 semantic unit, return whole file.
  try {
    const parser = new Parser();
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    parser.setLanguage(grammar as any);
    const tree = parser.parse(source);
    const semanticTypes = SEMANTIC_NODE_TYPES_BY_LANGUAGE[opts.language] ?? new Set<string>();
    const nodes = extractSemanticNodes(tree.rootNode, semanticTypes, maxTokens);

    // No semantic units found → whole file as one chunk (preserves context for script files)
    if (nodes.length === 0) {
      if (estimateTokens(source) <= maxTokens) return [buildFileChunk(source, totalLines)];
      return chunkByLines(source, maxTokens);
    }

    // Only one semantic unit AND it covers most of the file → return whole file
    // (avoid creating a single chunk that's a partial view of a small file)
    if (nodes.length === 1 && estimateTokens(source) <= 300) {
      return [buildFileChunk(source, totalLines)];
    }

    return mergeAdjacent(nodes, maxTokens);
  } catch {
    return chunkByLines(source, maxTokens);
  }
}

// ------------------------------------------------------------------
// AST walking
// ------------------------------------------------------------------

interface ExtractedNode {
  text: string;
  kind: ChunkKind;
  name: string | null;
  startLine: number;
  endLine: number;
  tokens: number;
}

function extractSemanticNodes(
  root: Parser.SyntaxNode,
  semanticTypes: Set<string>,
  maxTokens: number
): ExtractedNode[] {
  const out: ExtractedNode[] = [];

  function walk(node: Parser.SyntaxNode, isRoot: boolean): void {
    // Never treat root as a semantic unit (avoids capturing whole file as one chunk
    // for grammars where the root type happens to collide with a semantic type).
    if (!isRoot && semanticTypes.has(node.type)) {
      const text = node.text;
      const tokens = estimateTokens(text);

      // Too big → recurse to find smaller meaningful units inside
      if (tokens > maxTokens) {
        let foundChild = false;
        for (const child of node.namedChildren) {
          if (semanticTypes.has(child.type) || TRANSPARENT_WRAPPERS.has(child.type)) {
            walk(child, false);
            foundChild = true;
          }
        }
        if (!foundChild) out.push(...splitLargeNode(node, maxTokens));
        return;
      }

      if (text.trim().length < MIN_CHUNK_CHARS) return;

      out.push({
        text,
        kind: mapNodeKind(node.type),
        name: extractNodeName(node),
        startLine: node.startPosition.row + 1,
        endLine: node.endPosition.row + 1,
        tokens,
      });
      return; // captured — don't descend further
    }

    // Transparent wrappers (export_statement, decorators) — walk THROUGH them
    // so we find the class/function they wrap and attribute names correctly.
    for (const child of node.namedChildren) walk(child, false);
  }

  walk(root, true);
  return out;
}

function splitLargeNode(node: Parser.SyntaxNode, maxTokens: number): ExtractedNode[] {
  // Line-based split of an over-sized node, preserving its original name/kind
  const lines = node.text.split('\n');
  const startLine = node.startPosition.row + 1;
  const kind = mapNodeKind(node.type);
  const name = extractNodeName(node);
  return packLinesIntoChunks(lines, startLine, maxTokens).map((c) => ({
    ...c,
    kind,
    name,
  }));
}

// ------------------------------------------------------------------
// Line-based fallback (used for unparseable files or oversized nodes)
// ------------------------------------------------------------------

function chunkByLines(source: string, maxTokens: number): CodeChunk[] {
  const lines = source.split('\n');
  return packLinesIntoChunks(lines, 1, maxTokens).map((c) => ({
    content: c.text,
    chunkType: 'BLOCK' as ChunkKind,
    chunkName: null,
    startLine: c.startLine,
    endLine: c.endLine,
    tokenCount: countTokens(c.text),
  }));
}

function packLinesIntoChunks(
  lines: string[],
  baseStartLine: number,
  maxTokens: number
): ExtractedNode[] {
  const chunks: ExtractedNode[] = [];
  let current: string[] = [];
  let currentTokens = 0;
  let chunkStartLine = baseStartLine;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const lineTokens = estimateTokens(line);

    if (currentTokens + lineTokens > maxTokens && current.length > 0) {
      const text = current.join('\n');
      chunks.push({
        text,
        kind: 'BLOCK',
        name: null,
        startLine: chunkStartLine,
        endLine: baseStartLine + i - 1,
        tokens: currentTokens,
      });
      current = [];
      currentTokens = 0;
      chunkStartLine = baseStartLine + i;
    }

    current.push(line);
    currentTokens += lineTokens;
  }

  if (current.length > 0) {
    const text = current.join('\n');
    if (text.trim().length >= MIN_CHUNK_CHARS) {
      chunks.push({
        text,
        kind: 'BLOCK',
        name: null,
        startLine: chunkStartLine,
        endLine: baseStartLine + lines.length - 1,
        tokens: currentTokens,
      });
    }
  }

  return chunks;
}

// ------------------------------------------------------------------
// Merge consecutive small chunks to avoid fragment explosion
// ------------------------------------------------------------------

function mergeAdjacent(nodes: ExtractedNode[], maxTokens: number): CodeChunk[] {
  const out: CodeChunk[] = [];
  let batch: ExtractedNode[] = [];
  let batchTokens = 0;
  // tiktoken can count ~15% more tokens than char/4 estimate for code.
  // Budget the merge at 85% of the target to stay under the hard cap.
  const budget = Math.floor(maxTokens * 0.85);

  const flush = () => {
    if (batch.length === 0) return;
    const text = batch.map((n) => n.text).join('\n\n');
    const first = batch[0];
    const last = batch[batch.length - 1];

    // Preserve a name when merging: join up to 3 names for searchability.
    const mergedName = batch.length === 1
      ? first.name
      : batch
          .map((n) => n.name)
          .filter((n): n is string => !!n)
          .slice(0, 3)
          .join(', ') || null;

    out.push({
      content: text,
      // Single node → preserve its kind. Merged → MODULE (a grouping of units).
      chunkType: batch.length === 1 ? first.kind : 'MODULE',
      chunkName: mergedName,
      startLine: first.startLine,
      endLine: last.endLine,
      tokenCount: countTokens(text),
    });
    batch = [];
    batchTokens = 0;
  };

  for (const node of nodes) {
    // Single node already approaches the limit → emit alone
    if (node.tokens >= budget) {
      flush();
      out.push({
        content: node.text,
        chunkType: node.kind,
        chunkName: node.name,
        startLine: node.startLine,
        endLine: node.endLine,
        tokenCount: countTokens(node.text),
      });
      continue;
    }

    if (batchTokens + node.tokens > budget) flush();
    batch.push(node);
    batchTokens += node.tokens;
  }

  flush();
  return out;
}

// ------------------------------------------------------------------
// Helpers
// ------------------------------------------------------------------

function buildFileChunk(source: string, totalLines: number): CodeChunk {
  return {
    content: source,
    chunkType: 'FILE',
    chunkName: null,
    startLine: 1,
    endLine: totalLines,
    tokenCount: countTokens(source),
  };
}

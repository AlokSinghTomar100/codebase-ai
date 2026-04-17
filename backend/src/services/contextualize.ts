// Contextual Retrieval (Anthropic, Sept 2024 — https://www.anthropic.com/news/contextual-retrieval).
//
// For each chunk, use a cheap LLM to generate a 1–2 sentence "situating context"
// that describes how the chunk fits within its file. We prepend that context to
// the chunk BEFORE embedding, so the resulting vector encodes global structure.
//
// Cost control:
//   - gpt-4o-mini
//   - full-file content is sent once per file as a cacheable prefix; the per-chunk
//     suffix is tiny. OpenAI's automatic prompt caching (2024) eats the cost of
//     repeated prefixes.
//   - bounded concurrency (CONTEXTUALIZE_CONCURRENCY)
//
// The original chunk content is preserved in Qdrant payload and in the DB — the
// context is ONLY used to improve the embedding vector.

import { getOpenAI } from '../config/openai';
import { env } from '../config/env';
import { logger } from '../config/logger';

const CONCURRENCY = 20;
const MAX_CONTEXT_CHARS_PER_FILE = 16_000; // ~4k tokens, fits cheaply in gpt-4o-mini

const SYSTEM = `You are a code indexing assistant. For each code chunk, produce a 1–2 sentence context that helps retrieval.
Mention: the file's role, the chunk's role within the file, and any key relationships (what it calls, what calls it, what it implements).
Output ONLY the context sentence(s). No preamble. No quotes. No markdown. ≤ 80 words.`;

export interface ContextualizableChunk {
  content: string;
  startLine: number;
  endLine: number;
  chunkType: string;
  chunkName: string | null;
}

export interface ContextualizedChunk extends ContextualizableChunk {
  context: string; // "" on failure — caller falls back to raw content
  embeddingInput: string; // what the embedder should see
}

interface FileGroup {
  filePath: string;
  fileContent: string;
  chunks: ContextualizableChunk[];
}

/**
 * Contextualize chunks file-by-file. Returns chunks in the same order & shape,
 * annotated with `context` and `embeddingInput`. On per-chunk failure we keep
 * the chunk's raw content (degrades gracefully to non-contextual behavior).
 */
export async function contextualizeFileGroups(
  groups: FileGroup[],
  onProgress?: (done: number, total: number) => Promise<void> | void
): Promise<ContextualizedChunk[][]> {
  const openai = getOpenAI();
  const total = groups.reduce((sum, g) => sum + g.chunks.length, 0);
  let done = 0;
  const results: ContextualizedChunk[][] = groups.map(() => []);

  // Process one file at a time, but chunks within a file in bounded parallel.
  // This keeps the file content cached in OpenAI's prompt cache across its chunks.
  for (let gi = 0; gi < groups.length; gi++) {
    const group = groups[gi];
    const fileContent = truncateFile(group.fileContent);

    const outputs: ContextualizedChunk[] = new Array(group.chunks.length);

    for (let i = 0; i < group.chunks.length; i += CONCURRENCY) {
      const batch = group.chunks.slice(i, i + CONCURRENCY);
      const batchResults = await Promise.all(
        batch.map(async (chunk, k) => {
          const idx = i + k;
          try {
            const context = await generateContext(openai, group.filePath, fileContent, chunk);
            return { chunk, idx, context };
          } catch (err) {
            logger.debug({ err, filePath: group.filePath }, 'Contextualize failed for chunk');
            return { chunk, idx, context: '' };
          }
        })
      );

      for (const { chunk, idx, context } of batchResults) {
        outputs[idx] = {
          ...chunk,
          context,
          embeddingInput: context
            ? `${context}\n\n${chunk.content}`
            : chunk.content,
        };
      }

      done += batch.length;
      if (onProgress) await onProgress(done, total);
    }

    results[gi] = outputs;
  }

  return results;
}

async function generateContext(
  openai: ReturnType<typeof getOpenAI>,
  filePath: string,
  fileContent: string,
  chunk: ContextualizableChunk
): Promise<string> {
  const resp = await openai.chat.completions.create({
    model: env.OPENAI_CHAT_MODEL, // gpt-4o-mini by default
    temperature: 0,
    max_tokens: 140,
    messages: [
      { role: 'system', content: SYSTEM },
      {
        role: 'user',
        // Putting the file content first is important — this prefix is what OpenAI's
        // prompt cache matches on, so subsequent chunks in the same file are cheap.
        content: `File: ${filePath}
<document>
${fileContent}
</document>

Chunk (lines ${chunk.startLine}–${chunk.endLine}${chunk.chunkName ? `, "${chunk.chunkName}"` : ''}):
<chunk>
${chunk.content}
</chunk>

Give the 1–2 sentence context now.`,
      },
    ],
  });

  return (resp.choices[0]?.message.content ?? '').trim().replace(/^["']|["']$/g, '');
}

function truncateFile(content: string): string {
  if (content.length <= MAX_CONTEXT_CHARS_PER_FILE) return content;
  const head = content.slice(0, MAX_CONTEXT_CHARS_PER_FILE - 200);
  return head + '\n… [truncated] …\n';
}

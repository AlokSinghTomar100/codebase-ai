import type { ChatCompletionMessageParam } from 'openai/resources/chat/completions';
import { getOpenAI } from '../config/openai';
import { env } from '../config/env';
import { prisma } from '../config/prisma';
import { embedQuery } from './embedder';
import { type SearchFilters, type SearchHit } from './vectorStore';
import { hybridSearch } from './hybridSearch';
import { rerankHits } from './rerank';
import { logger } from '../config/logger';

const SYSTEM_PROMPT = `You are an expert software architect helping developers understand a codebase.

You will be given a question and a set of relevant code snippets retrieved from the codebase.
Your job is to answer the question using ONLY the provided code, with these rules:

1. Explain WHAT the code does AND WHY it exists / how it fits into the architecture.
2. When you mention a function, class, file, or behavior, cite its file path and line range
   using the format \`path/to/file.ts:L12-L45\` so the developer can jump to the source.
3. Describe how components CONNECT — if controller calls service, say so explicitly.
4. Use concise markdown. Show short code excerpts with language-fenced code blocks when useful.
5. If the provided snippets don't fully answer the question, say what's missing and where
   the user might look next. Don't invent code or behavior that isn't in the snippets.
6. Prefer 2–4 short paragraphs over a single long one. Use bullets for lists of related items.`;

// ------------------------------------------------------------------
// Types
// ------------------------------------------------------------------

export interface QuerySource {
  chunkId: string;
  filePath: string;
  startLine: number;
  endLine: number;
  score: number;
  snippet: string;
  chunkType: string;
  chunkName: string | null;
  language: string;
  fileType: string;
}

export interface QueryResult {
  answer: string;
  sources: QuerySource[];
  model: string;
  tokensUsed: number;
  durationMs: number;
  queryId: string;
}

export interface AgenticPlan {
  subQueries: string[];
  rationale?: string;
}

export interface AgenticReflection {
  sufficient: boolean;
  missing?: string;
  hop: number;
}

export type StreamEvent =
  | { type: 'sources'; sources: QuerySource[] }
  | { type: 'token'; delta: string }
  | { type: 'done'; queryId: string; model: string; durationMs: number }
  | { type: 'error'; message: string }
  // Agentic-mode only events — safe for clients to ignore if unknown.
  | { type: 'thought'; text: string }
  | { type: 'plan'; plan: AgenticPlan; hop: number }
  | { type: 'retrieving'; subQuery: string; hop: number }
  | { type: 'retrieved'; subQuery: string; hop: number; count: number }
  | { type: 'reflect'; reflection: AgenticReflection };

// ------------------------------------------------------------------
// Core: context preparation (shared by streaming + non-streaming)
// ------------------------------------------------------------------

interface PreparedContext {
  project: { id: string; qdrantCollection: string };
  topHits: SearchHit[];
  messages: ChatCompletionMessageParam[];
  model: string;
  sources: QuerySource[];
}

async function prepareContext(projectId: string, question: string): Promise<PreparedContext | { empty: true; project: { id: string } }> {
  const project = await prisma.project.findUnique({
    where: { id: projectId },
    select: { id: true, status: true, qdrantCollection: true },
  });
  if (!project) throw new Error('Project not found');
  if (project.status !== 'READY' || !project.qdrantCollection) {
    throw new Error(`Project is not ready for queries (status: ${project.status})`);
  }

  logger.info({ projectId: project.id }, 'prepareContext: embedding query');
  const queryVector = await embedQuery(question);
  const intentFilter = detectIntent(question);
  logger.info({ projectId: project.id, intentFilter }, 'prepareContext: running hybrid search');
  const hits = await hybridSearch(
    project.id,
    project.qdrantCollection,
    queryVector,
    question,
    { focusedFilters: intentFilter, finalLimit: 20 }
  );
  logger.info({ projectId: project.id, hits: hits.length }, 'prepareContext: hybrid done, reranking');
  // Cohere Rerank 3.5 — cross-encoder reranking over the hybrid candidate set.
  // Falls back to hybrid order if disabled / API key missing / API fails.
  const reranked = await rerankHits(question, hits, 8);
  logger.info({ projectId: project.id, top: reranked.length }, 'prepareContext: rerank done');
  const topHits: SearchHit[] = reranked;

  if (topHits.length === 0) return { empty: true, project: { id: project.id } };

  const context = topHits
    .map((h, i) => {
      const { file_path, start_line, end_line, language, content, chunk_name } = h.payload;
      const label = chunk_name ? ` — ${chunk_name}` : '';
      return `### [${i + 1}] ${file_path}:L${start_line}-L${end_line}${label}
\`\`\`${normalizeLang(language)}
${content}
\`\`\``;
    })
    .join('\n\n');

  // Always use the fast model for streaming — first-token latency dominates
  // perceived speed, and gpt-4o-mini is plenty for code Q&A with good retrieval.
  const model = env.OPENAI_CHAT_MODEL;
  const messages: ChatCompletionMessageParam[] = [
    { role: 'system', content: SYSTEM_PROMPT },
    { role: 'user', content: `**Question:** ${question}\n\n**Relevant code from the project:**\n\n${context}` },
  ];

  return {
    project: { id: project.id, qdrantCollection: project.qdrantCollection },
    topHits,
    messages,
    model,
    sources: buildSources(topHits),
  };
}

export const QA_SYSTEM_PROMPT = SYSTEM_PROMPT;

export function buildSources(topHits: SearchHit[]): QuerySource[] {
  return topHits.map((h) => ({
    chunkId: h.payload.chunk_id,
    filePath: h.payload.file_path,
    startLine: h.payload.start_line,
    endLine: h.payload.end_line,
    score: Number(h.score.toFixed(4)),
    snippet: truncate(h.payload.content, 400),
    chunkType: h.payload.chunk_type,
    chunkName: h.payload.chunk_name,
    language: h.payload.language,
    fileType: h.payload.file_type,
  }));
}

export async function persistQuery(
  projectId: string,
  question: string,
  answer: string,
  sources: QuerySource[],
  model: string,
  tokensUsed: number,
  durationMs: number
): Promise<string> {
  const record = await prisma.query.create({
    data: {
      projectId,
      question,
      answer,
      sources: sources as unknown as object,
      model,
      tokensUsed,
      durationMs,
    },
  });
  return record.id;
}

// ------------------------------------------------------------------
// Non-streaming answer (existing public API)
// ------------------------------------------------------------------

export async function answerQuestion(projectId: string, question: string): Promise<QueryResult> {
  const startTime = Date.now();
  const prep = await prepareContext(projectId, question);

  if ('empty' in prep) {
    const empty: Omit<QueryResult, 'queryId'> = {
      answer:
        "I couldn't find any code relevant to that question. Try rephrasing, or be more specific about what component / behavior you're asking about.",
      sources: [],
      model: env.OPENAI_CHAT_MODEL,
      tokensUsed: 0,
      durationMs: Date.now() - startTime,
    };
    const queryId = await persistQuery(prep.project.id, question, empty.answer, [], empty.model, 0, empty.durationMs);
    return { ...empty, queryId };
  }

  const openai = getOpenAI();
  const completion = await openai.chat.completions.create({
    model: prep.model,
    temperature: 0.2,
    max_tokens: 1800,
    messages: prep.messages,
  });

  const answer = completion.choices[0]?.message.content?.trim() ?? '';
  const tokensUsed = completion.usage?.total_tokens ?? 0;
  const durationMs = Date.now() - startTime;
  const queryId = await persistQuery(prep.project.id, question, answer, prep.sources, prep.model, tokensUsed, durationMs);

  logger.info(
    { projectId, model: prep.model, tokensUsed, durationMs, hits: prep.topHits.length },
    'Query answered'
  );

  return { answer, sources: prep.sources, model: prep.model, tokensUsed, durationMs, queryId };
}

// ------------------------------------------------------------------
// Streaming answer (SSE-friendly async generator)
//
// Usage:
//   for await (const ev of answerQuestionStream(id, q)) { ... }
//
// Events:
//   { type: 'sources', sources }  — fires first, before any tokens
//   { type: 'token', delta }      — each streamed chunk
//   { type: 'done', queryId }     — terminal on success
//   { type: 'error', message }    — terminal on failure
// ------------------------------------------------------------------

export async function* answerQuestionStream(
  projectId: string,
  question: string
): AsyncGenerator<StreamEvent, void, void> {
  const startTime = Date.now();

  let prep: Awaited<ReturnType<typeof prepareContext>>;
  try {
    prep = await prepareContext(projectId, question);
  } catch (err) {
    yield { type: 'error', message: err instanceof Error ? err.message : 'Failed to prepare context' };
    return;
  }

  if ('empty' in prep) {
    const answer =
      "I couldn't find any code relevant to that question. Try rephrasing, or be more specific about what component / behavior you're asking about.";
    yield { type: 'sources', sources: [] };
    yield { type: 'token', delta: answer };
    const durationMs = Date.now() - startTime;
    const queryId = await persistQuery(prep.project.id, question, answer, [], env.OPENAI_CHAT_MODEL, 0, durationMs);
    yield { type: 'done', queryId, model: env.OPENAI_CHAT_MODEL, durationMs };
    return;
  }

  yield { type: 'sources', sources: prep.sources };
  logger.info({ projectId, hits: prep.topHits.length, model: prep.model }, 'Stream: sources sent, opening LLM');

  const openai = getOpenAI();
  let answer = '';
  try {
    const stream = await openai.chat.completions.create({
      model: prep.model,
      temperature: 0.2,
      max_tokens: 1800,
      stream: true,
      messages: prep.messages,
    });

    for await (const chunk of stream) {
      const delta = chunk.choices[0]?.delta?.content ?? '';
      if (delta) {
        answer += delta;
        yield { type: 'token', delta };
      }
    }
  } catch (err) {
    yield { type: 'error', message: err instanceof Error ? err.message : 'LLM streaming failed' };
    return;
  }

  const durationMs = Date.now() - startTime;
  const queryId = await persistQuery(prep.project.id, question, answer.trim(), prep.sources, prep.model, 0, durationMs);
  logger.info({ projectId, model: prep.model, durationMs, hits: prep.topHits.length }, 'Query answered (stream)');
  yield { type: 'done', queryId, model: prep.model, durationMs };
}

// ------------------------------------------------------------------
// Intent detection
// ------------------------------------------------------------------

const INTENT_RULES: Array<{ keywords: string[]; filters: SearchFilters }> = [
  {
    keywords: ['auth', 'login', 'logout', 'password', 'session', 'jwt', 'token', 'oauth', 'signin', 'sign in'],
    filters: { fileType: ['middleware', 'service', 'controller', 'router'] },
  },
  {
    keywords: ['database', 'query', 'sql', 'table', 'model', 'schema', 'migration', 'persist', 'save', 'fetch'],
    filters: { fileType: ['model', 'migration', 'repository', 'schema'] },
  },
  {
    keywords: ['api', 'endpoint', 'route', 'http', 'request', 'response', 'rest', 'graphql'],
    filters: { fileType: ['controller', 'router', 'middleware'] },
  },
  {
    keywords: ['test', 'spec', 'unit test', 'integration test', 'e2e'],
    filters: { fileType: ['test', 'spec'] },
  },
  {
    keywords: ['config', 'setting', 'environment', 'env var', 'constant'],
    filters: { fileType: ['config'] },
  },
  {
    keywords: ['component', 'view', 'page', 'render', 'ui', 'layout'],
    filters: { fileType: ['component', 'view'] },
  },
  {
    keywords: ['error', 'exception', 'fail', 'handle', 'throw', 'catch', 'retry'],
    filters: { fileType: ['middleware', 'service', 'util'] },
  },
];

function detectIntent(question: string): SearchFilters | null {
  const q = question.toLowerCase();
  for (const rule of INTENT_RULES) {
    if (rule.keywords.some((kw) => q.includes(kw))) {
      return rule.filters;
    }
  }
  return null;
}

// ------------------------------------------------------------------
// Helpers
// ------------------------------------------------------------------

function truncate(s: string, max: number): string {
  if (s.length <= max) return s;
  return s.slice(0, max - 1) + '…';
}

export function normalizeLang(language: string): string {
  const map: Record<string, string> = {
    typescript: 'ts',
    javascript: 'js',
    python: 'py',
    ruby: 'rb',
    markdown: 'md',
    plaintext: '',
  };
  return map[language] ?? language;
}

// ------------------------------------------------------------------
// Starter-question suggestions
// ------------------------------------------------------------------

export async function suggestStarterQuestions(projectId: string): Promise<string[]> {
  const files = await prisma.codeFile.findMany({
    where: { projectId },
    select: { fileType: true, layer: true },
  });
  const types = new Set(files.map((f) => f.fileType));
  const layers = new Set(files.map((f) => f.layer));

  const suggestions: string[] = [];

  if (types.has('controller') || types.has('router')) {
    suggestions.push('What are the main API endpoints and what do they do?');
  }
  if (types.has('middleware') || Array.from(types).some((t) => /auth/i.test(t))) {
    suggestions.push('How does authentication and authorization work in this codebase?');
  }
  if (types.has('model') || types.has('schema') || types.has('migration')) {
    suggestions.push('What does the data model look like and how are tables related?');
  }
  if (types.has('service')) {
    suggestions.push('What is the main business logic and where does it live?');
  }
  if (types.has('test')) {
    suggestions.push('What is covered by tests and what critical paths are tested?');
  }
  suggestions.push('Give me an architectural overview of this project.');
  suggestions.push('Where would I start if I wanted to add a new feature?');

  if (layers.has('api') && layers.has('data')) {
    suggestions.push('How does data flow from an incoming request down to the database?');
  }
  if (layers.has('infrastructure')) {
    suggestions.push('What external services or infrastructure does this project depend on?');
  }

  return [...new Set(suggestions)].slice(0, 8);
}

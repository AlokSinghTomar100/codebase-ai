import { getOpenAI } from '../config/openai';
import { env } from '../config/env';
import { prisma } from '../config/prisma';
import { embedQuery } from './embedder';
import { dualSearch, type SearchFilters, type SearchHit } from './vectorStore';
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

/**
 * Answer a natural-language question about a project using RAG.
 */
export async function answerQuestion(projectId: string, question: string): Promise<QueryResult> {
  const startTime = Date.now();

  // 1. Load project + collection name
  const project = await prisma.project.findUnique({
    where: { id: projectId },
    select: { id: true, status: true, qdrantCollection: true },
  });
  if (!project) throw new Error('Project not found');
  if (project.status !== 'READY' || !project.qdrantCollection) {
    throw new Error(`Project is not ready for queries (status: ${project.status})`);
  }

  // 2. Embed the question
  const queryVector = await embedQuery(question);

  // 3. Dual search: general + intent-focused
  const intentFilter = detectIntent(question);
  const hits = await dualSearch(project.qdrantCollection, queryVector, intentFilter);

  // Take top 8 after dedup
  const topHits = hits.slice(0, 8);

  if (topHits.length === 0) {
    const empty: QueryResult = {
      answer:
        "I couldn't find any code relevant to that question. Try rephrasing, or be more specific about what component / behavior you're asking about.",
      sources: [],
      model: env.OPENAI_CHAT_MODEL,
      tokensUsed: 0,
      durationMs: Date.now() - startTime,
      queryId: '',
    };
    const record = await prisma.query.create({
      data: {
        projectId,
        question,
        answer: empty.answer,
        sources: [],
        model: empty.model,
        tokensUsed: 0,
        durationMs: empty.durationMs,
      },
    });
    empty.queryId = record.id;
    return empty;
  }

  // 4. Build the context string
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

  // 5. Choose model — use larger model when we have many hits / complex context
  const model = topHits.length >= 6 ? env.OPENAI_CHAT_MODEL_LARGE : env.OPENAI_CHAT_MODEL;
  const openai = getOpenAI();

  const completion = await openai.chat.completions.create({
    model,
    temperature: 0.2,
    max_tokens: 1800,
    messages: [
      { role: 'system', content: SYSTEM_PROMPT },
      {
        role: 'user',
        content: `**Question:** ${question}\n\n**Relevant code from the project:**\n\n${context}`,
      },
    ],
  });

  const answer = completion.choices[0]?.message.content?.trim() ?? '';
  const tokensUsed = completion.usage?.total_tokens ?? 0;
  const durationMs = Date.now() - startTime;

  // 6. Build sources array
  const sources: QuerySource[] = topHits.map((h) => ({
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

  // 7. Persist query history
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

  logger.info({ projectId, model, tokensUsed, durationMs, hits: topHits.length }, 'Query answered');

  return { answer, sources, model, tokensUsed, durationMs, queryId: record.id };
}

// ------------------------------------------------------------------
// Intent detection — map question keywords to likely file_type filters.
// Reused in the dualSearch to boost recall for domain-specific queries.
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

function normalizeLang(language: string): string {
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

/**
 * Suggest starter questions for a newly-ingested project, based on its file types.
 */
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

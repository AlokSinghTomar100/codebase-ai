// Agentic multi-hop retrieval.
//
// Single-shot RAG retrieves once and answers. Agentic retrieval:
//   1. PLAN:     LLM decomposes the question into 1–3 focused sub-queries.
//   2. RETRIEVE: Run hybrid search (+ rerank) for each sub-query in parallel.
//   3. REFLECT:  LLM judges whether the accumulated context is sufficient.
//   4. REFINE:   If not, LLM proposes new sub-queries targeting the gap.
//   5. Loop up to MAX_HOPS, then answer using the de-duplicated union of hits.
//
// Hard caps (cost + latency control):
//   - MAX_HOPS:        3   total retrieval rounds including hop 0
//   - MAX_SUBQUERIES:  6   total sub-queries across all hops
//   - PER_SUBQUERY:    6   hits kept per sub-query after rerank
//   - FINAL_CONTEXT:  12   unique chunks passed to the answer LLM
//
// Every stage emits a StreamEvent so the UI can render a "thinking" panel.

import type { ChatCompletionMessageParam } from 'openai/resources/chat/completions';
import { getOpenAI } from '../config/openai';
import { env } from '../config/env';
import { prisma } from '../config/prisma';
import { logger } from '../config/logger';
import { embedQuery } from './embedder';
import { hybridSearch } from './hybridSearch';
import { rerankHits } from './rerank';
import type { SearchHit } from './vectorStore';
import {
  QA_SYSTEM_PROMPT,
  buildSources,
  persistQuery,
  normalizeLang,
  type StreamEvent,
  type AgenticPlan,
} from './qa';

const MAX_HOPS = 3;
const MAX_SUBQUERIES = 6;
const PER_SUBQUERY = 6;
const FINAL_CONTEXT = 12;

// ------------------------------------------------------------------
// LLM helpers — planner / reflector. All return strict JSON.
// ------------------------------------------------------------------

const PLANNER_SYSTEM = `You are a retrieval planner for a code-understanding assistant.
Given a user question about a codebase, decompose it into 1–3 focused sub-queries
that a hybrid semantic + keyword search engine can answer well.

Guidelines:
- Prefer sub-queries that mention concrete identifiers, file types, or behaviors.
- Avoid vague rewordings of the original question.
- If the question is already narrow, a single sub-query is fine.
- Output STRICT JSON with this shape, nothing else:
  {"subQueries": ["...", "..."], "rationale": "one short sentence"}`;

const REFLECTOR_SYSTEM = `You are evaluating whether retrieved code snippets are sufficient
to answer a developer's question. You will see the question and short summaries
of the chunks already retrieved.

Decide:
- sufficient=true  → the snippets cover the key components needed to answer.
- sufficient=false → identify what is still MISSING (e.g., "auth middleware impl",
  "database schema", "client-side call site"). Be concrete.

Also emit up to 3 new sub-queries that target the gap. Skip duplicates of what
has already been searched.

Output STRICT JSON with this shape, nothing else:
{"sufficient": bool, "missing": "string or null", "nextSubQueries": ["...", "..."]}`;

async function planSubQueries(question: string): Promise<AgenticPlan> {
  const openai = getOpenAI();
  const completion = await openai.chat.completions.create({
    model: env.OPENAI_CHAT_MODEL,
    temperature: 0.1,
    max_tokens: 300,
    response_format: { type: 'json_object' },
    messages: [
      { role: 'system', content: PLANNER_SYSTEM },
      { role: 'user', content: question },
    ],
  });
  const raw = completion.choices[0]?.message.content ?? '{}';
  const parsed = safeParseJson<{ subQueries?: unknown; rationale?: unknown }>(raw);
  const subQueries = Array.isArray(parsed?.subQueries)
    ? parsed.subQueries.filter((s): s is string => typeof s === 'string' && s.trim().length > 0).slice(0, 3)
    : [];
  if (subQueries.length === 0) subQueries.push(question);
  return {
    subQueries,
    rationale: typeof parsed?.rationale === 'string' ? parsed.rationale : undefined,
  };
}

interface ReflectionResult {
  sufficient: boolean;
  missing?: string;
  nextSubQueries: string[];
}

async function judgeAndRefine(
  question: string,
  accumulated: SearchHit[],
  alreadyAsked: Set<string>
): Promise<ReflectionResult> {
  const summary = accumulated
    .slice(0, 20)
    .map(
      (h, i) =>
        `[${i + 1}] ${h.payload.file_path}:L${h.payload.start_line}-L${h.payload.end_line} — ${
          h.payload.chunk_type
        }${h.payload.chunk_name ? ` ${h.payload.chunk_name}` : ''}`
    )
    .join('\n');

  const openai = getOpenAI();
  const completion = await openai.chat.completions.create({
    model: env.OPENAI_CHAT_MODEL,
    temperature: 0.1,
    max_tokens: 400,
    response_format: { type: 'json_object' },
    messages: [
      { role: 'system', content: REFLECTOR_SYSTEM },
      {
        role: 'user',
        content: `Question: ${question}\n\nRetrieved so far (${accumulated.length} chunks):\n${summary}\n\nAlready-searched sub-queries:\n${[...alreadyAsked].map((q) => `- ${q}`).join('\n')}`,
      },
    ],
  });
  const raw = completion.choices[0]?.message.content ?? '{}';
  const parsed = safeParseJson<{ sufficient?: unknown; missing?: unknown; nextSubQueries?: unknown }>(raw);
  const nextSubQueries = Array.isArray(parsed?.nextSubQueries)
    ? parsed.nextSubQueries
        .filter((s): s is string => typeof s === 'string' && s.trim().length > 0)
        .filter((s) => !alreadyAsked.has(s.toLowerCase().trim()))
        .slice(0, 3)
    : [];
  return {
    sufficient: Boolean(parsed?.sufficient),
    missing: typeof parsed?.missing === 'string' ? parsed.missing : undefined,
    nextSubQueries,
  };
}

function safeParseJson<T>(raw: string): T | null {
  try {
    return JSON.parse(raw) as T;
  } catch {
    // Tolerate a code fence if the model slips one in despite response_format
    const fence = raw.match(/\{[\s\S]*\}/);
    if (fence) {
      try {
        return JSON.parse(fence[0]) as T;
      } catch {
        return null;
      }
    }
    return null;
  }
}

// ------------------------------------------------------------------
// Retrieval for a single sub-query. Reuses the full hybrid + rerank stack.
// ------------------------------------------------------------------

async function retrieveForSubQuery(
  projectId: string,
  collectionName: string,
  subQuery: string
): Promise<SearchHit[]> {
  const vec = await embedQuery(subQuery);
  const hits = await hybridSearch(projectId, collectionName, vec, subQuery, { finalLimit: 12 });
  const reranked = await rerankHits(subQuery, hits, PER_SUBQUERY);
  return reranked;
}

// ------------------------------------------------------------------
// Merge hits across sub-queries.
//
// Scoring assumes `score` is the Cohere rerank relevance (∈ [0,1]) —
// comparable across queries because it's a cross-encoder absolute probability.
// Per chunk we keep:
//   - bestScore:  max rerank relevance across sub-queries (how relevant it
//                 is to the single best-matching aspect of the question)
//   - hitCount:   number of distinct sub-queries that surfaced it (a chunk
//                 that matches multiple facets is more likely answer-critical)
// Final ordering: bestScore + 0.05 * (hitCount - 1). Small bonus so a chunk
// with e.g. 0.55 seen 3× ranks above a 0.60 seen only once.
// ------------------------------------------------------------------

interface AccumulatedHit extends SearchHit {
  hitCount: number;
}

function mergeHits(existing: AccumulatedHit[], incoming: SearchHit[]): AccumulatedHit[] {
  const byId = new Map<string, AccumulatedHit>();
  for (const h of existing) byId.set(h.payload.chunk_id, h);
  for (const h of incoming) {
    const prev = byId.get(h.payload.chunk_id);
    if (!prev) {
      byId.set(h.payload.chunk_id, { ...h, hitCount: 1 });
    } else {
      prev.hitCount += 1;
      if (h.score > prev.score) prev.score = h.score;
    }
  }
  return [...byId.values()].sort((a, b) => combinedScore(b) - combinedScore(a));
}

function combinedScore(h: AccumulatedHit): number {
  return h.score + 0.05 * (h.hitCount - 1);
}

// ------------------------------------------------------------------
// Public async generator — same StreamEvent shape as single-shot QA
// plus agentic-only variants (thought/plan/retrieving/retrieved/reflect).
// ------------------------------------------------------------------

export async function* answerQuestionAgentic(
  projectId: string,
  question: string
): AsyncGenerator<StreamEvent, void, void> {
  const startTime = Date.now();

  let project;
  try {
    project = await prisma.project.findUnique({
      where: { id: projectId },
      select: { id: true, status: true, qdrantCollection: true },
    });
  } catch (err) {
    yield { type: 'error', message: err instanceof Error ? err.message : 'DB lookup failed' };
    return;
  }
  if (!project) {
    yield { type: 'error', message: 'Project not found' };
    return;
  }
  if (project.status !== 'READY' || !project.qdrantCollection) {
    yield { type: 'error', message: `Project is not ready for queries (status: ${project.status})` };
    return;
  }
  const collectionName = project.qdrantCollection;

  const alreadyAsked = new Set<string>();
  let accumulated: AccumulatedHit[] = [];
  let subQueryBudget = MAX_SUBQUERIES;

  try {
    yield { type: 'thought', text: 'Decomposing your question into focused sub-queries…' };
    const initialPlan = await planSubQueries(question);
    let currentQueries = initialPlan.subQueries.slice(0, subQueryBudget);
    subQueryBudget -= currentQueries.length;
    yield { type: 'plan', plan: { subQueries: currentQueries, rationale: initialPlan.rationale }, hop: 0 };

    for (let hop = 0; hop < MAX_HOPS; hop++) {
      if (currentQueries.length === 0) break;

      const results = await Promise.all(
        currentQueries.map(async (sq) => {
          alreadyAsked.add(sq.toLowerCase().trim());
          return { sq, hits: await retrieveForSubQuery(projectId, collectionName, sq) };
        })
      );
      for (const r of results) {
        yield { type: 'retrieving', subQuery: r.sq, hop };
        yield { type: 'retrieved', subQuery: r.sq, hop, count: r.hits.length };
        accumulated = mergeHits(accumulated, r.hits);
      }

      if (hop === MAX_HOPS - 1 || subQueryBudget <= 0) break;

      yield { type: 'thought', text: 'Reviewing what was found and deciding if more is needed…' };
      const reflection = await judgeAndRefine(question, accumulated, alreadyAsked);
      yield {
        type: 'reflect',
        reflection: { sufficient: reflection.sufficient, missing: reflection.missing, hop },
      };

      if (reflection.sufficient || reflection.nextSubQueries.length === 0) break;

      currentQueries = reflection.nextSubQueries.slice(0, subQueryBudget);
      subQueryBudget -= currentQueries.length;
      yield {
        type: 'plan',
        plan: { subQueries: currentQueries, rationale: reflection.missing },
        hop: hop + 1,
      };
    }
  } catch (err) {
    yield { type: 'error', message: err instanceof Error ? err.message : 'Agentic planning failed' };
    return;
  }

  // --- Final answer -------------------------------------------------
  // Bake the multi-hit bonus into `score` so the UI shows the same ordering
  // we used for ranking. Without this, a chunk seen by 2 sub-queries (boost
  // +0.05) can legitimately outrank one seen by 1, but the raw rerank score
  // displayed looks lower — confusing.
  const topHits = accumulated.slice(0, FINAL_CONTEXT).map((h) => ({
    ...h,
    score: combinedScore(h),
  }));
  const sources = buildSources(topHits);
  yield { type: 'sources', sources };

  if (topHits.length === 0) {
    const answer =
      "I couldn't find any code relevant to that question. Try rephrasing, or be more specific about what component / behavior you're asking about.";
    yield { type: 'token', delta: answer };
    const durationMs = Date.now() - startTime;
    const queryId = await persistQuery(projectId, question, answer, [], env.OPENAI_CHAT_MODEL, 0, durationMs);
    yield { type: 'done', queryId, model: env.OPENAI_CHAT_MODEL, durationMs };
    return;
  }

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

  const model = env.OPENAI_CHAT_MODEL;
  const messages: ChatCompletionMessageParam[] = [
    { role: 'system', content: QA_SYSTEM_PROMPT },
    {
      role: 'user',
      content: `**Question:** ${question}\n\n**Relevant code from the project (gathered via multi-hop retrieval):**\n\n${context}`,
    },
  ];

  const openai = getOpenAI();
  let answer = '';
  try {
    const stream = await openai.chat.completions.create({
      model,
      temperature: 0.2,
      max_tokens: 1800,
      stream: true,
      messages,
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
  const queryId = await persistQuery(projectId, question, answer.trim(), sources, model, 0, durationMs);
  logger.info(
    { projectId, hops: MAX_HOPS - Math.max(0, subQueryBudget - MAX_SUBQUERIES), chunks: topHits.length, durationMs },
    'Agentic query answered'
  );
  yield { type: 'done', queryId, model, durationMs };
}

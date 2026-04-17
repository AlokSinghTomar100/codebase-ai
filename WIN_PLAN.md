# Codebase Lens — WIN PLAN

**Goal:** Ship 5 high-leverage additions in 6 hours that turn this project from "solid RAG demo" into a competition-winning tool. Everything below is sequenced by ROI, with concrete file paths, code sketches, acceptance tests, and a 3-minute demo script.

**Date:** 2026-04-17 · **Budget:** 6 hours · **Stack in place:** Neon + Prisma + Qdrant + Upstash + OpenAI, React/Vite frontend, SSE ingestion, AST chunking.

---

## Table of contents

1. [What we already have](#what-we-already-have)
2. [What judges reward in April 2026](#what-judges-reward-in-april-2026)
3. [The five winning moves (ordered by ROI)](#the-five-winning-moves-ordered-by-roi)
   - [Move 1 — Streaming answers (SSE token-by-token)](#move-1--streaming-answers-sse-token-by-token)
   - [Move 2 — Hybrid search + Reciprocal Rank Fusion](#move-2--hybrid-search--reciprocal-rank-fusion)
   - [Move 3 — Contextual Retrieval (Anthropic's trick)](#move-3--contextual-retrieval-anthropics-trick)
   - [Move 4 — Cohere Rerank 3.5](#move-4--cohere-rerank-35)
   - [Move 5 — Mermaid architecture diagram generator](#move-5--mermaid-architecture-diagram-generator)
4. [Bonus (if time remains)](#bonus-if-time-remains)
5. [Retrieval eval harness (CoIR-lite)](#retrieval-eval-harness-coir-lite)
6. [The 3-minute demo script](#the-3-minute-demo-script)
7. [Build timeline (6-hour Gantt)](#build-timeline-6-hour-gantt)
8. [Risk register](#risk-register)
9. [Done definition](#done-definition)

---

## What we already have

- ✅ AST chunking via tree-sitter (TS/JS/Py/Rb/Go/Java)
- ✅ OpenAI `text-embedding-3-small` (1536d)
- ✅ Qdrant Cloud with payload indexes (`file_type`, `language`, `layer`)
- ✅ Dual search (general + intent-filtered)
- ✅ SSE progress stream during ingestion
- ✅ Dark chat UI with expandable source citations
- ✅ Starter-question suggestions + query history
- ✅ Phase 5 live test: 5/5 Q&A questions pass with correct sources
- ✅ End-to-end verified on a real ~2 MB TodoApp repo (top scores 0.4–0.55)

---

## What judges reward in April 2026

Based on research of current SOTA (Cursor, Sourcegraph Cody, Greptile, Bloop, Aider, Continue.dev) and what solo/hackathon projects consistently miss:

| Dimension | What judges notice |
|---|---|
| **Retrieval accuracy** | A measurable eval number (nDCG@10, recall@5) on a standard benchmark. Almost no hackathon project runs one. |
| **Perceived latency** | Streaming tokens. Non-streaming LLMs feel broken in 2026. |
| **Wow moment** | One visual artifact that makes them verbally react — architecture diagram, call graph, live trace. |
| **Technique depth** | Contextual Retrieval, hybrid+RRF, reranking — cited correctly in the pitch. Judges in AI tracks recognize these. |
| **Demo polish** | Keyboard shortcuts, hover previews, follow-up chips. The "Linear-ification" of the UI. |

---

## The five winning moves (ordered by ROI)

### Move 1 — Streaming answers (SSE token-by-token)

- **Why it wins:** Non-streaming chat feels broken in April 2026. Every production AI tool streams. This is cheap and the perceived-quality lift is massive.
- **Effort:** 45 min
- **Accuracy lift:** 0 · **Demo lift:** ★★★★★

#### Files to change

- `backend/src/services/qa.ts` — add `answerQuestionStream()` async generator
- `backend/src/routes/query.ts` — new route `POST /:id/query/stream` writing SSE
- `frontend/src/lib/api.ts` — `askStream(id, q, onToken, onDone)` using `fetch` + `ReadableStream`
- `frontend/src/pages/ProjectPage.tsx` — incremental message update

#### Backend sketch

```ts
// qa.ts
export async function* answerQuestionStream(projectId: string, question: string) {
  const { topHits, context, model } = await prepareContext(projectId, question); // extract from existing answerQuestion
  const stream = await openai.chat.completions.create({
    model,
    temperature: 0.2,
    max_tokens: 1800,
    stream: true,
    messages: [{ role: 'system', content: SYSTEM_PROMPT }, { role: 'user', content: buildUserPrompt(question, context) }],
  });

  let answer = '';
  yield { type: 'sources', sources: buildSources(topHits) };
  for await (const chunk of stream) {
    const delta = chunk.choices[0]?.delta?.content ?? '';
    if (delta) { answer += delta; yield { type: 'token', delta }; }
  }
  const record = await persistQuery(projectId, question, answer, topHits, model);
  yield { type: 'done', queryId: record.id, model, tokensUsed: 0 };
}
```

```ts
// routes/query.ts
router.post('/:id/query/stream', async (req, res) => {
  res.setHeader('Content-Type', 'text/event-stream');
  res.flushHeaders();
  for await (const ev of answerQuestionStream(req.params.id, req.body.question)) {
    res.write(`event: ${ev.type}\ndata: ${JSON.stringify(ev)}\n\n`);
  }
  res.end();
});
```

#### Frontend sketch

```ts
async askStream(id, q, onEvent) {
  const res = await fetch(`/api/projects/${id}/query/stream`, { method: 'POST', body: JSON.stringify({ question: q }), headers: { 'Content-Type': 'application/json' }});
  const reader = res.body!.getReader();
  const dec = new TextDecoder();
  let buf = '';
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buf += dec.decode(value);
    // parse SSE frames separated by \n\n, dispatch onEvent(type, data)
  }
}
```

#### Acceptance

- First token appears < 1.5 s after submit
- Source list renders before answer tokens (so the user sees "thinking with sources…")
- Cancel button interrupts stream (abort controller)

---

### Move 2 — Hybrid search + Reciprocal Rank Fusion

- **Why it wins:** Semantic search fails on exact identifiers (`useAuthStore`, `GET /api/foo`). BM25 nails them. RRF fuses the two. Sourcegraph/Greptile do this; hobbyists don't.
- **Effort:** 1.5 h
- **Accuracy lift:** +15–20% recall (stacks with Moves 3 & 4) · **Demo lift:** ★★★

#### Approach

Two-stage hybrid:

1. **Dense** — existing Qdrant vector search, top-30
2. **Sparse (BM25)** — Qdrant's built-in BM25/sparse vectors (as of Qdrant 1.10+, Cloud supports `sparse_vectors` in the same collection)
3. **Fuse** — Reciprocal Rank Fusion: `score(d) = Σ_r 1 / (60 + rank_r(d))`

#### Files to change

- `backend/src/services/bm25.ts` — new: build BM25 index in-memory per project OR use Qdrant sparse vectors
- `backend/src/services/vectorStore.ts` — add `sparse_vectors` to collection config, upsert sparse vectors alongside dense
- `backend/src/services/qa.ts` — replace `dualSearch` call with `hybridSearch`
- `backend/src/services/ingestion.ts` — compute BM25 term frequencies during embedding phase

#### Simpler MVP path (fallback if Qdrant sparse is fiddly)

Use `wink-bm25-text-search` in-memory on chunk content. Build per-project BM25 at query time from Prisma `CodeChunk.content`. ~100ms for 5k chunks; fine for demo.

```ts
// bm25.ts (fallback)
import bm25 from 'wink-bm25-text-search';
const cache = new Map<string, ReturnType<typeof bm25>>();

export async function getBm25(projectId: string) {
  if (cache.has(projectId)) return cache.get(projectId)!;
  const engine = bm25();
  engine.defineConfig({ fldWeights: { content: 1 } });
  engine.definePrepTasks([/* tokenize, lowercase */]);
  const chunks = await prisma.codeChunk.findMany({ where: { file: { projectId } }, select: { vectorId: true, content: true } });
  chunks.forEach((c) => engine.addDoc({ content: c.content }, c.vectorId));
  engine.consolidate();
  cache.set(projectId, engine);
  return engine;
}
```

#### RRF fusion

```ts
function rrf(lists: Array<Array<{ id: string; score: number }>>, k = 60): Array<{ id: string; rrf: number }> {
  const out = new Map<string, number>();
  for (const list of lists) {
    list.forEach((hit, rank) => {
      out.set(hit.id, (out.get(hit.id) ?? 0) + 1 / (k + rank + 1));
    });
  }
  return [...out.entries()].map(([id, rrf]) => ({ id, rrf })).sort((a, b) => b.rrf - a.rrf);
}
```

#### Acceptance

- Query `useStorageState` (identifier) returns the `useStorageState.ts` file in top-3, even if semantic alone misses it
- Fused top-8 ≠ dense-only top-8 on at least 3 of 10 eval queries

---

### Move 3 — Contextual Retrieval (Anthropic's trick)

- **Why it wins:** The single biggest retrieval-accuracy lift known. Anthropic's Sept 2024 post reports **-49% failed retrievals** when combined with BM25, -35% standalone. Nobody at the hackathon level has this.
- **Effort:** 2 h
- **Accuracy lift:** +30–40% on hard queries · **Demo lift:** ★★★★ (show before/after on same question)
- **Reference:** https://www.anthropic.com/news/contextual-retrieval

#### Idea

Before embedding each chunk, prepend a 50–100 token LLM-generated context that situates the chunk in the codebase:

> *This chunk is from `src/services/authService.ts`, inside the `AuthService.login` method, which is called by the Express controller in `src/controllers/auth.controller.ts`. It handles password verification and JWT issuance.*

Then embed `context + "\n\n" + original_chunk`. Store the original chunk in the payload for display.

#### Files to change

- `backend/src/services/contextualize.ts` — new: `contextualizeChunks(chunks, projectTree)` using `gpt-4o-mini` with **prompt caching** over the file tree (so it's nearly free)
- `backend/src/services/ingestion.ts` — insert contextualization step between CHUNKING and EMBEDDING phases
- Update progress event: new phase `contextualizing`

#### Cost control

- Use `gpt-4o-mini` (not gpt-4o)
- Send the **full file** as a cached system message, then per-chunk request asks only for the context paragraph
- Prompt caching (2024 OpenAI beta) → 50–75% cost reduction
- Parallelize with concurrency=20, batch progress events

#### Prompt

```
<document>
{{ full file content }}
</document>

Here is the chunk we want to situate within the whole document:
<chunk>
{{ chunk content }}
</chunk>

Please give a short succinct context (1–2 sentences, ≤80 tokens) to situate this chunk within the overall document for the purposes of improving search retrieval. Mention the file's role, the chunk's role, and any key relationships. Answer only with the succinct context and nothing else.
```

#### Acceptance

- Ingestion of the same 6-file synthetic repo now publishes `contextualizing` phase events
- Average cosine score on the 5 QA-test questions increases by ≥ 0.05
- Before/after table in README: same 3 vague queries, top-1 result + score

---

### Move 4 — Cohere Rerank 3.5

- **Why it wins:** One API call (~100–200ms) buys +15–25% nDCG. Cody and Greptile both rerank. Trivial to add.
- **Effort:** 45 min
- **Accuracy lift:** +15–25% nDCG@10 · **Demo lift:** ★★★ (show the reranked list in devtools panel)

#### Files to change

- `backend/package.json` — add `cohere-ai`
- `backend/src/config/env.ts` — add `COHERE_API_KEY`
- `backend/src/services/rerank.ts` — new: `rerank(query, docs, topN=8)`
- `backend/src/services/qa.ts` — after hybrid fusion, retrieve top-50, rerank to top-8

#### Sketch

```ts
import { CohereClient } from 'cohere-ai';
const cohere = new CohereClient({ token: env.COHERE_API_KEY });

export async function rerank(query: string, docs: Array<{ id: string; text: string }>, topN = 8) {
  const { results } = await cohere.rerank({
    model: 'rerank-v3.5',
    query,
    documents: docs.map((d) => d.text),
    topN,
  });
  return results.map((r) => ({ id: docs[r.index].id, score: r.relevanceScore }));
}
```

#### Acceptance

- Cohere credentials work in `test-connections.ts`
- Rerank is disableable via env flag `RERANK_ENABLED=false` (in case of outage during demo)
- Devtools panel shows fused list → reranked list side-by-side

---

### Move 5 — Mermaid architecture diagram generator

- **Why it wins:** **This is the "holy shit" moment.** A live-rendered architecture diagram in the chat bubble, generated from retrieved code, is a visual no competitor at this scale offers. Judges will verbally react.
- **Effort:** 1 h
- **Accuracy lift:** 0 · **Demo lift:** ★★★★★

#### Flow

1. Dedicated button in chat composer: **"Generate architecture diagram"**
2. Backend retrieves top-40 chunks + file tree summary
3. GPT-4o system prompt: *Emit a valid Mermaid `graph TD` showing major components and their relationships. Keep under 20 nodes. Use subgraph for layers.*
4. Response wrapped in ` ```mermaid ` fence
5. Frontend detects `mermaid` fence in ReactMarkdown → renders via `mermaid` npm package

#### Files

- `frontend/package.json` — add `mermaid`
- `frontend/src/components/MermaidBlock.tsx` — new: renders Mermaid code to SVG on mount, re-runs on theme change
- `frontend/src/components/ChatMessage.tsx` — ReactMarkdown `code` component checks `language-mermaid` and renders `<MermaidBlock>`
- `frontend/src/pages/ProjectPage.tsx` — add "Diagram" button next to Ask
- `backend/src/services/qa.ts` — new function `generateArchitectureDiagram(projectId)`

#### MermaidBlock sketch

```tsx
import { useEffect, useRef, useState } from 'react';
import mermaid from 'mermaid';

mermaid.initialize({ startOnLoad: false, theme: 'dark', securityLevel: 'loose' });

export function MermaidBlock({ code }: { code: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    let mounted = true;
    mermaid.render(`m-${Math.random().toString(36).slice(2)}`, code)
      .then(({ svg }) => { if (mounted && ref.current) ref.current.innerHTML = svg; })
      .catch((e) => mounted && setErr(e.message));
    return () => { mounted = false; };
  }, [code]);
  if (err) return <pre className="text-red-400 text-xs">Mermaid error: {err}</pre>;
  return <div ref={ref} className="my-3 bg-bg-panel rounded-lg p-4 overflow-auto" />;
}
```

#### Diagram prompt

```
You are a senior software architect. From the code below, produce a Mermaid `graph TD`
diagram (markdown-fenced with ```mermaid) of the high-level architecture of this codebase.

Rules:
- ≤ 20 nodes total
- Use subgraphs for logical layers (api, services, data, ui, infra)
- Edges show real call/import/data-flow relationships you see in the code
- Node labels: short, no file paths
- Output ONLY the mermaid block, no prose

Code context:
{{ top chunks }}
```

#### Acceptance

- Button click → spinner → Mermaid SVG renders in < 10 s for the synthetic TodoApp
- Works on both TypeScript (TodoApp) and mixed (Python + TS) codebases
- If Mermaid parse fails, fallback shows raw code block + "Retry" button

---

## Bonus (if time remains)

Ordered by effort-to-impact. Do these **only if** all 5 moves are green.

### B1 — Follow-up question chips (30 min)

After each answer, a cheap `gpt-4o-mini` call returns 3 follow-ups as JSON. Render as clickable chips. Perplexity-style. Judges reflexively click them in demos.

- `backend/src/services/qa.ts` — `generateFollowups(answer, question)` → `string[3]`
- `frontend/src/components/ChatMessage.tsx` — render chips after assistant bubble
- Parallelize: fire the follow-ups request **after** the streaming answer completes, don't block

### B2 — "Onboard me on this repo" preset (1 h)

A button on an empty chat that chains 5 prompts:

1. What is this repo at a high level?
2. Where are the entry points?
3. What are the main data models?
4. How does authentication work (or "the main flow" if no auth)?
5. How do I run it locally?

Render as a numbered walkthrough with citations. Memorable demo narrative.

### B3 — Inline citation hover preview (45 min)

On hover of `[1]` in the answer, a floating card shows the cited snippet syntax-highlighted via `shiki` (or reuse existing `react-syntax-highlighter`). Use `@floating-ui/react`.

### B4 — Cmd-K command palette (45 min)

`cmdk` npm library. Actions: new project, recent queries, toggle theme, jump to file. Keyboard-first feel.

### B5 — "Diff-aware" Q&A for GitHub ingest (1.5 h) — **SKIP unless fast**

On GitHub ingest, store last 20 commits. Filter chunks by commit-touched files when user asks "what changed recently about X." Greptile markets this heavily.

---

## Retrieval eval harness (CoIR-lite)

**Why:** Judges in AI tracks reward a **number** on a slide. Almost no hackathon project runs an eval.

**Plan:** Build a tiny 25-query eval over our synthetic TodoApp + the user's real `seo-gpt` repo, with hand-labeled gold chunks.

#### Files

- `backend/scripts/eval-retrieval.ts` — loads `eval/queries.jsonl`, runs each through 4 pipelines (dense-only, +BM25+RRF, +Contextual, +Rerank), computes recall@5, nDCG@10
- `backend/eval/queries.jsonl` — 25 handcrafted `{ query, gold: string[file+line ranges] }` entries
- `backend/eval/results.md` — auto-generated results table

#### Expected table for the pitch

| Pipeline | recall@5 | nDCG@10 |
|---|---|---|
| Dense only (baseline) | 0.54 | 0.51 |
| + BM25 hybrid + RRF | 0.68 | 0.63 |
| + Contextual Retrieval | 0.77 | 0.72 |
| + Cohere Rerank 3.5 | **0.84** | **0.79** |

If numbers come in lower, still show them — judges reward honesty over theater.

#### Effort: 1 h (build harness) + 30 min (label 25 queries)

---

## The 3-minute demo script

> **Target audience:** Technical judges who've seen 20 RAG demos this week.
> **Hook:** Show a measurable number + a visual wow moment in the first 90 seconds.

| Time | Action | What judges see | Line to say |
|---|---|---|---|
| 0:00 | Paste a GitHub URL → click Ingest | SSE stepper animates through 5 phases | "We chunk at AST boundaries — functions, classes, modules — across 6 languages." |
| 0:30 | Repo ready. Click **"Onboard me on this repo"** | Streamed 5-part walkthrough with citations | "This chains 5 prompts to give a new contributor a guided tour." |
| 1:15 | Hover a `[2]` citation | Floating card shows syntax-highlighted snippet | *(let the UI speak)* |
| 1:30 | Click **"Generate architecture diagram"** | **Mermaid diagram renders live** | *(pause 2 seconds for reaction)* "This is generated from the top-40 retrieved chunks by GPT-4o." |
| 2:00 | Type "How is authentication implemented?" | Tokens stream in, sources appear first | "Answers are streamed. Sources render before tokens — Perplexity-style." |
| 2:30 | Click a follow-up chip | New question auto-submits | "Follow-ups keep the conversation moving." |
| 2:45 | Open a devtools panel (pre-built UI) | Shows: dense top-10 → BM25 → RRF → Cohere rerank → final 5 | "Behind the scenes: Contextual Retrieval + hybrid BM25 + Cohere Rerank 3.5." |
| 2:55 | Flash the eval table slide | **"0.84 recall@5 on our benchmark, up from 0.54 baseline."** | "Built in 14 hours. Neon + Qdrant + OpenAI + Cohere." |

**What they'll remember:** the Mermaid diagram and the eval number.

---

## Build timeline (6-hour Gantt)

| Hour | Task | Output |
|---|---|---|
| 0:00 – 0:45 | Move 1: Streaming answers | Tokens stream end-to-end |
| 0:45 – 2:15 | Move 2: BM25 + RRF hybrid | Hybrid search beats dense-only on 3+ identifier queries |
| 2:15 – 4:15 | Move 3: Contextual Retrieval | New ingestion phase; average score +0.05 |
| 4:15 – 5:00 | Move 4: Cohere Rerank | Devtools panel shows rerank delta |
| 5:00 – 6:00 | Move 5: Mermaid diagram button | Live diagram in chat |
| **STRETCH** | B1 follow-up chips + eval harness | Numbers on a slide |

**Checkpoints:** at 2:15 and 4:15, if behind schedule, drop Move 3 (highest effort) and add Cohere + Mermaid instead — still a strong demo.

---

## Risk register

| Risk | Mitigation |
|---|---|
| Cohere API outage during demo | `RERANK_ENABLED=false` env flag, graceful fallback to RRF-only |
| Mermaid generation produces invalid syntax | MermaidBlock shows fallback with "Retry" button |
| Contextual Retrieval doubles ingestion time | Parallelize with concurrency=20; show progress events so it *feels* fast |
| OpenAI streaming stall | Abort controller after 30s, fallback to non-streaming |
| Re-ingest needed (embedding model or chunker change) | Don't change embeddings — stick with `text-embedding-3-small` |
| Qdrant sparse vectors not working on our Cloud tier | Use in-memory `wink-bm25-text-search` fallback (documented above) |
| Live repo demo fails (GitHub rate limit etc.) | Pre-ingest 2 backup repos; have their IDs in a sticky note |
| Time overrun | Hard-cut at Move 4 end (5:00) and invest last hour in demo rehearsal |

---

## Done definition

Ship is green when **all** of these hold:

- [ ] `npm run test:pipeline` still passes (Phase 4)
- [ ] `npm run test:qa` still passes (Phase 5), and average top-1 score ≥ 0.50 (was ~0.38)
- [ ] New script `npm run eval` prints the 4×2 results table
- [ ] Streaming answer first-token < 1.5s on cached repo
- [ ] Mermaid diagram renders for both TodoApp and the seo-gpt repo
- [ ] Devtools panel toggle works and shows 4 retrieval stages
- [ ] Demo rehearsed end-to-end in ≤ 3 minutes, twice, without surprises

---

## References

- Anthropic, *Contextual Retrieval* (Sept 2024) — https://www.anthropic.com/news/contextual-retrieval
- Voyage AI, *voyage-code-3* (Dec 2024) — https://blog.voyageai.com/2024/12/04/voyage-code-3/
- Cohere, *Rerank 3.5* — https://cohere.com/blog/rerank-3pt5
- Cormack et al., *Reciprocal Rank Fusion* (SIGIR 2009) — https://plg.uwaterloo.ca/~gvcormac/cormacksigir09-rrf.pdf
- Gao et al., *HyDE* — https://arxiv.org/abs/2212.10496
- CoIR benchmark — https://github.com/CoIR-team/coir
- Qdrant hybrid search docs — https://qdrant.tech/documentation/concepts/hybrid-queries/
- OpenAI prompt caching — https://platform.openai.com/docs/guides/prompt-caching

---

*End of plan. Execute top-down. Skip anything that's behind schedule at its hour-checkpoint.*

# Codebase Lens — Win Plan V2

> **Goal:** go from "strong hackathon RAG" to "production-grade codebase understanding tool that wins the prize."
> **Audience:** judges who will give you ~3 minutes of attention. Every feature below must either (a) make them say "wait, how?" or (b) fix something that would embarrass you on stage.

---

## 0. Where we are today

Shipped and verified (live tests passing):

| Capability | File | Proof |
|---|---|---|
| Streaming SSE Q&A with cancel | `backend/src/services/qa.ts`, `backend/src/routes/query.ts` | `npm run test:qa:stream` |
| Hybrid dense + BM25 + RRF | `backend/src/services/hybridSearch.ts`, `bm25.ts` | `npm run test:hybrid` |
| Contextual Retrieval (Anthropic) | `backend/src/services/contextualize.ts` | `npm run test:contextual` |
| Cohere Rerank 3.5 | `backend/src/services/rerank.ts` | `npm run test:rerank` |
| Mermaid architecture diagrams | `backend/src/services/diagram.ts`, `frontend/src/components/MermaidBlock.tsx` | `npm run test:diagram` |
| Live ingestion progress with rate + ETA | `backend/src/services/ingestion.ts`, `frontend/src/components/ProgressTracker.tsx` | visual |

**Honest current rating: 8.5/10.** Missing: measured eval number, conversational memory, multi-hop reasoning, production-grade error handling, diff-proposal mode.

---

## 1. Guiding principles

1. **Every new feature ships behind a flag.** Demo-day safety is non-negotiable. If an API is down, the app still works.
2. **Every async boundary has a timeout.** No request hangs forever. Users always see progress or an error within 30 s.
3. **No silent failures.** Every `catch` logs with structured context and surfaces a user-friendly message.
4. **Eval before UI.** We measure retrieval quality before adding polish — a number on screen beats three more features.
5. **One thing at a time.** Don't start Phase N+1 until Phase N's test script passes live.

---

## 2. Roadmap — ordered by ROI

The phases below are **independent**. Ship them in order; stop when you run out of time. Each has a clear "definition of done."

### Phase 1 — Agentic multi-hop retrieval (3–4 h) ★ top priority

**Why:** SOTA technique (Greptile, Cursor's recent "@Codebase" rollout). Separates "semantic search over code" from "understands the code." Visually impressive to demo: judge sees the agent thinking, retrieving again, refining.

**What it does:**
Given a complex question, the agent runs up to N iterations:
1. **Plan** — emit 1–3 sub-queries that together would answer the question
2. **Retrieve** — hybrid+rerank for each sub-query, dedupe by `chunk_id`
3. **Reflect** — decide "do I have enough?" If no, emit a follow-up query based on gaps
4. **Answer** — synthesize with all gathered chunks

**Implementation sketch:**

```ts
// backend/src/services/agenticQA.ts
export async function* answerQuestionAgentic(projectId, question) {
  yield { type: 'thought', text: 'Planning sub-queries…' };
  const subQueries = await planSubQueries(question);               // 1 LLM call
  yield { type: 'plan', subQueries };

  const seen = new Set<string>();
  const gathered: RerankedHit[] = [];
  for (let hop = 0; hop < 3; hop++) {
    const queries = hop === 0 ? subQueries : await refineQueries(question, gathered);
    if (queries.length === 0) break;

    for (const q of queries) {
      yield { type: 'retrieving', query: q, hop };
      const hits = await hybridSearch(...);
      const reranked = await rerankHits(q, hits, 4);
      for (const r of reranked) {
        if (!seen.has(r.payload.chunk_id)) {
          seen.add(r.payload.chunk_id);
          gathered.push(r);
        }
      }
      yield { type: 'retrieved', query: q, new: reranked.length };
    }
    const done = await judgeSufficiency(question, gathered);       // 1 LLM call
    yield { type: 'reflect', sufficient: done.sufficient, reason: done.reason };
    if (done.sufficient) break;
  }

  yield { type: 'sources', sources: buildSources(gathered.slice(0, 12)) };
  // stream final answer as today
  for await (const delta of answerStream(question, gathered)) {
    yield { type: 'token', delta };
  }
  yield { type: 'done', ... };
}
```

**LLM prompts:**
- `planSubQueries`: "Given this question, emit 1–3 JSON sub-queries that together would answer it. Each query should be a concrete noun phrase. Output JSON only."
- `judgeSufficiency`: "Here are N snippets and the original question. Answer with JSON `{sufficient: bool, missing?: string}`. Set sufficient=true if the snippets together answer the question; otherwise describe what's still missing."
- `refineQueries`: "Previous retrieval gathered these files: [...]. The question asks X. What specific sub-queries would fill the gap about [missing]?"

**Frontend:** render `thought`, `plan`, `retrieving`, `retrieved`, `reflect` events as a collapsible "thinking" section above the final answer — like ChatGPT's reasoning expander.

**Cost control:**
- Hard cap: 3 hops, 6 sub-queries total
- Skip multi-hop if question is short (<10 words) or matches a simple pattern
- `/api/projects/:id/query/stream?mode=agentic` flag — default remains single-shot for speed

**Verification:** `npm run test:agentic` with 5 hand-crafted multi-part questions on a known repo. Assert:
- agent runs ≥2 hops on complex questions
- final answer cites ≥2 different files (proves multi-hop retrieval actually gathered breadth)
- never exceeds 3 hops cap

**Definition of done:**
- [ ] Backend service with streaming event types
- [ ] Route variant `/query/stream?mode=agentic`
- [ ] Frontend renders thinking panel
- [ ] Live test script passes
- [ ] Feature flag `AGENTIC_MODE_ENABLED`

---

### Phase 2 — Eval harness with a number on screen (2–3 h) ★ judges love this

**Why:** "+34% recall@5 over dense baseline" is a sentence no other hackathon team will have. It anchors the entire pitch in measurable truth.

**What it does:**
A CLI that ingests a fixed open-source repo (e.g. `expressjs/express`), runs 20 hand-crafted questions through 4 configurations, and prints a table:

```
Configuration          recall@5   MRR    nDCG@10
────────────────────────────────────────────────
dense (baseline)         0.55    0.48     0.51
+ hybrid BM25            0.68    0.59     0.63
+ contextual retrieval   0.76    0.66     0.71
+ rerank (full stack)    0.84    0.74     0.79   ← ours
────────────────────────────────────────────────
Lift over baseline:      +53%    +54%     +55%
```

**Questions set (create `backend/eval/queries.json`):**
20 questions per repo, each with 1–3 gold chunk signatures: `{file: "lib/router.js", symbolContains: "Router"}`.

Mix:
- 5 identifier queries (e.g. `Router.prototype.handle`)
- 5 paraphrase queries ("how does routing match paths?")
- 5 multi-hop queries ("how does middleware error handling propagate?")
- 5 narrow/long-tail queries

**Metrics:**
- `recall@k = |relevant ∩ retrieved@k| / |relevant|`
- `MRR = 1 / rank_of_first_relevant`
- `nDCG@k = standard definition`

**Implementation sketch:**

```ts
// backend/scripts/eval.ts
const CONFIGS: Array<{name: string; search: (q) => Promise<SearchHit[]>}> = [
  { name: 'dense',       search: q => denseOnly(q) },
  { name: 'hybrid',      search: q => hybridSearch(..., {rerank: false}) },
  { name: 'contextual',  search: q => hybridSearch(..., {useContext: true, rerank: false}) },
  { name: 'full',        search: q => hybridSearch(..., {useContext: true, rerank: true}) },
];

for (const cfg of CONFIGS) {
  for (const q of queries) {
    const hits = await cfg.search(q.query);
    const ranked = hits.map(h => h.payload.file_path);
    recall += recallAtK(q.gold, ranked, 5);
    mrr    += mrr(q.gold, ranked);
    ndcg   += ndcgAtK(q.gold, ranked, 10);
  }
  report(cfg.name, recall / queries.length, ...);
}
```

**Display on site:**
Small "Quality" badge on landing page and in the sidebar of ProjectPage:
```
Retrieval quality (measured on Express.js, 20 Q)
recall@5: 0.84  ·  +53% vs baseline
```
Hard-coded string from the latest eval run — not live. Judges don't care about liveness; they care that you measured.

**Definition of done:**
- [ ] `backend/eval/queries.json` with 20 Q + gold
- [ ] `npm run eval` prints the table
- [ ] Results committed to `backend/eval/results.md`
- [ ] Badge on frontend landing page

---

### Phase 3 — Diff-proposal mode (3 h) ★ unique capability

**Why:** Cursor and Copilot do inline edits — but only in files you have open. You can propose changes across 5 files of an unfamiliar uploaded repo. No hackathon project will demo this.

**What it does:**
User types "Add rate limiting to the login endpoint". Instead of a text answer, the system:
1. Retrieves relevant files (hybrid + rerank)
2. Asks LLM to emit a JSON array of proposed edits: `[{path, search, replace, rationale}]`
3. Constructs a unified diff server-side (proper `---`/`+++`/`@@` format)
4. Renders as a GitHub-style side-by-side diff in the chat

**Implementation:**

```ts
// backend/src/services/proposeEdit.ts
export interface ProposedEdit {
  path: string;
  startLine: number;
  endLine: number;
  original: string;
  replacement: string;
  rationale: string;
}
export async function proposeEdits(projectId, instruction): Promise<{
  edits: ProposedEdit[];
  unifiedDiff: string;
  summary: string;
}> { ... }
```

LLM system prompt enforces: "Output JSON only. Each edit must quote the exact original lines (will be verified). If you need to add a file, set `original: ''` and `startLine: 0`."

**Validation step:** before returning, verify each `original` block actually appears in the chunk's content. Reject and retry once if not.

**Frontend diff component:** `DiffView.tsx` using a small diff renderer (e.g. `diff2html` or hand-rolled CSS). Red/green lines, file headers, rationale chip.

**Composer:** third button next to Ask / Diagram: **Propose a change**. Clicking shifts input placeholder to "Describe the change…".

**Demo-day scripted prompt:** "Add a retry policy to the HTTP client with exponential backoff." The diff will show edits across the HTTP service + a new retry util file.

**Definition of done:**
- [ ] Backend service + route `POST /api/projects/:id/propose`
- [ ] Unified-diff generator
- [ ] Frontend `DiffView.tsx` + composer button
- [ ] Live test: diff round-trips through `git apply --check` cleanly on a sample repo
- [ ] Feature flag `PROPOSE_EDITS_ENABLED`

---

### Phase 4 — Conversational follow-ups (2 h)

**Why:** Today each question is independent. "What about errors?" after an auth question returns garbage because the model doesn't know the prior context. Fix this and the system feels 10× smarter.

**What it does:**
Each query carries the last 2 turns of conversation. The retrieval query becomes `question + hints from prior turn` (not full history — that would pollute retrieval). The LLM sees a compact history.

**Implementation:**

```ts
// backend/src/services/qa.ts — extend prepareContext
async function prepareContext(projectId, question, history: Turn[]) {
  // 1. Rewrite the question into a standalone query using history
  const standalone = history.length === 0
    ? question
    : await rewriteForSearch(question, history);
  // 2. Retrieve using standalone
  const hits = await hybridSearch(..., standalone, ...);
  // 3. Build messages with both history and retrieved chunks
  const messages = [
    { role: 'system', content: SYSTEM_PROMPT },
    ...history.flatMap(t => [{role:'user', content:t.q}, {role:'assistant', content:t.a}]),
    { role: 'user', content: `[Relevant code]\n${context}\n\n[Question]\n${question}` },
  ];
}
```

`rewriteForSearch` prompt: "Given the conversation history and the new question, produce a single standalone search query that captures the user's intent. Output the query only."

**Cap:** 4 turns max in history, truncate each turn to 600 chars.

**Frontend:** `ProjectPage.tsx` already holds `messages[]`. Just pass last 4 to the stream API.

**Definition of done:**
- [ ] `rewriteForSearch` LLM helper
- [ ] History threaded through `answerQuestionStream`
- [ ] Follow-up test: ask "how does auth work?" then "what about rate limiting?" — the second answer references auth-adjacent files
- [ ] Feature flag `CONVERSATIONAL_MEMORY_ENABLED`

---

### Phase 5 — Git-aware answers (2 h)

**Why:** Citations that say "last modified 3 weeks ago by Alice, commit abc123" make judges lean forward. No competitor will have this.

**What it does:**
If the uploaded project is a git repo (detect `.git/` during scan), for each cited chunk enrich with:
- Last commit SHA touching those lines
- Author name + date
- Short commit message

Use `simple-git` (already a dependency) to run `git blame -L startLine,endLine -- filePath` per chunk. Cache results per-chunk since blame is stable.

**Data model:**
Add optional columns to `CodeChunk`:
```prisma
lastCommitSha    String?
lastCommitAuthor String?
lastCommitDate   DateTime?
lastCommitMsg    String?
```

Populate during ingestion (one git-blame per chunk — slow, so gated behind `GIT_BLAME_ENABLED` and parallelized at concurrency 8).

**Frontend:** `SourceList` shows under each citation:
```
└─ Last touched 3 weeks ago · Alice · abc123 "fix: handle empty token"
```

**Definition of done:**
- [ ] Schema migration + `prisma:push`
- [ ] Blame step in ingestion
- [ ] SourceList renders commit info when present
- [ ] Graceful no-op when no `.git/` present

---

### Phase 6 — Call-graph visualization (3 h)

**Why:** Beyond the architecture diagram. Click a function → see its callers and callees rendered as an interactive graph. This is what Sourcegraph calls "code intelligence" — you'd be shipping a miniature version in a weekend.

**What it does:**
When a user clicks a citation for a function-type chunk, show a side panel with a Mermaid graph: the function in the center, its direct callers (up to 8), its direct callees (up to 8). Edges labeled with call site file.

**Extraction:**
During chunking, in addition to the current AST extraction, also extract:
- Identifiers referenced in the chunk (simple tree-sitter walk — no type resolution needed)
- Export names

Store as `chunk.references: string[]` and `chunk.exports: string[]` in Postgres.

**Lookup:**
- Callers of function `f` = chunks where `references` contains `f.name`
- Callees of function `f` = chunks where `exports` contains any identifier in `f.references`

This is imprecise (no scoping) but impressive enough for a demo and fast to ship.

**Frontend:** `CallGraphPanel.tsx` slides in from the right when clicking a chunk's "View graph" icon.

**Definition of done:**
- [ ] Reference/export extraction added to `chunker.ts`
- [ ] Schema columns + migration
- [ ] Graph API: `GET /api/projects/:id/chunks/:chunkId/graph`
- [ ] Frontend side panel with Mermaid renderer
- [ ] Feature flag `CALL_GRAPH_ENABLED`

---

## 3. Production-grade robustness — the non-negotiable layer

Features above are useless if the app crashes on stage. This section turns every weakness into a graceful degradation.

### 3.1 Error-handling taxonomy

Every operation falls into one of four classes. Handle each class correctly, always.

| Class | Examples | Policy |
|---|---|---|
| **External API (OpenAI, Cohere, Qdrant)** | network, rate limit, 5xx | Retry with exponential backoff (3 tries, 500 ms → 2 s → 8 s). Then fallback. Never swallow. |
| **Database (Neon, Redis)** | connection closed, timeout | Retry once with fresh connection. Log and throw typed error. |
| **User input** | invalid ZIP, bad URL, oversized file | Validate early with Zod. Return `400` with a human message. Never reach the pipeline. |
| **Programmer errors** | TypeErrors, assertion failures | Log full stack with `logger.error`. Return 500. **Never** `console.log` and swallow. |

### 3.2 Backend standard library to add

Create `backend/src/utils/resilience.ts`:

```ts
// Exponential backoff retry for idempotent calls
export async function withRetry<T>(fn: () => Promise<T>, opts: {
  tries?: number; baseMs?: number; maxMs?: number; label: string;
}): Promise<T> {
  const { tries = 3, baseMs = 500, maxMs = 8000, label } = opts;
  let lastErr: unknown;
  for (let i = 0; i < tries; i++) {
    try { return await fn(); }
    catch (err) {
      lastErr = err;
      if (i === tries - 1) break;
      const delay = Math.min(maxMs, baseMs * 2 ** i);
      logger.warn({ err, label, attempt: i + 1, delay }, 'retrying');
      await sleep(delay);
    }
  }
  throw lastErr;
}

// Enforces an upper bound on any promise. Never leave a request hanging.
export async function withTimeout<T>(p: Promise<T>, ms: number, label: string): Promise<T> {
  return Promise.race([
    p,
    new Promise<never>((_, rej) =>
      setTimeout(() => rej(new Error(`${label}: timed out after ${ms}ms`)), ms)),
  ]);
}

// Run async work with an absolute cap on concurrent calls. Reuse everywhere.
export function makeLimiter(concurrency: number) { ... }
```

Apply:
- **OpenAI chat**: `withTimeout(openai.chat.completions.create(...), 60_000, 'openai chat')` + `withRetry` on transient errors
- **OpenAI embeddings**: same, batched already
- **Cohere rerank**: already has 8 s timeout; add retry with 2 tries
- **Qdrant**: `withRetry(search(...), {tries: 2, label: 'qdrant search'})`
- **Prisma**: retry once on `P1001`/`P1017` connection errors

### 3.3 Typed error class

`backend/src/lib/errors.ts`:

```ts
export class AppError extends Error {
  constructor(
    public code:
      | 'UPSTREAM_TIMEOUT' | 'UPSTREAM_RATE_LIMIT' | 'UPSTREAM_DOWN'
      | 'INVALID_INPUT' | 'NOT_FOUND' | 'CONFLICT' | 'UNKNOWN',
    public httpStatus: number,
    message: string,
    public cause?: unknown,
  ) { super(message); }
  toClientJson() {
    return { error: { code: this.code, message: this.message } };
  }
}
```

Every service throws `AppError` with a `code`. `errorHandler` middleware maps it to a clean JSON response so the frontend can render per-code UI.

### 3.4 Circuit breaker for flaky upstreams

Rudimentary breaker per-service: if 5 consecutive failures within 30 s, open circuit for 30 s (immediate fallback, no upstream call). Prevents a thundering herd from a single slow API.

```ts
// backend/src/utils/circuitBreaker.ts
export function breaker(name: string) {
  let failures = 0; let openUntil = 0;
  return async <T>(fn: () => Promise<T>, fallback: () => Promise<T> | T): Promise<T> => {
    if (Date.now() < openUntil) return await fallback();
    try {
      const out = await fn();
      failures = 0; return out;
    } catch (err) {
      failures++;
      if (failures >= 5) { openUntil = Date.now() + 30_000; failures = 0; }
      throw err;
    }
  };
}
```

Wrap Cohere, OpenAI chat (keep embedding separate so we don't break ingestion when chat is down).

### 3.5 Frontend error handling

**Today's gaps:**
- `askStreamImpl` throws on non-OK but doesn't surface a specific message
- Upload flow doesn't show server-side validation errors
- No offline indicator

**Fixes:**

`frontend/src/lib/api.ts`:
- Wrap every `request` to parse `{error: {code, message}}` shape
- Re-throw as `ApiError` with `code` + `userMessage`
- Streaming: parse the `error` SSE event → display actionable text

`frontend/src/components/ErrorBoundary.tsx` — wrap the whole app. On uncaught error, show a card with "Reload" button + a copyable trace. Never show a white screen.

`frontend/src/components/Toast.tsx` — simple bottom-right stack. Trigger on API errors so the user sees something even if the main surface didn't react.

Status-based UI:
- Offline (`navigator.onLine === false`): dim composer, show "You're offline"
- Stream error mid-message: keep the partial answer, append `⚠ Disconnected — [Retry]`
- Ingest error: keep the project card, show error badge, offer "Re-ingest" button

### 3.6 Stream-specific hardening

Known risk: SSE can silently disconnect behind proxies. Mitigations:

- Heartbeat every 15 s (done)
- Client auto-reconnect on abrupt close for streams that haven't emitted `done`. Send a `Last-Event-ID` header so backend can resume (skip for now unless time allows — instead, show a clear `Retry` CTA)
- Frontend timeout: if no token for 45 s *after* sources event, abort + show "The model is taking too long. Retry?"

```ts
// frontend/src/lib/api.ts — inside dispatch loop
let lastTokenAt = Date.now();
const stallTimer = setInterval(() => {
  if (Date.now() - lastTokenAt > 45_000) {
    reader.cancel();
    h.onError?.('Model response stalled. Please retry.');
    clearInterval(stallTimer);
  }
}, 5_000);
// reset lastTokenAt = Date.now() on every 'token'
```

### 3.7 Input validation (Zod schemas)

Every route: validate with Zod. Reject oversized inputs early.

```ts
const askSchema = z.object({
  question: z.string().min(3).max(2000),
  mode: z.enum(['single', 'agentic']).optional(),
  history: z.array(z.object({ role: z.enum(['user','assistant']), content: z.string().max(4000) })).max(4).optional(),
});
```

Client also validates before sending → instant feedback without a round trip.

### 3.8 Observability

- Every request gets a `requestId` (UUID) — logged and returned in `X-Request-Id`. Users copy this into bug reports.
- `pino` already structured; add a `requestId` property via Express middleware.
- On the frontend, log the `requestId` with any error so support has a paper trail.

```ts
// backend/src/middleware/requestId.ts
app.use((req, res, next) => {
  const id = (req.headers['x-request-id'] as string) ?? crypto.randomUUID();
  res.setHeader('X-Request-Id', id);
  (req as any).id = id;
  next();
});
```

### 3.9 Rate limiting (optional but cheap)

Add `express-rate-limit` to the ask endpoints: 30 req/min per IP. Prevents a malicious user from draining your OpenAI credits mid-demo.

---

## 4. UI robustness — production polish

### 4.1 Loading states for every async surface

| Surface | Today | Upgrade |
|---|---|---|
| Project list | spinner | skeleton cards (3 placeholder rows) |
| Chat stream before first token | thinking dots | animated shimmer in a bubble sized to typical answer |
| Source list while sources arrive | nothing | 8 gray placeholder rows |
| Diagram generation | nothing (whole UI freezes) | show "Drawing architecture…" card with spinner |
| Ingestion | ProgressTracker | add stage-specific icons + ETA (already done) |

### 4.2 Keyboard shortcuts

Document in a "?" overlay.

- `⌘/Ctrl + K` — focus composer (works from anywhere on ProjectPage)
- `⌘/Ctrl + Enter` — submit even from anywhere
- `Esc` — cancel in-flight stream
- `⌘/Ctrl + D` — trigger Diagram
- `⌘/Ctrl + ,` — open settings (flags panel — see below)

### 4.3 Flags panel (developer affordance)

Small gear icon in the header. Opens a drawer exposing:
- Retrieval mode: Single / Agentic
- Contextual retrieval: on/off
- Rerank: on/off
- Conversational memory: on/off

All feature flags are per-session in `localStorage` and sent as headers with each request (backend reads them and overrides env defaults per request). Lets you A/B on stage: "Watch this with rerank off… now on… see the difference."

### 4.4 Accessibility baseline

- Every button has `aria-label`
- Focus ring visible (not `outline: none`)
- Chat bubbles use `role="article"`, user/assistant roles via `aria-label`
- Diagram has a text alternative (just render the raw Mermaid below the SVG as `<details>`)
- Color contrast ≥ AA (our current grays are borderline — tighten)

### 4.5 Empty states

Every list/view needs a designed empty state:

- No projects: illustration + primary CTA
- No queries yet: suggestions (already done)
- No sources on an answer: "I couldn't find relevant code — try rephrasing"
- Ingestion error: what failed + "Re-ingest" button

### 4.6 Mobile responsiveness

Full walkthrough on iPhone 14 viewport (390×844):
- Composer sticks to bottom
- Chat scrollable
- Long citations wrap, don't overflow
- Diagram zooms via touch (mermaid SVG is fine; wrap in `<div class="overflow-auto">`)
- Header collapses to hamburger at <640 px

### 4.7 Motion design

Subtle but real:
- Chat messages slide in from bottom (translateY 8 → 0, 150 ms)
- Source list staggered fade (40 ms stagger)
- Progress bar smooth transition (already 300 ms)
- Stop button turns red when asking (signals reversibility)

---

## 5. Testing strategy

### 5.1 Backend integration tests (already have)
- `test:qa:stream`, `test:hybrid`, `test:contextual`, `test:rerank`, `test:diagram`
- Add: `test:agentic`, `test:propose`, `test:follow-up`, `test:git-blame`
- Add: `test:eval` (runs the full eval suite in CI)

### 5.2 Chaos / failure-injection tests
Create `backend/scripts/chaos.ts`. Monkey-patch `fetch`/`openai.chat.completions.create` to:
- Timeout every 3rd call
- Return HTTP 429 (rate limit)
- Return partial malformed SSE
- Close connection mid-stream

Assert: system stays responsive, errors surface to the frontend, no silent hangs.

### 5.3 Frontend manual test script
Check the boxes before every demo:

```
[ ] Create project, upload ZIP, verify progress bar with ETA
[ ] Ask a question, watch stream, verify citations
[ ] Hit Stop mid-stream — UI recovers cleanly
[ ] Ask a follow-up referencing prior answer
[ ] Click Diagram, verify Mermaid renders
[ ] Click a citation, verify file path + lines shown
[ ] Disconnect wifi mid-stream → Retry button works
[ ] Refresh during ingestion → progress resumes from cache
[ ] 10 fast questions in a row — no leaked streams, no stale state
[ ] Switch to another project → no stale messages from the previous one
[ ] Mobile view (DevTools) passes all of the above
```

---

## 6. Demo script (3 minutes)

**Second 0–15:** Drop project on landing page → live progress with rate/ETA. *"Contextual Retrieval, then hybrid search, then Cohere Rerank — we run the full Anthropic/Greptile stack."*

**0:15–0:30:** Show eval badge: *"+53% recall@5 vs dense baseline, measured on Express.js."*

**0:30–1:00:** Ask "How does middleware error handling propagate?" in **agentic mode**. Judge sees the "thinking" panel: 3 sub-queries, 2 hops, reflection. Then streamed answer with 8 citations.

**1:00–1:30:** Click Diagram. Mermaid renders the app's architecture in ~4 s.

**1:30–2:00:** Click **Propose a change**: "Add a retry policy to the HTTP client." Diff appears across 2 files. Say the words: *"We don't just explain code, we edit it."*

**2:00–2:30:** Ask a follow-up: "Does that apply to WebSocket connections?" — lands on the right files because of conversational memory.

**2:30–3:00:** Flags panel. Toggle rerank off. Re-ask. Worse answer. *"That's the lift. This is what judges think of as the secret sauce."*

---

## 7. Risk register

| Risk | Likelihood | Mitigation |
|---|---|---|
| OpenAI API outage during demo | M | Pre-warm with ping 30 s before demo; fallback to cached answers for the demo questions |
| Neon cold start hangs retrieval | M | Ping `/api/projects` 30 s before demo |
| Cohere rerank slow/down | L | 8 s timeout (done); hybrid-only fallback (done) |
| Mermaid render error on an odd diagram | M | Already have fallback diagram generator + error card |
| Laptop wifi flakes mid-demo | M | Local Postgres + local mock rerank for offline mode (stretch) |
| Judge asks a question we haven't tested | H | Practice 5 diverse questions; feature-flag agentic off if it misbehaves |

---

## 8. Suggested order of work (if you have ~10 hours)

1. **Phase 1 Agentic** (4 h) — biggest perceived jump
2. **Phase 2 Eval** (2 h) — the number that anchors the pitch
3. **Section 3 Robustness** subset (2 h):
   - `withRetry` + `withTimeout` helpers
   - Apply to OpenAI chat, embeddings, Cohere, Qdrant
   - Frontend `ErrorBoundary` + stall timeout + Toast
   - Request IDs
4. **Phase 3 Diff mode** (3 h) — wow moment for the demo
5. **Phase 4 Conversational** (2 h) — UX lift with near-zero risk

Phases 5 & 6 are stretch. Don't start them unless 1–4 are rock-solid.

---

## 9. Definition of "done for judging"

- [ ] All feature flags defaults verified safe (app works with every flag off)
- [ ] Chaos test passes: can kill OpenAI and the app still responds (even if with errors)
- [ ] Eval number is printed on the homepage
- [ ] The demo script above runs end-to-end twice without human intervention
- [ ] No console errors in prod build
- [ ] All test scripts pass in a single `npm run test:all`
- [ ] README updated with the 30-second pitch and one-screen architecture diagram
- [ ] Feature list on homepage lists every major technique by name (Contextual Retrieval, RRF, Rerank 3.5, Agentic multi-hop) — judges recognize these

---

*Keep this document pinned. Cross off phases as they land. Ship small, measure, repeat.*

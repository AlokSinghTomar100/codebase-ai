# CodeLens — AI Codebase Understanding System
## 12-Hour Build Plan (Deep Technical Spec)

---

## Problem Statement
Build a system that **understands and explains large codebases structurally** — not just keyword search, but semantic understanding of relationships, intent, and architecture. Users upload a codebase (ZIP or GitHub URL) and ask natural language questions; the system answers with relevant code excerpts, file paths, and explanations.

---

## Tech Stack

| Layer | Technology | Rationale |
|---|---|---|
| Frontend | React 18 + Vite + TypeScript + Tailwind | Fast DX, component isolation |
| UI Components | shadcn/ui + lucide-react | Production-quality without design effort |
| Syntax Highlight | Shiki (server-side) or Prism.js (client) | Accurate multi-language highlighting |
| Backend | Node.js 20 + Express + TypeScript | Team familiarity, ecosystem |
| ORM | Prisma 5 | Type-safe, Neon-compatible |
| Database | Neon (PostgreSQL serverless) | Free tier, branching, scales to 0 |
| Vector DB | Qdrant (Docker) | Self-hosted, free, HNSW index, REST API |
| AST Parsing | tree-sitter (Node bindings) | The blog's key insight — semantic chunking |
| Embeddings | OpenAI text-embedding-3-small (1536d) | Best quality/cost; $0.02/1M tokens |
| LLM | GPT-4o-mini for Q&A + GPT-4o for complex | Cost-effective, 128k context |
| File Upload | multer + unzipper | Handle ZIP uploads |
| GitHub Ingestion | simple-git + octokit | Clone/fetch repos |
| Queue | Bull + Redis (or in-memory for MVP) | Async processing pipeline |
| Auth | None for MVP (project-based access) | Ship faster |

---

## Repository Structure

```
codebase-lens/
├── backend/
│   ├── prisma/
│   │   └── schema.prisma
│   ├── src/
│   │   ├── index.ts                  # Express app entry
│   │   ├── config/
│   │   │   ├── env.ts               # Zod-validated env
│   │   │   ├── openai.ts            # OpenAI client
│   │   │   ├── qdrant.ts            # Qdrant client
│   │   │   └── prisma.ts            # Prisma client singleton
│   │   ├── routes/
│   │   │   ├── projects.ts          # CRUD projects
│   │   │   ├── ingest.ts            # Upload + GitHub ingestion
│   │   │   ├── query.ts             # Q&A endpoint
│   │   │   └── chunks.ts            # Browse chunks/files
│   │   ├── services/
│   │   │   ├── scanner.ts           # Walk directory tree
│   │   │   ├── chunker.ts           # AST-based chunking (core)
│   │   │   ├── embedder.ts          # Generate + batch embeddings
│   │   │   ├── vectorStore.ts       # Qdrant CRUD
│   │   │   ├── ingestion.ts         # Orchestrate full pipeline
│   │   │   └── qa.ts               # RAG query + GPT answer
│   │   ├── utils/
│   │   │   ├── fileType.ts          # Language/layer detection
│   │   │   ├── tokenizer.ts         # Token counting (tiktoken)
│   │   │   └── extract.ts           # ZIP/tar extraction
│   │   └── types/
│   │       └── index.ts
│   ├── .env
│   ├── package.json
│   └── tsconfig.json
├── frontend/
│   ├── src/
│   │   ├── main.tsx
│   │   ├── App.tsx
│   │   ├── pages/
│   │   │   ├── Home.tsx             # Project list + new project
│   │   │   ├── Project.tsx          # Upload + status
│   │   │   └── Chat.tsx             # Q&A interface
│   │   ├── components/
│   │   │   ├── FileUpload.tsx       # Drag-drop ZIP upload
│   │   │   ├── ProgressTracker.tsx  # SSE-based progress
│   │   │   ├── ChatMessage.tsx      # Message with code blocks
│   │   │   ├── CodeBlock.tsx        # Syntax highlighted snippet
│   │   │   ├── SourceBadge.tsx      # File path + line badge
│   │   │   └── ProjectCard.tsx
│   │   ├── hooks/
│   │   │   ├── useSSE.ts            # Server-Sent Events
│   │   │   └── useChat.ts           # Chat state management
│   │   ├── lib/
│   │   │   └── api.ts               # Typed API client
│   │   └── types/
│   │       └── index.ts
│   ├── package.json
│   └── vite.config.ts
└── docker-compose.yml               # Qdrant + Redis
```

---

## Database Schema (Prisma / Neon)

```prisma
// prisma/schema.prisma

generator client {
  provider = "prisma-client-js"
}

datasource db {
  provider = "postgresql"
  url      = env("DATABASE_URL")
}

model Project {
  id              String        @id @default(cuid())
  name            String
  description     String?
  sourceType      SourceType    @default(ZIP)
  sourceUrl       String?       // GitHub URL if applicable
  status          ProjectStatus @default(PENDING)
  totalFiles      Int           @default(0)
  totalChunks     Int           @default(0)
  errorMessage    String?
  qdrantCollection String?      // collection name in Qdrant
  createdAt       DateTime      @default(now())
  updatedAt       DateTime      @updatedAt

  files           CodeFile[]
  queries         Query[]
}

model CodeFile {
  id          String     @id @default(cuid())
  projectId   String
  path        String     // relative path within project
  language    String     // ruby, python, typescript, etc.
  fileType    String     // controller, model, service, config, test, etc.
  layer       String     // api, data, business_logic, presentation, infrastructure
  sizeBytes   Int
  lineCount   Int
  createdAt   DateTime   @default(now())

  project     Project    @relation(fields: [projectId], references: [id], onDelete: Cascade)
  chunks      CodeChunk[]

  @@unique([projectId, path])
}

model CodeChunk {
  id           String    @id @default(cuid())
  fileId       String
  vectorId     String    // ID in Qdrant
  content      String    // actual source code
  chunkType    ChunkType // FILE, CLASS, FUNCTION, METHOD, MODULE, BLOCK
  chunkName    String?   // extracted name (e.g. function name)
  startLine    Int
  endLine      Int
  tokenCount   Int
  createdAt    DateTime  @default(now())

  file         CodeFile  @relation(fields: [fileId], references: [id], onDelete: Cascade)
}

model Query {
  id          String   @id @default(cuid())
  projectId   String
  question    String
  answer      String   @db.Text
  sources     Json     // array of {chunkId, filePath, score, snippet}
  model       String
  tokensUsed  Int      @default(0)
  durationMs  Int      @default(0)
  createdAt   DateTime @default(now())

  project     Project  @relation(fields: [projectId], references: [id], onDelete: Cascade)
}

enum ProjectStatus {
  PENDING
  SCANNING
  EMBEDDING
  STORING
  READY
  ERROR
}

enum SourceType {
  ZIP
  GITHUB
  LOCAL
}

enum ChunkType {
  FILE
  CLASS
  FUNCTION
  METHOD
  MODULE
  BLOCK
}
```

---

## Core Service: AST-Based Chunker (`services/chunker.ts`)

This is the **most important piece**. The blog explicitly says naive text splitting fails.

### Supported Languages & Parsers

```typescript
import Parser from 'tree-sitter';
import JavaScript from 'tree-sitter-javascript';
import TypeScript from 'tree-sitter-typescript';
import Python from 'tree-sitter-python';
import Ruby from 'tree-sitter-ruby';
import Go from 'tree-sitter-go';
import Java from 'tree-sitter-java';

const LANGUAGE_MAP: Record<string, Parser.Language> = {
  '.js': JavaScript,
  '.jsx': JavaScript,
  '.ts': TypeScript.typescript,
  '.tsx': TypeScript.tsx,
  '.py': Python,
  '.rb': Ruby,
  '.go': Go,
  '.java': Java,
};
```

### Chunking Algorithm

```typescript
const MAX_CHUNK_TOKENS = 6000;  // safe limit under 8192
const MIN_CHUNK_CHARS = 50;     // skip tiny fragments

// Node types we treat as semantic boundaries (per language)
const SEMANTIC_NODES = new Set([
  // Universal
  'function_declaration', 'function_definition', 'function',
  'method_definition', 'method', 'arrow_function',
  'class_declaration', 'class_definition', 'class',
  'module', 'namespace_definition',
  // Ruby specific
  'method', 'singleton_method', 'class', 'module',
  // Python specific
  'function_def', 'async_function_def', 'class_def',
  // Go specific
  'function_declaration', 'method_declaration', 'type_declaration',
]);

export interface CodeChunk {
  content: string;
  chunkType: ChunkType;
  chunkName: string | null;
  startLine: number;
  endLine: number;
  tokenCount: number;
}

export function chunkFile(filePath: string, content: string): CodeChunk[] {
  const ext = path.extname(filePath).toLowerCase();
  const language = LANGUAGE_MAP[ext];
  
  // Files we can't parse: return whole file as single chunk
  if (!language) {
    return [wholeFileChunk(content)];
  }
  
  // Small files: return whole
  const tokens = estimateTokens(content);
  if (tokens <= 300) {
    return [wholeFileChunk(content)];
  }

  const parser = new Parser();
  parser.setLanguage(language);
  const tree = parser.parse(content);
  
  const semanticNodes = extractSemanticNodes(tree.rootNode, content);
  
  if (semanticNodes.length === 0) {
    // Fallback: split by line count
    return splitByLines(content, MAX_CHUNK_TOKENS);
  }
  
  return buildChunks(semanticNodes, content);
}

function extractSemanticNodes(node: Parser.SyntaxNode, source: string): ExtractedNode[] {
  const results: ExtractedNode[] = [];
  
  function walk(n: Parser.SyntaxNode, depth: number) {
    if (SEMANTIC_NODES.has(n.type)) {
      const text = source.slice(n.startIndex, n.endIndex);
      const tokens = estimateTokens(text);
      
      if (tokens > MAX_CHUNK_TOKENS) {
        // Too large: recurse into children to find smaller boundaries
        for (const child of n.children) walk(child, depth + 1);
      } else if (text.trim().length > MIN_CHUNK_CHARS) {
        results.push({
          text,
          type: mapNodeType(n.type),
          name: extractName(n, source),
          startLine: n.startPosition.row + 1,
          endLine: n.endPosition.row + 1,
          tokens,
        });
      }
      return; // Don't recurse into nodes we've already captured
    }
    for (const child of n.children) walk(child, depth + 1);
  }
  
  walk(node, 0);
  return results;
}

// Batch consecutive small nodes to avoid creating thousands of tiny chunks
function buildChunks(nodes: ExtractedNode[], source: string): CodeChunk[] {
  const chunks: CodeChunk[] = [];
  let batch: ExtractedNode[] = [];
  let batchTokens = 0;
  
  for (const node of nodes) {
    if (batchTokens + node.tokens > MAX_CHUNK_TOKENS && batch.length > 0) {
      chunks.push(mergeBatch(batch));
      batch = [];
      batchTokens = 0;
    }
    batch.push(node);
    batchTokens += node.tokens;
  }
  
  if (batch.length > 0) chunks.push(mergeBatch(batch));
  return chunks;
}
```

---

## Core Service: Embedder (`services/embedder.ts`)

```typescript
import OpenAI from 'openai';

const BATCH_SIZE = 100;  // OpenAI allows up to 2048 inputs per request
const EMBED_MODEL = 'text-embedding-3-small';  // 1536 dims, $0.02/1M tokens

export async function generateEmbeddings(texts: string[]): Promise<number[][]> {
  const openai = getOpenAIClient();
  const embeddings: number[][] = [];
  
  // Prepend "passage:" prefix (improves retrieval quality, borrowed from E5 technique)
  const prefixed = texts.map(t => `passage: ${t.slice(0, 8000)}`);
  
  for (let i = 0; i < prefixed.length; i += BATCH_SIZE) {
    const batch = prefixed.slice(i, i + BATCH_SIZE);
    
    const response = await openai.embeddings.create({
      model: EMBED_MODEL,
      input: batch,
      encoding_format: 'float',
    });
    
    embeddings.push(...response.data.map(d => d.embedding));
    
    // Rate limit: 3000 RPM = ~50 RPS
    if (i + BATCH_SIZE < prefixed.length) {
      await sleep(100);
    }
  }
  
  return embeddings;
}

// For query embedding — use "query:" prefix for better asymmetric retrieval
export async function embedQuery(question: string): Promise<number[]> {
  const openai = getOpenAIClient();
  const response = await openai.embeddings.create({
    model: EMBED_MODEL,
    input: `query: ${question}`,
    encoding_format: 'float',
  });
  return response.data[0].embedding;
}
```

---

## Core Service: Vector Store (`services/vectorStore.ts`)

```typescript
import { QdrantClient } from '@qdrant/js-client-rest';

const VECTOR_SIZE = 1536;  // text-embedding-3-small dimensions
const COLLECTION_PREFIX = 'codebase_';

export async function createCollection(projectId: string): Promise<string> {
  const client = getQdrantClient();
  const name = `${COLLECTION_PREFIX}${projectId}`;
  
  await client.createCollection(name, {
    vectors: {
      size: VECTOR_SIZE,
      distance: 'Cosine',
    },
    optimizers_config: {
      indexing_threshold: 1000,  // Build HNSW index after 1000 points
    },
    hnsw_config: {
      m: 16,         // Number of edges per node
      ef_construct: 100,  // Search depth during indexing
    },
  });
  
  // Create payload index for fast filtering
  await client.createPayloadIndex(name, {
    field_name: 'file_type',
    field_schema: 'keyword',
  });
  
  await client.createPayloadIndex(name, {
    field_name: 'language',
    field_schema: 'keyword',
  });
  
  return name;
}

export async function upsertVectors(
  collectionName: string,
  points: VectorPoint[]
): Promise<void> {
  const client = getQdrantClient();
  const BATCH_SIZE = 100;
  
  for (let i = 0; i < points.length; i += BATCH_SIZE) {
    const batch = points.slice(i, i + BATCH_SIZE);
    
    await client.upsert(collectionName, {
      wait: true,
      points: batch.map(p => ({
        id: p.id,
        vector: p.vector,
        payload: {
          chunk_id: p.chunkId,
          file_path: p.filePath,
          file_type: p.fileType,
          language: p.language,
          layer: p.layer,
          chunk_type: p.chunkType,
          chunk_name: p.chunkName,
          content: p.content,  // Store content in Qdrant payload too for speed
          start_line: p.startLine,
          end_line: p.endLine,
        },
      })),
    });
  }
}

export async function searchSimilar(
  collectionName: string,
  queryVector: number[],
  limit = 8,
  filters?: SearchFilters
): Promise<SearchResult[]> {
  const client = getQdrantClient();
  
  const filter = buildQdrantFilter(filters);
  
  const results = await client.search(collectionName, {
    vector: queryVector,
    limit,
    with_payload: true,
    score_threshold: 0.35,  // Discard low-relevance results
    filter: filter || undefined,
  });
  
  return results.map(r => ({
    score: r.score,
    filePath: r.payload?.file_path as string,
    content: r.payload?.content as string,
    chunkType: r.payload?.chunk_type as string,
    chunkName: r.payload?.chunk_name as string,
    startLine: r.payload?.start_line as number,
    endLine: r.payload?.end_line as number,
    fileType: r.payload?.file_type as string,
    language: r.payload?.language as string,
  }));
}
```

---

## Core Service: Q&A / RAG (`services/qa.ts`)

```typescript
const SYSTEM_PROMPT = `You are an expert software architect and code analyst. 
You help developers understand codebases by analyzing provided code snippets.

When answering:
1. Explain the WHAT and WHY, not just the what
2. Reference specific file paths and function names
3. Describe how components connect and interact
4. Highlight important patterns, anti-patterns, or potential issues
5. Use markdown with code blocks for any code you reference
6. If the code snippets are insufficient to fully answer, say so explicitly`;

export async function answerQuestion(
  projectId: string,
  question: string,
  collectionName: string
): Promise<QueryResult> {
  const startTime = Date.now();
  
  // Step 1: Embed the question
  const queryVector = await embedQuery(question);
  
  // Step 2: Retrieve top-K relevant chunks
  // Boost: search twice — once general, once with file_type filter based on question intent
  const [generalResults, focusedResults] = await Promise.all([
    searchSimilar(collectionName, queryVector, 6),
    searchSimilar(collectionName, queryVector, 4, detectIntent(question)),
  ]);
  
  // Deduplicate and merge, keeping highest scores
  const allResults = deduplicateResults([...generalResults, ...focusedResults]);
  const topResults = allResults.slice(0, 8);
  
  if (topResults.length === 0) {
    return {
      answer: "I couldn't find relevant code for this question. Try rephrasing or being more specific.",
      sources: [],
      tokensUsed: 0,
      durationMs: Date.now() - startTime,
    };
  }
  
  // Step 3: Build context string
  const context = topResults
    .map((r, i) => `### [${i + 1}] ${r.filePath} (lines ${r.startLine}–${r.endLine})\n\`\`\`${r.language || ''}\n${r.content}\n\`\`\``)
    .join('\n\n');
  
  // Step 4: Call GPT
  const openai = getOpenAIClient();
  const response = await openai.chat.completions.create({
    model: topResults.length > 5 ? 'gpt-4o' : 'gpt-4o-mini',
    messages: [
      { role: 'system', content: SYSTEM_PROMPT },
      {
        role: 'user',
        content: `**Question:** ${question}\n\n**Relevant Code Snippets:**\n\n${context}`,
      },
    ],
    temperature: 0.2,  // Low temp for factual code analysis
    max_tokens: 2000,
  });
  
  const answer = response.choices[0].message.content ?? '';
  const tokensUsed = response.usage?.total_tokens ?? 0;
  
  return {
    answer,
    sources: topResults.map(r => ({
      filePath: r.filePath,
      startLine: r.startLine,
      endLine: r.endLine,
      score: r.score,
      snippet: r.content.slice(0, 300),
      chunkType: r.chunkType,
      chunkName: r.chunkName,
    })),
    tokensUsed,
    durationMs: Date.now() - startTime,
  };
}

// Detect what kind of files to prioritize based on question keywords
function detectIntent(question: string): SearchFilters | null {
  const q = question.toLowerCase();
  if (q.includes('auth') || q.includes('login') || q.includes('password')) 
    return { fileType: ['middleware', 'service', 'controller'] };
  if (q.includes('database') || q.includes('query') || q.includes('model'))
    return { fileType: ['model', 'migration', 'repository'] };
  if (q.includes('api') || q.includes('endpoint') || q.includes('route'))
    return { fileType: ['controller', 'router', 'middleware'] };
  if (q.includes('test') || q.includes('spec'))
    return { fileType: ['test', 'spec'] };
  return null;
}
```

---

## Ingestion Pipeline (`services/ingestion.ts`)

```typescript
export async function ingestProject(projectId: string, extractedDir: string) {
  const prisma = getPrismaClient();
  
  try {
    // Phase 1: SCANNING
    await updateStatus(projectId, 'SCANNING');
    emit(projectId, { phase: 'scanning', message: 'Walking directory tree...' });
    
    const files = await scanDirectory(extractedDir, {
      ignore: ['node_modules', '.git', 'dist', 'build', '__pycache__', '.next', 'vendor'],
      extensions: ['.js', '.ts', '.tsx', '.jsx', '.py', '.rb', '.go', '.java', 
                   '.rs', '.php', '.cs', '.cpp', '.c', '.swift', '.kt',
                   '.json', '.yaml', '.yml', '.toml', '.md', '.sql'],
    });
    
    emit(projectId, { phase: 'scanning', message: `Found ${files.length} files` });
    
    // Phase 2: Chunk all files
    const allChunks: PreparedChunk[] = [];
    
    for (const file of files) {
      const content = await fs.readFile(file.absolutePath, 'utf-8');
      const fileRecord = await prisma.codeFile.create({
        data: {
          projectId,
          path: file.relativePath,
          language: file.language,
          fileType: detectFileType(file.relativePath, content),
          layer: detectLayer(file.relativePath),
          sizeBytes: Buffer.byteLength(content),
          lineCount: content.split('\n').length,
        },
      });
      
      const chunks = chunkFile(file.relativePath, content);
      allChunks.push(...chunks.map(c => ({ ...c, fileId: fileRecord.id, filePath: file.relativePath, ...file })));
    }
    
    emit(projectId, { phase: 'scanning', message: `Created ${allChunks.length} semantic chunks` });
    
    // Phase 3: EMBEDDING
    await updateStatus(projectId, 'EMBEDDING');
    const texts = allChunks.map(c => c.content);
    
    emit(projectId, { phase: 'embedding', message: `Generating embeddings for ${texts.length} chunks...` });
    const embeddings = await generateEmbeddings(texts);
    emit(projectId, { phase: 'embedding', message: 'Embeddings ready' });
    
    // Phase 4: STORING
    await updateStatus(projectId, 'STORING');
    const collectionName = await createCollection(projectId);
    
    // Bulk insert CodeChunks to Postgres
    const chunkRecords = await prisma.codeChunk.createMany({
      data: allChunks.map((c, i) => ({
        fileId: c.fileId,
        vectorId: `${projectId}_${i}`,
        content: c.content,
        chunkType: c.chunkType,
        chunkName: c.chunkName ?? null,
        startLine: c.startLine,
        endLine: c.endLine,
        tokenCount: c.tokenCount,
      })),
    });
    
    // Upload vectors to Qdrant
    const vectorPoints = allChunks.map((c, i) => ({
      id: i + 1,  // Qdrant requires unsigned integer IDs
      vector: embeddings[i],
      chunkId: `${projectId}_${i}`,
      filePath: c.filePath,
      fileType: c.fileType,
      language: c.language,
      layer: c.layer,
      chunkType: c.chunkType,
      chunkName: c.chunkName,
      content: c.content,
      startLine: c.startLine,
      endLine: c.endLine,
    }));
    
    await upsertVectors(collectionName, vectorPoints);
    
    // Update project as READY
    await prisma.project.update({
      where: { id: projectId },
      data: {
        status: 'READY',
        totalFiles: files.length,
        totalChunks: allChunks.length,
        qdrantCollection: collectionName,
      },
    });
    
    emit(projectId, { phase: 'ready', message: 'Ready to answer questions!', totalChunks: allChunks.length });
    
  } catch (error) {
    await prisma.project.update({
      where: { id: projectId },
      data: { status: 'ERROR', errorMessage: String(error) },
    });
    emit(projectId, { phase: 'error', message: String(error) });
    throw error;
  }
}
```

---

## API Routes

### `POST /api/projects` — Create project
### `GET /api/projects` — List projects
### `GET /api/projects/:id` — Get project detail + stats

### `POST /api/projects/:id/ingest/upload`
```
Content-Type: multipart/form-data
Body: { file: <zip file> }
Response: { projectId, status: "PENDING" }
— Starts async ingestion, streams progress via SSE
```

### `POST /api/projects/:id/ingest/github`
```json
{ "url": "https://github.com/org/repo", "branch": "main" }
```

### `GET /api/projects/:id/progress` — SSE endpoint
```
event: progress
data: { "phase": "embedding", "message": "...", "percent": 45 }
```

### `POST /api/projects/:id/query`
```json
{ "question": "How does authentication work?" }
```
Response:
```json
{
  "answer": "Authentication in this codebase works via...",
  "sources": [
    {
      "filePath": "app/middleware/auth.ts",
      "startLine": 12,
      "endLine": 45,
      "score": 0.91,
      "snippet": "export function authenticate(req, res, next) {",
      "chunkType": "FUNCTION",
      "chunkName": "authenticate"
    }
  ],
  "tokensUsed": 1842,
  "durationMs": 2100
}
```

### `GET /api/projects/:id/queries` — Query history
### `GET /api/projects/:id/files` — Browse files
### `GET /api/projects/:id/files/:fileId/chunks` — Get chunks for a file

---

## Frontend Pages

### 1. Home (`/`)
- Grid of project cards (name, status badge, file count, chunk count, last queried)
- "New Project" button → modal with name + description

### 2. Project Setup (`/projects/:id/setup`)
- Two tabs: **Upload ZIP** | **GitHub URL**
- Upload: drag-drop zone, shows file name + size, upload button
- GitHub: URL input + branch selector
- After submit: transitions to progress view
- Progress: animated phases (Scanning → Embedding → Storing → Ready)
- Shows real-time counts via SSE

### 3. Chat Interface (`/projects/:id/chat`)
- Left sidebar: file tree with language icons + chunk counts
- Main area: chat history
- Each AI message shows:
  - Answer in markdown (rendered with react-markdown)
  - "Sources" section: collapsible cards per source
  - Each source card: file path badge, line range, syntax-highlighted code, relevance score bar
- Input: textarea + send button + suggested questions
- Suggested questions (generated on project load):
  - "How does the data flow through this system?"
  - "What are the main entry points?"
  - "Where is error handling implemented?"
  - "What external services does this depend on?"

---

## 12-Hour Sprint Schedule

### Hour 0–1: Setup & Scaffolding
- [ ] Create monorepo structure
- [ ] `backend/`: `npm init`, install all deps, tsconfig
- [ ] `frontend/`: `npm create vite@latest`, shadcn init
- [ ] `docker-compose.yml` for Qdrant (port 6333) + Redis
- [ ] `.env` files for both
- [ ] Run `docker-compose up -d`, verify Qdrant dashboard at localhost:6333/dashboard
- [ ] Neon: create project, copy `DATABASE_URL`
- [ ] `npx prisma init`, paste schema, `npx prisma db push`

### Hour 1–3: Backend Core
- [ ] Express app with CORS, JSON, error handler
- [ ] Prisma client singleton
- [ ] Qdrant client singleton
- [ ] OpenAI client singleton
- [ ] `fileType.ts`: map extensions to language, detect file type from path patterns
- [ ] `scanner.ts`: walk dir tree, filter files, return metadata
- [ ] **`chunker.ts`**: install tree-sitter + language grammars, implement AST chunking
  - Test on sample JS, TS, Python files
  - Verify functions/classes split correctly

### Hour 3–5: Embedding + Vector Store
- [ ] `embedder.ts`: batch embedding with rate limit handling
- [ ] `vectorStore.ts`: create collection, upsert, search, delete
- [ ] Test: embed 10 chunks, store in Qdrant, search — verify scores make sense
- [ ] `ingestion.ts`: full pipeline, SSE progress events

### Hour 5–6: API Routes
- [ ] `projects.ts`: CRUD
- [ ] `ingest.ts`: multer upload handler, unzip, trigger `ingestProject` async
- [ ] Progress SSE endpoint (EventEmitter pattern)
- [ ] `query.ts`: validate input, call `answerQuestion`, save to DB
- [ ] Test all endpoints with curl/Postman

### Hour 6–8: Frontend Foundation
- [ ] React Router setup (v6)
- [ ] API client (`lib/api.ts`) — typed fetch wrapper
- [ ] Home page: project list + create modal
- [ ] Project setup page: upload + GitHub tabs
- [ ] Wire up upload → see project created in DB

### Hour 8–10: Frontend Chat
- [ ] SSE hook (`useSSE.ts`) — progress tracker component
- [ ] Chat interface layout (sidebar + main)
- [ ] `ChatMessage.tsx` with markdown rendering
- [ ] `CodeBlock.tsx` with syntax highlighting (Prism)
- [ ] Source cards with file path + line badges
- [ ] Send question → display streamed answer + sources
- [ ] Query history sidebar

### Hour 10–11: Integration Testing
- [ ] Upload a real codebase (e.g., Express.js source, ~500 files)
- [ ] Test 10 questions, verify answer quality
- [ ] Test edge cases: empty files, binary files, very large files
- [ ] Fix any chunking bugs
- [ ] Verify Qdrant collection is cleaned up on project delete

### Hour 11–12: Polish & Deploy
- [ ] Loading states everywhere
- [ ] Error boundaries + toast notifications
- [ ] README with setup instructions
- [ ] Optional: Deploy backend to Railway, frontend to Vercel

---

## Package Dependencies

### Backend
```json
{
  "dependencies": {
    "@prisma/client": "^5.x",
    "@qdrant/js-client-rest": "^1.x",
    "openai": "^4.x",
    "express": "^4.x",
    "multer": "^1.x",
    "unzipper": "^0.12.x",
    "simple-git": "^3.x",
    "tree-sitter": "^0.21.x",
    "tree-sitter-javascript": "^0.21.x",
    "tree-sitter-typescript": "^0.21.x",
    "tree-sitter-python": "^0.21.x",
    "tree-sitter-ruby": "^0.21.x",
    "tree-sitter-go": "^0.21.x",
    "js-tiktoken": "^1.x",
    "cors": "^2.x",
    "dotenv": "^16.x",
    "zod": "^3.x",
    "uuid": "^9.x"
  },
  "devDependencies": {
    "prisma": "^5.x",
    "typescript": "^5.x",
    "ts-node-dev": "^2.x",
    "@types/express": "^4.x",
    "@types/multer": "^1.x",
    "@types/unzipper": "^0.x",
    "@types/cors": "^2.x",
    "@types/uuid": "^9.x"
  }
}
```

### Frontend
```json
{
  "dependencies": {
    "react": "^18.x",
    "react-dom": "^18.x",
    "react-router-dom": "^6.x",
    "react-markdown": "^9.x",
    "remark-gfm": "^4.x",
    "prismjs": "^1.x",
    "@types/prismjs": "^1.x",
    "lucide-react": "^0.x",
    "clsx": "^2.x",
    "tailwind-merge": "^2.x",
    "axios": "^1.x"
  }
}
```

---

## Docker Compose

```yaml
version: '3.8'
services:
  qdrant:
    image: qdrant/qdrant:latest
    ports:
      - "6333:6333"
      - "6334:6334"
    volumes:
      - qdrant_storage:/qdrant/storage
    environment:
      QDRANT__SERVICE__GRPC_PORT: "6334"

volumes:
  qdrant_storage:
```

---

## Environment Variables

### Backend `.env`
```env
DATABASE_URL=postgresql://...@ep-...neon.tech/codebase_lens?sslmode=require
OPENAI_API_KEY=sk-...
QDRANT_URL=http://localhost:6333
UPLOAD_DIR=/tmp/uploads
MAX_FILE_SIZE_MB=100
PORT=3001
NODE_ENV=development
```

### Frontend `.env`
```env
VITE_API_URL=http://localhost:3001
```

---

## Accuracy Improvements Over the Blog

| Technique | Blog | Our Implementation |
|---|---|---|
| AST Chunking | Ruby Prism | tree-sitter (10+ languages) |
| Embedding prefix | "passage:" mentioned | Implemented for both query and passage |
| Query intent detection | Not mentioned | Detect auth/db/api intent, apply filter |
| Dual search | Not mentioned | General + intent-filtered search, deduplicated |
| Score threshold | Not mentioned | 0.35 cosine threshold, discard noise |
| Metadata filtering | Basic | file_type + language + layer indexes in Qdrant |
| Context window | 8000 tokens | 6000 tokens (safer, better quality) |
| Model selection | GPT-4 Turbo | GPT-4o for complex queries, GPT-4o-mini for simple |
| Query history | Not mentioned | Stored in Postgres, shown in sidebar |

---

## Known Risks & Mitigations

| Risk | Mitigation |
|---|---|
| tree-sitter native bindings fail on some OS | Fallback to line-based splitting |
| Large repo (>100k lines) exceeds free Neon tier | Store content in Qdrant payload only, skip Postgres chunks |
| OpenAI rate limits | Exponential backoff + batch size control |
| Qdrant collection name collision | Use `codebase_{cuid}` format |
| ZIP bomb / path traversal | Validate paths, cap file count at 5000 |
| Binary files causing encoding errors | Try UTF-8, skip on error, never embed binary |

---

## Success Criteria
- [ ] Upload a 10,000+ line codebase in under 3 minutes
- [ ] Answer "how does authentication work?" with specific file paths + line numbers
- [ ] Answer "what happens when X fails?" tracing the error path
- [ ] Answer "where should I add Y?" with suggested integration points
- [ ] Query latency under 5 seconds end-to-end
- [ ] Zero crashes on malformed or binary files

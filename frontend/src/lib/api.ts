export type ProjectStatus =
  | 'PENDING'
  | 'EXTRACTING'
  | 'SCANNING'
  | 'CHUNKING'
  | 'EMBEDDING'
  | 'STORING'
  | 'READY'
  | 'ERROR';

export interface Project {
  id: string;
  name: string;
  description: string | null;
  status: ProjectStatus;
  sourceType: 'UPLOAD' | 'GITHUB' | null;
  totalFiles: number | null;
  totalChunks: number | null;
  totalTokens: number | null;
  errorMessage: string | null;
  createdAt: string;
  updatedAt: string;
}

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

const BASE = '/api';

interface StreamHandlers {
  onSources?: (sources: QuerySource[]) => void;
  onToken?: (delta: string) => void;
  onDone?: (meta: { queryId: string; model: string; durationMs: number }) => void;
  onError?: (message: string) => void;
  signal?: AbortSignal;
}

/**
 * Minimal SSE parser over fetch + ReadableStream.
 * We need this (instead of EventSource) because EventSource is GET-only,
 * and the streaming query endpoint accepts a POST body.
 */
async function askStreamImpl(id: string, question: string, h: StreamHandlers): Promise<void> {
  const res = await fetch(`${BASE}/projects/${id}/query/stream`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ question }),
    signal: h.signal,
  });
  if (!res.ok || !res.body) {
    const msg = `Stream request failed (${res.status})`;
    h.onError?.(msg);
    throw new Error(msg);
  }

  const reader = res.body.getReader();
  const dec = new TextDecoder();
  let buf = '';

  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    buf += dec.decode(value, { stream: true });

    // Split complete SSE frames (separated by double newline).
    let idx;
    while ((idx = buf.indexOf('\n\n')) !== -1) {
      const frame = buf.slice(0, idx);
      buf = buf.slice(idx + 2);
      dispatch(frame, h);
    }
  }
}

function dispatch(frame: string, h: StreamHandlers) {
  if (!frame || frame.startsWith(':')) return; // heartbeat / comment
  let event = 'message';
  let data = '';
  for (const line of frame.split('\n')) {
    if (line.startsWith('event: ')) event = line.slice(7).trim();
    else if (line.startsWith('data: ')) data += (data ? '\n' : '') + line.slice(6);
  }
  if (!data) return;
  try {
    const parsed = JSON.parse(data);
    if (event === 'sources') h.onSources?.(parsed.sources ?? []);
    else if (event === 'token') h.onToken?.(parsed.delta ?? '');
    else if (event === 'done') h.onDone?.({ queryId: parsed.queryId, model: parsed.model, durationMs: parsed.durationMs });
    else if (event === 'error') h.onError?.(parsed.message ?? 'Unknown error');
  } catch {
    // ignore malformed frames
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    ...init,
    headers: {
      ...(init?.body instanceof FormData ? {} : { 'Content-Type': 'application/json' }),
      ...(init?.headers ?? {}),
    },
  });
  if (!res.ok) {
    let msg = `Request failed (${res.status})`;
    try {
      const body = await res.json();
      if (body?.error) msg = body.error;
    } catch { /* ignore */ }
    throw new Error(msg);
  }
  if (res.status === 204) return undefined as T;
  return res.json() as Promise<T>;
}

export const api = {
  listProjects: () => request<{ projects: Project[] }>('/projects'),
  getProject: (id: string) => request<Project & { _count: { files: number; queries: number } }>(`/projects/${id}`),
  createProject: (data: { name: string; description?: string }) =>
    request<Project>('/projects', { method: 'POST', body: JSON.stringify(data) }),
  deleteProject: (id: string) => request<void>(`/projects/${id}`, { method: 'DELETE' }),

  uploadZip: (id: string, file: File) => {
    const form = new FormData();
    form.append('file', file);
    return request<{ ok: true }>(`/ingest/${id}/upload`, { method: 'POST', body: form });
  },
  ingestGithub: (id: string, url: string, branch?: string) =>
    request<{ ok: true }>(`/ingest/${id}/github`, {
      method: 'POST',
      body: JSON.stringify({ url, branch }),
    }),

  ask: (id: string, question: string) =>
    request<QueryResult>(`/projects/${id}/query`, {
      method: 'POST',
      body: JSON.stringify({ question }),
    }),

  askStream: (
    id: string,
    question: string,
    handlers: {
      onSources?: (sources: QuerySource[]) => void;
      onToken?: (delta: string) => void;
      onDone?: (meta: { queryId: string; model: string; durationMs: number }) => void;
      onError?: (message: string) => void;
      signal?: AbortSignal;
    }
  ) => askStreamImpl(id, question, handlers),
  getSuggestions: (id: string) =>
    request<{ suggestions: string[] }>(`/projects/${id}/suggestions`),
  getQueries: (id: string) =>
    request<{ queries: Array<{ id: string; question: string; answer: string; createdAt: string }> }>(
      `/projects/${id}/queries`
    ),
  getFiles: (id: string) =>
    request<{ files: Array<{ id: string; path: string; language: string; fileType: string; layer: string; sizeBytes: number; lineCount: number; _count: { chunks: number } }> }>(
      `/projects/${id}/files`
    ),
};

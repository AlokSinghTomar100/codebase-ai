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

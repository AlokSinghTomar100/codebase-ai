import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, type Project } from '../lib/api';
import StatusBadge from '../components/StatusBadge';

export default function HomePage() {
  const [projects, setProjects] = useState<Project[] | null>(null);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    api
      .listProjects()
      .then((r) => setProjects(r.projects))
      .catch((e) => setErr(e.message));
  }, []);

  async function handleDelete(id: string) {
    if (!confirm('Delete this project and all its data?')) return;
    await api.deleteProject(id);
    setProjects((p) => p?.filter((x) => x.id !== id) ?? null);
  }

  return (
    <div className="max-w-6xl mx-auto px-6 py-10">
      <div className="flex items-end justify-between mb-8">
        <div>
          <h1 className="text-2xl font-semibold">Your projects</h1>
          <p className="text-text-muted text-sm mt-1">
            Ingest a codebase, then ask questions in natural language.
          </p>
        </div>
      </div>

      {err && (
        <div className="rounded-md border border-red-900/50 bg-red-950/30 text-red-300 px-4 py-3 text-sm mb-6">
          {err}
        </div>
      )}

      {projects === null && !err && <div className="text-text-muted">Loading…</div>}

      {projects?.length === 0 && (
        <div className="rounded-xl border border-border border-dashed p-10 text-center">
          <div className="text-text-muted mb-3">No projects yet.</div>
          <Link
            to="/new"
            className="inline-block px-4 py-2 rounded-md bg-accent text-bg font-medium hover:bg-accent/90 transition"
          >
            Ingest your first codebase
          </Link>
        </div>
      )}

      {projects && projects.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {projects.map((p) => (
            <div
              key={p.id}
              className="group rounded-xl border border-border bg-bg-elevated hover:border-accent-muted transition p-5 flex flex-col"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <Link to={`/p/${p.id}`} className="font-semibold hover:text-accent truncate block">
                    {p.name}
                  </Link>
                  {p.description && (
                    <div className="text-sm text-text-muted mt-1 line-clamp-2">{p.description}</div>
                  )}
                </div>
                <StatusBadge status={p.status} />
              </div>

              <div className="mt-4 flex items-center gap-4 text-xs text-text-dim">
                <span>{p.totalFiles ?? 0} files</span>
                <span>·</span>
                <span>{p.totalChunks ?? 0} chunks</span>
                <span>·</span>
                <span>{new Date(p.createdAt).toLocaleDateString()}</span>
              </div>

              <div className="mt-4 pt-4 border-t border-border-subtle flex items-center justify-between">
                <Link
                  to={`/p/${p.id}`}
                  className="text-sm text-accent hover:underline"
                >
                  Open →
                </Link>
                <button
                  onClick={() => handleDelete(p.id)}
                  className="text-xs text-text-dim hover:text-red-400 opacity-0 group-hover:opacity-100 transition"
                >
                  Delete
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../lib/api';

type Mode = 'upload' | 'github';

export default function NewProjectPage() {
  const nav = useNavigate();
  const [mode, setMode] = useState<Mode>('upload');
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [repoUrl, setRepoUrl] = useState('');
  const [branch, setBranch] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErr(null);
    if (!name.trim()) return setErr('Project name is required');
    if (mode === 'upload' && !file) return setErr('Select a ZIP file');
    if (mode === 'github' && !repoUrl.trim()) return setErr('GitHub repo URL is required');

    setSubmitting(true);
    try {
      const project = await api.createProject({
        name: name.trim(),
        description: description.trim() || undefined,
      });
      if (mode === 'upload' && file) {
        await api.uploadZip(project.id, file);
      } else if (mode === 'github') {
        await api.ingestGithub(project.id, repoUrl.trim(), branch.trim() || undefined);
      }
      nav(`/p/${project.id}`);
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Failed to create project');
      setSubmitting(false);
    }
  }

  return (
    <div className="max-w-2xl mx-auto px-6 py-10">
      <h1 className="text-2xl font-semibold mb-2">New project</h1>
      <p className="text-text-muted text-sm mb-8">
        Choose a source. We'll chunk, embed, and index it so you can ask questions.
      </p>

      <div className="inline-flex rounded-lg border border-border bg-bg-elevated p-1 mb-6">
        {(['upload', 'github'] as Mode[]).map((m) => (
          <button
            key={m}
            type="button"
            onClick={() => setMode(m)}
            className={`px-4 py-1.5 text-sm rounded-md transition ${
              mode === m ? 'bg-accent/20 text-accent' : 'text-text-muted hover:text-text'
            }`}
          >
            {m === 'upload' ? 'Upload ZIP' : 'GitHub repo'}
          </button>
        ))}
      </div>

      <form onSubmit={handleSubmit} className="space-y-5">
        <Field label="Name">
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="my-service"
            className="input"
            maxLength={100}
            required
          />
        </Field>
        <Field label="Description (optional)">
          <input
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="A short summary to remember this by"
            className="input"
            maxLength={500}
          />
        </Field>

        {mode === 'upload' ? (
          <Field label="ZIP file">
            <label className="block border border-border border-dashed rounded-lg p-6 text-center cursor-pointer hover:border-accent-muted transition bg-bg-elevated">
              <input
                type="file"
                accept=".zip,application/zip"
                className="hidden"
                onChange={(e) => setFile(e.target.files?.[0] ?? null)}
              />
              {file ? (
                <div>
                  <div className="font-medium">{file.name}</div>
                  <div className="text-xs text-text-muted mt-1">
                    {(file.size / 1024 / 1024).toFixed(2)} MB — click to change
                  </div>
                </div>
              ) : (
                <div>
                  <div className="text-text-muted">Click to select a ZIP of your codebase</div>
                  <div className="text-xs text-text-dim mt-1">Up to ~100 MB</div>
                </div>
              )}
            </label>
          </Field>
        ) : (
          <>
            <Field label="Repo URL">
              <input
                value={repoUrl}
                onChange={(e) => setRepoUrl(e.target.value)}
                placeholder="https://github.com/user/repo"
                className="input"
              />
            </Field>
            <Field label="Branch (optional)">
              <input
                value={branch}
                onChange={(e) => setBranch(e.target.value)}
                placeholder="main"
                className="input"
              />
            </Field>
          </>
        )}

        {err && (
          <div className="rounded-md border border-red-900/50 bg-red-950/30 text-red-300 px-3 py-2 text-sm">
            {err}
          </div>
        )}

        <div className="flex gap-3 pt-2">
          <button
            type="submit"
            disabled={submitting}
            className="px-4 py-2 rounded-md bg-accent text-bg font-medium hover:bg-accent/90 transition disabled:opacity-50"
          >
            {submitting ? 'Creating…' : 'Create & ingest'}
          </button>
          <button
            type="button"
            onClick={() => nav(-1)}
            className="px-4 py-2 rounded-md border border-border text-text-muted hover:text-text hover:border-border transition"
          >
            Cancel
          </button>
        </div>
      </form>

      <style>{`
        .input {
          width: 100%;
          background: #12151a;
          border: 1px solid #222831;
          border-radius: 8px;
          padding: 10px 12px;
          font-size: 14px;
          color: #e6e9ef;
          outline: none;
          transition: border-color 0.15s;
        }
        .input:focus { border-color: #3b5a8a; }
      `}</style>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <div className="text-xs uppercase tracking-wide text-text-muted mb-1.5">{label}</div>
      {children}
    </label>
  );
}

import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Upload, GitBranch, FolderGit2, FileArchive, Sparkles, X, Check } from 'lucide-react';
import { api } from '../lib/api';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { Card } from '../components/ui/Card';
import { toast } from '../components/ui/Toast';
import { cn } from '../lib/cn';
import { ProjectAvatar } from '../components/ProjectAvatar';
import AuroraBackground from '../components/AuroraBackground';
import ScrollProgress from '../components/ScrollProgress';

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
  const [dragging, setDragging] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return toast.error('Project name is required');
    if (mode === 'upload' && !file) return toast.error('Select a ZIP file');
    if (mode === 'github' && !repoUrl.trim()) return toast.error('GitHub repo URL is required');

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
      toast.success('Project queued for ingestion');
      nav(`/p/${project.id}`);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Failed to create project');
      setSubmitting(false);
    }
  }

  const githubValid = /^https?:\/\/(www\.)?github\.com\/[^/\s]+\/[^/\s]+/.test(repoUrl.trim());

  return (
    <section className="relative overflow-hidden min-h-[calc(100vh-64px)]">
      <ScrollProgress />
      <AuroraBackground />

      <div className="relative max-w-6xl mx-auto px-6 pt-16 pb-24">
        {/* Hero header */}
        <div className="mb-10">
          <div className="inline-flex items-center gap-2 text-[12px] font-mono tracking-widest uppercase text-text-dim mb-5">
            <Sparkles className="w-3.5 h-3.5 text-brand" />
            Ingest
          </div>
          <h1
            className="font-display text-[40px] md:text-[56px] leading-[1.0] font-medium text-text"
            style={{ letterSpacing: '-0.04em' }}
          >
            New <span className="font-serif italic font-normal">project</span>
          </h1>
          <p className="mt-4 text-[15px] text-text-muted max-w-xl leading-relaxed">
            Choose a source. We'll chunk, embed, and index it so you can ask
            questions in natural language.
          </p>
        </div>

        <div className="grid lg:grid-cols-[1fr_320px] gap-10">
          {/* form column */}
          <Card elevation={1} className="p-6 md:p-8 backdrop-blur bg-bg-elevated/60">
            <div className="inline-flex rounded-md border border-border-subtle bg-bg-deep/60 p-1 mb-6">
              {(
                [
                  { key: 'upload', label: 'Upload ZIP', Icon: FileArchive },
                  { key: 'github', label: 'GitHub repo', Icon: FolderGit2 },
                ] as const
              ).map(({ key, label, Icon }) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setMode(key)}
                  className={cn(
                    'inline-flex items-center gap-2 px-3.5 py-1.5 text-[13px] rounded transition-colors duration-fast',
                    mode === key ? 'bg-brand/15 text-brand' : 'text-text-muted hover:text-text'
                  )}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {label}
                </button>
              ))}
            </div>

            <form onSubmit={handleSubmit} className="space-y-5">
              <Field label="Name">
                <Input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="my-service"
                  maxLength={100}
                  required
                />
              </Field>
              <Field label="Description (optional)">
                <Input
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="A short summary to remember this by"
                  maxLength={500}
                />
              </Field>

              {mode === 'upload' ? (
                <Field label="ZIP file">
                  <label
                    onDragOver={(e) => {
                      e.preventDefault();
                      setDragging(true);
                    }}
                    onDragLeave={() => setDragging(false)}
                    onDrop={(e) => {
                      e.preventDefault();
                      setDragging(false);
                      const f = e.dataTransfer.files?.[0];
                      if (f) setFile(f);
                    }}
                    className={cn(
                      'relative block border border-dashed rounded-lg p-10 text-center cursor-pointer transition-all duration-base ease-smooth overflow-hidden',
                      dragging
                        ? 'border-brand/60 bg-brand/5 shadow-glow'
                        : file
                        ? 'border-emerald-500/40 bg-emerald-500/5'
                        : 'border-line bg-surface-2 hover:border-brand/40 hover:bg-surface-3'
                    )}
                  >
                    <input
                      type="file"
                      accept=".zip,application/zip"
                      className="hidden"
                      onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                    />
                    {file ? (
                      <div className="flex items-center justify-center gap-3">
                        <div className="inline-flex w-10 h-10 rounded-md bg-emerald-500/15 border border-emerald-500/30 items-center justify-center">
                          <Check className="w-5 h-5 text-emerald-400" />
                        </div>
                        <div className="text-left">
                          <div className="font-medium text-text">{file.name}</div>
                          <div className="text-xs text-text-muted mt-0.5 font-mono">
                            {(file.size / 1024 / 1024).toFixed(2)} MB · click to change
                          </div>
                        </div>
                      </div>
                    ) : (
                      <div>
                        <Upload
                          className={cn(
                            'w-6 h-6 mx-auto mb-3 transition-colors',
                            dragging ? 'text-brand' : 'text-text-muted'
                          )}
                        />
                        <div className="text-[14px] text-text">
                          {dragging ? 'Release to upload' : 'Drop a ZIP here, or click to browse'}
                        </div>
                        <div className="text-xs text-text-dim mt-1 font-mono">
                          Up to ~100 MB
                        </div>
                      </div>
                    )}
                  </label>
                </Field>
              ) : (
                <>
                  <Field label="Repo URL">
                    <Input
                      value={repoUrl}
                      onChange={(e) => setRepoUrl(e.target.value)}
                      placeholder="https://github.com/user/repo"
                      leadingIcon={<GitBranch />}
                      trailingIcon={
                        repoUrl.trim() ? (
                          githubValid ? (
                            <Check className="text-emerald-400" />
                          ) : (
                            <X className="text-red-400" />
                          )
                        ) : undefined
                      }
                    />
                  </Field>
                  <Field label="Branch (optional)">
                    <Input
                      value={branch}
                      onChange={(e) => setBranch(e.target.value)}
                      placeholder="main"
                    />
                  </Field>
                </>
              )}

              <div className="flex gap-3 pt-2">
                <Button type="submit" variant="primary" loading={submitting}>
                  {submitting ? 'Creating…' : 'Create & ingest'}
                </Button>
                <Button type="button" variant="secondary" onClick={() => nav(-1)}>
                  Cancel
                </Button>
              </div>
            </form>
          </Card>

          {/* right preview rail (desktop only) */}
          <aside className="hidden lg:block">
            <div className="sticky top-24">
              <div className="text-[11px] uppercase tracking-widest font-mono text-text-dim mb-3">
                Live preview
              </div>
              <div className="rounded-xl border border-border-subtle bg-bg-elevated/60 backdrop-blur p-5">
                <div className="flex items-start gap-3">
                  <ProjectAvatar name={name || 'untitled'} size="md" />
                  <div className="min-w-0 flex-1">
                    <div className="font-display font-medium text-[17px] text-text truncate tracking-tight">
                      {name || <span className="text-text-dim italic font-serif">Untitled project</span>}
                    </div>
                    <div className="text-[13px] text-text-muted mt-0.5 line-clamp-2 leading-snug">
                      {description || (
                        <span className="italic text-text-dim">No description</span>
                      )}
                    </div>
                  </div>
                </div>
                <div className="mt-5 flex items-center gap-3 text-[11.5px] text-text-dim font-mono">
                  <span>0 files</span>
                  <span className="text-text-dim/40">·</span>
                  <span>0 chunks</span>
                  <span className="text-text-dim/40">·</span>
                  <span>just now</span>
                </div>
                <div className="mt-4 pt-4 border-t border-border-subtle">
                  <div className="text-[11px] text-text-dim font-mono uppercase tracking-widest">
                    Source
                  </div>
                  <div className="text-[13px] text-text mt-1 truncate">
                    {mode === 'upload'
                      ? file
                        ? file.name
                        : 'ZIP upload'
                      : repoUrl || 'GitHub repository'}
                  </div>
                </div>
              </div>

              <div className="mt-5 text-[12px] text-text-dim leading-relaxed">
                <span className="font-mono text-brand">tip</span> — cards use a
                deterministic gradient from the project name. Your identicon is
                already picked.
              </div>
            </div>
          </aside>
        </div>
      </div>
    </section>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <div className="text-[11px] uppercase tracking-widest font-mono text-text-dim mb-1.5">
        {label}
      </div>
      {children}
    </label>
  );
}

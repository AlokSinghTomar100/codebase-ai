import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion, useReducedMotion } from 'framer-motion';
import { Plus, Search, Trash2, FolderGit2, ArrowRight, Sparkles } from 'lucide-react';
import { api, type Project } from '../lib/api';
import { fadeUp, stagger } from '../lib/motion';
import EvalBadge from '../components/EvalBadge';
import { ProjectAvatar } from '../components/ProjectAvatar';
import AuroraBackground from '../components/AuroraBackground';
import ScrollProgress from '../components/ScrollProgress';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { Badge } from '../components/ui/Badge';
import { IconButton } from '../components/ui/IconButton';
import { Skeleton } from '../components/ui/Skeleton';
import { toast } from '../components/ui/Toast';

function statusTone(status: string): { tone: 'emerald' | 'amber' | 'red' | 'neutral'; label: string } {
  const s = status.toLowerCase();
  if (s === 'ready') return { tone: 'emerald', label: 'Ready' };
  if (s === 'error' || s === 'failed') return { tone: 'red', label: 'Error' };
  if (s === 'indexing' || s === 'ingesting' || s === 'processing' || s === 'pending')
    return { tone: 'amber', label: s === 'pending' ? 'Pending' : 'Indexing' };
  return { tone: 'neutral', label: status };
}

function relTime(iso: string) {
  const d = (Date.now() - new Date(iso).getTime()) / 1000;
  if (d < 60) return 'just now';
  if (d < 3600) return `${Math.floor(d / 60)}m ago`;
  if (d < 86400) return `${Math.floor(d / 3600)}h ago`;
  if (d < 604800) return `${Math.floor(d / 86400)}d ago`;
  return new Date(iso).toLocaleDateString();
}

type Filter = 'all' | 'ready' | 'indexing' | 'error';

export default function HomePage() {
  const [projects, setProjects] = useState<Project[] | null>(null);
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const reduced = useReducedMotion();

  useEffect(() => {
    api
      .listProjects()
      .then((r) => setProjects(r.projects))
      .catch((e) => toast.error(e.message ?? 'Failed to load projects'));
  }, []);

  const filtered = useMemo(() => {
    if (!projects) return null;
    const q = query.trim().toLowerCase();
    return projects.filter((p) => {
      const tone = statusTone(p.status).tone;
      if (filter === 'ready' && tone !== 'emerald') return false;
      if (filter === 'indexing' && tone !== 'amber') return false;
      if (filter === 'error' && tone !== 'red') return false;
      if (!q) return true;
      return p.name.toLowerCase().includes(q) || p.description?.toLowerCase().includes(q);
    });
  }, [projects, query, filter]);

  async function handleDelete(id: string, name: string) {
    if (!confirm(`Delete "${name}" and all its data?`)) return;
    try {
      await api.deleteProject(id);
      setProjects((p) => p?.filter((x) => x.id !== id) ?? null);
      toast.success('Project deleted');
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Delete failed');
    }
  }

  const counts = useMemo(() => {
    if (!projects) return { all: 0, ready: 0, indexing: 0, error: 0 };
    return projects.reduce(
      (acc, p) => {
        acc.all++;
        const t = statusTone(p.status).tone;
        if (t === 'emerald') acc.ready++;
        else if (t === 'amber') acc.indexing++;
        else if (t === 'red') acc.error++;
        return acc;
      },
      { all: 0, ready: 0, indexing: 0, error: 0 }
    );
  }, [projects]);

  return (
    <section className="relative overflow-hidden min-h-[calc(100vh-64px)]">
      <ScrollProgress />
      <AuroraBackground />

      <div className="relative max-w-7xl mx-auto px-6 pt-16 pb-24 animate-fade-up">
        {/* Hero header */}
        <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-6 mb-10">
          <div>
            <div className="inline-flex items-center gap-2 text-[12px] font-mono tracking-widest uppercase text-text-dim mb-5">
              <Sparkles className="w-3.5 h-3.5 text-brand" />
              Workspace
            </div>
            <h1
              className="font-display text-[44px] md:text-[60px] leading-[1.0] font-medium text-text"
              style={{ letterSpacing: '-0.04em' }}
            >
              Your <span className="font-serif italic font-normal">projects</span>
            </h1>
            <p className="mt-4 text-[15px] md:text-base text-text-muted max-w-xl leading-relaxed">
              Ingest a codebase, then ask questions in natural language.
              Agentic retrieval powers answers across your repositories.
            </p>
          </div>

          <Link to="/new" className="shrink-0">
            <Button variant="primary" size="lg" iconLeft={<Plus />}>
              New project
            </Button>
          </Link>
        </div>

        <div className="mb-8">
          <EvalBadge />
        </div>

        {/* Filter + search row */}
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 mb-8">
          <div className="inline-flex rounded-md border border-border-subtle bg-bg-elevated/60 p-1 backdrop-blur-sm">
            {(
              [
                { key: 'all', label: 'All', n: counts.all },
                { key: 'ready', label: 'Ready', n: counts.ready },
                { key: 'indexing', label: 'Indexing', n: counts.indexing },
                { key: 'error', label: 'Error', n: counts.error },
              ] as const
            ).map(({ key, label, n }) => (
              <button
                key={key}
                type="button"
                onClick={() => setFilter(key)}
                className={
                  'inline-flex items-center gap-2 px-3.5 py-1.5 text-[13px] rounded transition-colors duration-fast ' +
                  (filter === key
                    ? 'bg-brand/15 text-brand'
                    : 'text-text-muted hover:text-text')
                }
              >
                {label}
                <span
                  className={
                    'text-[11px] font-mono px-1.5 rounded ' +
                    (filter === key ? 'bg-brand/20' : 'bg-surface-3 text-text-dim')
                  }
                >
                  {n}
                </span>
              </button>
            ))}
          </div>

          <div className="md:max-w-sm w-full">
            <Input
              placeholder="Search projects…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              leadingIcon={<Search />}
            />
          </div>
        </div>

        {/* States */}
        {projects === null && (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
            {Array.from({ length: 6 }).map((_, i) => (
              <Skeleton key={i} className="h-[192px] w-full" rounded="lg" />
            ))}
          </div>
        )}

        {filtered && filtered.length === 0 && !query && filter === 'all' && (
          <div className="relative overflow-hidden rounded-2xl border border-border-subtle bg-bg-elevated/40 backdrop-blur p-16 text-center">
            <div
              className="absolute inset-0 opacity-[0.06] pointer-events-none"
              style={{
                backgroundImage: 'radial-gradient(#fff 1px, transparent 1px)',
                backgroundSize: '18px 18px',
              }}
            />
            <div className="relative">
              <div className="inline-flex w-14 h-14 items-center justify-center rounded-xl bg-bg-panel border border-border mb-5">
                <FolderGit2 className="w-6 h-6 text-brand" />
              </div>
              <div
                className="font-display text-3xl md:text-4xl font-medium mb-2"
                style={{ letterSpacing: '-0.03em' }}
              >
                Start your first <span className="font-serif italic font-normal">project</span>
              </div>
              <div className="text-text-muted text-[15px] mb-7 max-w-md mx-auto">
                Upload a ZIP or point to a GitHub repository — we'll chunk,
                embed, and index it in seconds.
              </div>
              <Link to="/new">
                <Button variant="primary" size="lg" iconLeft={<Plus />}>
                  Ingest a codebase
                </Button>
              </Link>
            </div>
          </div>
        )}

        {filtered && filtered.length === 0 && (query || filter !== 'all') && (
          <div className="rounded-xl border border-border-subtle border-dashed bg-bg-elevated/30 p-10 text-center text-text-muted text-sm">
            No projects match your filters.
          </div>
        )}

        {filtered && filtered.length > 0 && (
          <motion.div
            className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5"
            initial={reduced ? false : 'initial'}
            animate="animate"
            variants={reduced ? undefined : stagger(0.05)}
          >
            {filtered.map((p) => {
              const st = statusTone(p.status);
              return (
                <motion.div
                  key={p.id}
                  variants={reduced ? undefined : fadeUp}
                  className="group relative rounded-xl border border-border-subtle bg-bg-elevated/60 backdrop-blur hover:border-brand/40 transition-all duration-300 ease-smooth hover:-translate-y-1 hover:shadow-[0_20px_60px_-20px_rgba(255,85,67,0.3)] p-5 flex flex-col overflow-hidden"
                >
                  {/* brand gradient wash on hover */}
                  <div
                    className="absolute inset-0 rounded-xl opacity-0 group-hover:opacity-100 transition-opacity duration-500 pointer-events-none"
                    style={{
                      background:
                        'radial-gradient(600px 160px at 50% -10%, rgba(255,85,67,0.14), transparent 60%)',
                    }}
                  />
                  {/* top gradient line */}
                  <div className="absolute left-4 right-4 top-0 h-px bg-gradient-to-r from-transparent via-brand/60 to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-500 pointer-events-none" />
                  {/* diagonal shine sweep */}
                  <div
                    className="absolute inset-0 pointer-events-none opacity-0 group-hover:opacity-100 transition-opacity duration-500"
                    style={{
                      background:
                        'linear-gradient(115deg, transparent 40%, rgba(255,255,255,0.04) 50%, transparent 60%)',
                    }}
                  />

                  <div className="relative flex items-start gap-3">
                    <ProjectAvatar name={p.name} size="md" />
                    <div className="min-w-0 flex-1">
                      <Link
                        to={`/p/${p.id}`}
                        className="font-display font-medium text-[17px] text-text hover:text-brand transition-colors truncate block tracking-tight"
                      >
                        {p.name}
                      </Link>
                      {p.description ? (
                        <div className="text-[13px] text-text-muted mt-0.5 line-clamp-2 leading-snug">
                          {p.description}
                        </div>
                      ) : (
                        <div className="text-[13px] text-text-dim mt-0.5 italic">
                          No description
                        </div>
                      )}
                    </div>
                    <Badge tone={st.tone} dot={st.tone !== 'neutral'}>
                      {st.label}
                    </Badge>
                  </div>

                  <div className="relative mt-6 flex items-center gap-3 text-[11.5px] text-text-dim font-mono tracking-tight">
                    <span>{p.totalFiles ?? 0} files</span>
                    <span className="text-text-dim/40">·</span>
                    <span>{p.totalChunks ?? 0} chunks</span>
                    <span className="text-text-dim/40">·</span>
                    <span>{relTime(p.createdAt)}</span>
                  </div>

                  <div className="relative mt-5 pt-4 border-t border-border-subtle flex items-center justify-between">
                    <Link
                      to={`/p/${p.id}`}
                      className="text-[13px] text-brand hover:text-brand-hover inline-flex items-center gap-1.5 font-medium"
                    >
                      Open
                      <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" />
                    </Link>
                    <IconButton
                      label="Delete project"
                      size="sm"
                      tone="danger"
                      onClick={() => handleDelete(p.id, p.name)}
                      className="opacity-0 group-hover:opacity-100 focus:opacity-100"
                    >
                      <Trash2 />
                    </IconButton>
                  </div>
                </motion.div>
              );
            })}
          </motion.div>
        )}
      </div>
    </section>
  );
}

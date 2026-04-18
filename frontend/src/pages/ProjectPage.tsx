import { useEffect, useRef, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { ArrowLeft, Send, Square, Network, Zap, Compass, Sparkles } from 'lucide-react';
import { api, type Project, type QueryMode } from '../lib/api';
import ProgressTracker from '../components/ProgressTracker';
import ChatMessage, { type ChatMessageData } from '../components/ChatMessage';
import type { ThinkingStep } from '../components/ThinkingPanel';
import { useProgress } from '../lib/useProgress';
import { Badge } from '../components/ui/Badge';
import { Kbd } from '../components/ui/Kbd';
import { ProjectAvatar } from '../components/ProjectAvatar';
import { cn } from '../lib/cn';

function statusTone(status: string): {
  tone: 'emerald' | 'amber' | 'red' | 'neutral';
  label: string;
} {
  const s = status.toLowerCase();
  if (s === 'ready') return { tone: 'emerald', label: 'Ready' };
  if (s === 'error' || s === 'failed') return { tone: 'red', label: 'Error' };
  if (s === 'indexing' || s === 'ingesting' || s === 'processing' || s === 'pending')
    return { tone: 'amber', label: s === 'pending' ? 'Pending' : 'Indexing' };
  return { tone: 'neutral', label: status };
}

export default function ProjectPage() {
  const { id } = useParams<{ id: string }>();
  const [project, setProject] = useState<Project | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessageData[]>([]);
  const [input, setInput] = useState('');
  const [asking, setAsking] = useState(false);
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [mode, setMode] = useState<QueryMode>(() => {
    const saved = localStorage.getItem('codebase-lens.queryMode');
    return saved === 'agentic' ? 'agentic' : 'single';
  });
  useEffect(() => {
    localStorage.setItem('codebase-lens.queryMode', mode);
  }, [mode]);
  const scrollRef = useRef<HTMLDivElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const { event } = useProgress(
    id ?? null,
    project?.status !== 'READY' && project?.status !== 'ERROR'
  );

  async function refresh() {
    if (!id) return;
    try {
      const p = await api.getProject(id);
      setProject(p);
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Failed to load project');
    }
  }

  useEffect(() => {
    refresh();
  }, [id]);

  useEffect(() => {
    if (event?.phase === 'ready' || event?.phase === 'error') {
      refresh();
    }
  }, [event?.phase]);

  useEffect(() => {
    if (project?.status === 'READY' && id && suggestions.length === 0) {
      api
        .getSuggestions(id)
        .then((r) => setSuggestions(r.suggestions))
        .catch(() => undefined);
    }
  }, [project?.status, id]);

  const lastContentLen = messages[messages.length - 1]?.content.length ?? 0;
  useEffect(() => {
    scrollRef.current?.scrollTo({
      top: scrollRef.current.scrollHeight,
      behavior: 'smooth',
    });
  }, [messages.length, asking, lastContentLen]);

  // Auto-grow textarea
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = Math.min(el.scrollHeight, 180) + 'px';
  }, [input]);

  function cancel() {
    abortRef.current?.abort();
    abortRef.current = null;
    setAsking(false);
  }

  async function generateDiagram() {
    if (!id || asking) return;
    const userMsg: ChatMessageData = {
      id: `u-${Date.now()}`,
      role: 'user',
      content: 'Show me the architecture diagram.',
    };
    const assistantId = `a-${Date.now()}`;
    const placeholder: ChatMessageData = {
      id: assistantId,
      role: 'assistant',
      content: 'Generating architecture diagram…',
    };
    setMessages((m) => [...m, userMsg, placeholder]);
    setAsking(true);
    try {
      const d = await api.generateDiagram(id);
      const content = `Here's the high-level architecture of this project, inferred from its layers and key components:\n\n${d.markdown}\n\n*${d.stats.files} files across ${d.stats.layers.length} layers (${d.stats.layers.join(', ')})*`;
      setMessages((m) =>
        m.map((msg) =>
          msg.id === assistantId
            ? { ...msg, content, model: d.model, durationMs: d.durationMs }
            : msg
        )
      );
    } catch (e) {
      setMessages((m) =>
        m.map((msg) =>
          msg.id === assistantId
            ? { ...msg, content: e instanceof Error ? e.message : 'Diagram failed', error: true }
            : msg
        )
      );
    } finally {
      setAsking(false);
    }
  }

  async function ask(q: string) {
    if (!id || asking || !q.trim()) return;
    const userMsg: ChatMessageData = { id: `u-${Date.now()}`, role: 'user', content: q.trim() };
    const assistantId = `a-${Date.now()}`;
    const assistantMsg: ChatMessageData = {
      id: assistantId,
      role: 'assistant',
      content: '',
      mode,
      thinking: mode === 'agentic' ? [] : undefined,
    };
    setMessages((m) => [...m, userMsg, assistantMsg]);
    setInput('');
    setAsking(true);

    const controller = new AbortController();
    abortRef.current = controller;

    const patchMsg = (update: (prev: ChatMessageData) => ChatMessageData) =>
      setMessages((m) => m.map((msg) => (msg.id === assistantId ? update(msg) : msg)));
    const appendStep = (step: ThinkingStep) =>
      patchMsg((prev) => ({ ...prev, thinking: [...(prev.thinking ?? []), step] }));

    try {
      await api.askStream(id, q.trim(), {
        signal: controller.signal,
        mode,
        onSources: (sources) => {
          patchMsg((prev) => ({ ...prev, sources }));
        },
        onToken: (delta) => {
          patchMsg((prev) => ({ ...prev, content: prev.content + delta }));
        },
        onDone: (meta) => {
          patchMsg((prev) => ({
            ...prev,
            id: meta.queryId || prev.id,
            model: meta.model,
            durationMs: meta.durationMs,
          }));
        },
        onError: (message) => {
          patchMsg((prev) => ({ ...prev, content: message, error: true }));
        },
        onThought: (text) => appendStep({ kind: 'thought', text }),
        onPlan: (plan, hop) => appendStep({ kind: 'plan', plan, hop }),
        onRetrieving: (subQuery, hop) =>
          appendStep({ kind: 'retrieve', subQuery, hop, count: null }),
        onRetrieved: (subQuery, hop, count) => {
          patchMsg((prev) => {
            const steps = prev.thinking ?? [];
            for (let i = steps.length - 1; i >= 0; i--) {
              const s = steps[i];
              if (
                s.kind === 'retrieve' &&
                s.subQuery === subQuery &&
                s.hop === hop &&
                s.count === null
              ) {
                const next = steps.slice();
                next[i] = { ...s, count };
                return { ...prev, thinking: next };
              }
            }
            return {
              ...prev,
              thinking: [...steps, { kind: 'retrieve', subQuery, hop, count }],
            };
          });
        },
        onReflect: (reflection) => appendStep({ kind: 'reflect', reflection }),
      });
    } catch (e) {
      if ((e as Error).name !== 'AbortError') {
        setMessages((m) =>
          m.map((msg) =>
            msg.id === assistantId
              ? {
                  ...msg,
                  content: e instanceof Error ? e.message : 'Query failed',
                  error: true,
                }
              : msg
          )
        );
      }
    } finally {
      abortRef.current = null;
      setAsking(false);
    }
  }

  function handleKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
      e.preventDefault();
      ask(input);
    } else if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      ask(input);
    } else if (e.key === 'Escape') {
      (e.target as HTMLTextAreaElement).blur();
    }
  }

  if (err) {
    return (
      <section className="relative overflow-hidden min-h-[calc(100vh-64px)]">
        <Backdrop />
        <div className="relative max-w-3xl mx-auto px-6 py-10">
          <div className="rounded-md border border-red-900/50 bg-red-950/30 text-red-300 px-4 py-3 text-sm">
            {err}
          </div>
          <Link
            to="/projects"
            className="mt-4 inline-flex items-center gap-1.5 text-sm text-brand hover:text-brand-hover"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> All projects
          </Link>
        </div>
      </section>
    );
  }

  if (!project) {
    return (
      <section className="relative overflow-hidden min-h-[calc(100vh-64px)]">
        <Backdrop />
        <div className="relative max-w-3xl mx-auto px-6 py-10 text-text-muted">Loading…</div>
      </section>
    );
  }

  const isReady = project.status === 'READY';
  const st = statusTone(project.status);

  return (
    <section className="relative overflow-hidden min-h-[calc(100vh-64px)]">
      <Backdrop />
      <div className="relative max-w-5xl mx-auto px-6 pt-10 pb-6 flex flex-col h-[calc(100vh-64px)]">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 mb-6 shrink-0">
          <div className="flex items-start gap-4 min-w-0">
            <ProjectAvatar name={project.name} size="lg" />
            <div className="min-w-0">
              <div className="flex items-center gap-2.5 flex-wrap">
                <h1
                  className="font-display text-[26px] leading-tight font-medium text-text tracking-tight truncate"
                  style={{ letterSpacing: '-0.02em' }}
                >
                  {project.name}
                </h1>
                <Badge tone={st.tone} dot={st.tone !== 'neutral'}>
                  {st.label}
                </Badge>
              </div>
              {project.description ? (
                <p className="text-[13.5px] text-text-muted mt-1 leading-relaxed line-clamp-2">
                  {project.description}
                </p>
              ) : (
                <p className="text-[13.5px] text-text-dim mt-1 italic font-serif">
                  No description
                </p>
              )}
              {isReady && (
                <div className="text-[11px] text-text-dim mt-2 flex gap-2.5 font-mono tracking-tight">
                  <span>{project.totalFiles} files</span>
                  <span className="text-text-dim/40">·</span>
                  <span>{project.totalChunks} chunks</span>
                  <span className="text-text-dim/40">·</span>
                  <span>{project.totalTokens?.toLocaleString()} tokens</span>
                </div>
              )}
            </div>
          </div>
          <Link
            to="/projects"
            className="shrink-0 inline-flex items-center gap-1.5 text-[13px] text-text-muted hover:text-text transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> All projects
          </Link>
        </div>

        {/* Progress view */}
        {!isReady && project.status !== 'ERROR' && (
          <div className="mb-6 shrink-0">
            <ProgressTracker projectId={project.id} status={project.status} />
          </div>
        )}

        {project.status === 'ERROR' && (
          <div className="rounded-md border border-red-900/50 bg-red-950/30 text-red-300 px-4 py-3 text-sm mb-6">
            Ingestion failed: {project.errorMessage ?? 'Unknown error'}
          </div>
        )}

        {/* Chat */}
        {isReady && (
          <>
            <div className="flex-1 min-h-0 rounded-xl border border-border-subtle bg-bg-elevated/40 backdrop-blur overflow-hidden flex flex-col">
              <div ref={scrollRef} className="flex-1 overflow-y-auto px-5 py-6 space-y-5">
                {messages.length === 0 && (
                  <EmptyState suggestions={suggestions} onPick={ask} />
                )}
                {messages.map((m, i) => {
                  const isLast = i === messages.length - 1;
                  const isStreaming = asking && isLast && m.role === 'assistant';
                  return <ChatMessage key={m.id} msg={m} streaming={isStreaming} />;
                })}
                {asking && messages[messages.length - 1]?.content === '' && (
                  <div className="flex gap-2 items-center text-text-muted pl-1">
                    <span className="inline-flex gap-1">
                      <Dot delay="0s" />
                      <Dot delay="0.15s" />
                      <Dot delay="0.3s" />
                    </span>
                  </div>
                )}
              </div>
            </div>

            {/* Composer */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                ask(input);
              }}
              className="shrink-0 mt-4"
            >
              <div className="rounded-xl border border-line bg-surface-3 shadow-soft focus-within:border-brand/50 focus-within:shadow-glow transition-all duration-base overflow-hidden">
                <textarea
                  ref={textareaRef}
                  value={input}
                  onChange={(e) => setInput(e.target.value)}
                  onKeyDown={handleKeyDown}
                  placeholder="Ask anything about this codebase…"
                  rows={1}
                  className="w-full bg-transparent px-4 pt-3.5 pb-2 text-[14.5px] leading-relaxed outline-none resize-none placeholder:text-text-dim"
                  disabled={asking}
                />
                <div className="flex items-center justify-between gap-3 px-3 py-2 border-t border-border-subtle">
                  <div className="flex items-center gap-2">
                    {/* Mode segmented toggle */}
                    <div className="inline-flex rounded-md border border-border-subtle bg-bg-deep/60 p-0.5">
                      <button
                        type="button"
                        onClick={() => setMode('single')}
                        disabled={asking}
                        title="Single — one retrieval round, fastest"
                        className={cn(
                          'inline-flex items-center gap-1.5 px-2.5 py-1 text-[12px] rounded transition-colors',
                          mode === 'single'
                            ? 'bg-brand/15 text-brand'
                            : 'text-text-muted hover:text-text'
                        )}
                      >
                        <Zap className="w-3 h-3" />
                        Single
                      </button>
                      <button
                        type="button"
                        onClick={() => setMode('agentic')}
                        disabled={asking}
                        title="Agentic — multi-hop plan/retrieve/reflect, slower but deeper"
                        className={cn(
                          'inline-flex items-center gap-1.5 px-2.5 py-1 text-[12px] rounded transition-colors',
                          mode === 'agentic'
                            ? 'bg-brand/15 text-brand'
                            : 'text-text-muted hover:text-text'
                        )}
                      >
                        <Compass className="w-3 h-3" />
                        Agentic
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={generateDiagram}
                      disabled={asking}
                      title="Generate an architecture diagram"
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 text-[12px] rounded-md border border-border-subtle text-text-muted hover:text-text hover:border-brand/40 transition-colors disabled:opacity-40"
                    >
                      <Network className="w-3 h-3" />
                      Diagram
                    </button>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="hidden sm:inline-flex items-center gap-1 text-[11px] text-text-dim">
                      <Kbd>⌘</Kbd>
                      <Kbd>↵</Kbd>
                      to send
                    </span>
                    {asking ? (
                      <button
                        type="button"
                        onClick={cancel}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-line text-text-muted hover:text-red-400 hover:border-red-500/40 text-[13px] transition-colors"
                      >
                        <Square className="w-3 h-3" />
                        Stop
                      </button>
                    ) : (
                      <button
                        type="submit"
                        disabled={!input.trim()}
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md bg-brand text-bg-deep font-medium text-[13px] hover:bg-brand-hover transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                      >
                        <Send className="w-3 h-3" />
                        Ask
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </form>
          </>
        )}
      </div>
    </section>
  );
}

function Backdrop() {
  return (
    <div className="absolute inset-0 pointer-events-none">
      <div className="absolute -top-40 left-1/2 -translate-x-1/2 w-[900px] h-[420px] bg-brand/8 blur-[120px] rounded-full" />
      <div
        className="absolute inset-0 opacity-[0.03]"
        style={{
          backgroundImage:
            'linear-gradient(to right, #fff 1px, transparent 1px), linear-gradient(to bottom, #fff 1px, transparent 1px)',
          backgroundSize: '64px 64px',
        }}
      />
    </div>
  );
}

function EmptyState({
  suggestions,
  onPick,
}: {
  suggestions: string[];
  onPick: (q: string) => void;
}) {
  return (
    <div className="h-full flex flex-col items-center justify-center text-center py-16">
      <div className="inline-flex items-center gap-2 text-[11px] font-mono tracking-widest uppercase text-text-dim mb-4">
        <Sparkles className="w-3 h-3 text-brand" />
        Ready
      </div>
      <h2
        className="font-display text-[32px] md:text-[40px] leading-[1.05] font-medium text-text"
        style={{ letterSpacing: '-0.03em' }}
      >
        Ask anything about{' '}
        <span className="font-serif italic font-normal">your code.</span>
      </h2>
      <p className="mt-3 text-[14px] text-text-muted max-w-md leading-relaxed">
        Natural-language questions, grounded in the files and chunks we
        indexed.
      </p>

      {suggestions.length > 0 && (
        <div className="mt-7 flex flex-wrap gap-2 justify-center max-w-2xl">
          {suggestions.map((s) => (
            <button
              key={s}
              onClick={() => onPick(s)}
              className="text-[13px] px-3 py-1.5 rounded-full border border-border-subtle bg-bg-elevated/60 text-text-muted hover:text-text hover:border-brand/40 hover:bg-brand/5 transition-colors"
            >
              {s}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function Dot({ delay }: { delay: string }) {
  return (
    <span
      className="w-1.5 h-1.5 rounded-full bg-text-muted animate-bounce"
      style={{ animationDelay: delay }}
    />
  );
}

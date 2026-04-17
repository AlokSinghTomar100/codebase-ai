import { useEffect, useRef, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { api, type Project } from '../lib/api';
import StatusBadge from '../components/StatusBadge';
import ProgressTracker from '../components/ProgressTracker';
import ChatMessage, { type ChatMessageData } from '../components/ChatMessage';
import { useProgress } from '../lib/useProgress';

export default function ProjectPage() {
  const { id } = useParams<{ id: string }>();
  const [project, setProject] = useState<Project | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [messages, setMessages] = useState<ChatMessageData[]>([]);
  const [input, setInput] = useState('');
  const [asking, setAsking] = useState(false);
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const scrollRef = useRef<HTMLDivElement>(null);
  const abortRef = useRef<AbortController | null>(null);

  // Live progress — when pipeline hits 'ready', re-fetch project
  const { event } = useProgress(id ?? null, project?.status !== 'READY' && project?.status !== 'ERROR');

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

  // When progress says ready/error, refresh project
  useEffect(() => {
    if (event?.phase === 'ready' || event?.phase === 'error') {
      refresh();
    }
  }, [event?.phase]);

  // Load suggestions once project is READY
  useEffect(() => {
    if (project?.status === 'READY' && id && suggestions.length === 0) {
      api.getSuggestions(id).then((r) => setSuggestions(r.suggestions)).catch(() => undefined);
    }
  }, [project?.status, id]);

  // Auto-scroll on new messages and while tokens stream.
  // Last-message content length is the cheapest signal that catches every token.
  const lastContentLen = messages[messages.length - 1]?.content.length ?? 0;
  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: 'smooth' });
  }, [messages.length, asking, lastContentLen]);

  function cancel() {
    abortRef.current?.abort();
    abortRef.current = null;
    setAsking(false);
  }

  async function ask(q: string) {
    if (!id || asking || !q.trim()) return;
    const userMsg: ChatMessageData = { id: `u-${Date.now()}`, role: 'user', content: q.trim() };
    const assistantId = `a-${Date.now()}`;
    const assistantMsg: ChatMessageData = { id: assistantId, role: 'assistant', content: '' };
    setMessages((m) => [...m, userMsg, assistantMsg]);
    setInput('');
    setAsking(true);

    const controller = new AbortController();
    abortRef.current = controller;

    try {
      await api.askStream(id, q.trim(), {
        signal: controller.signal,
        onSources: (sources) => {
          setMessages((m) => m.map((msg) => (msg.id === assistantId ? { ...msg, sources } : msg)));
        },
        onToken: (delta) => {
          setMessages((m) =>
            m.map((msg) => (msg.id === assistantId ? { ...msg, content: msg.content + delta } : msg))
          );
        },
        onDone: (meta) => {
          setMessages((m) =>
            m.map((msg) =>
              msg.id === assistantId
                ? { ...msg, id: meta.queryId || msg.id, model: meta.model, durationMs: meta.durationMs }
                : msg
            )
          );
        },
        onError: (message) => {
          setMessages((m) =>
            m.map((msg) => (msg.id === assistantId ? { ...msg, content: message, error: true } : msg))
          );
        },
      });
    } catch (e) {
      if ((e as Error).name !== 'AbortError') {
        setMessages((m) =>
          m.map((msg) =>
            msg.id === assistantId
              ? { ...msg, content: e instanceof Error ? e.message : 'Query failed', error: true }
              : msg
          )
        );
      }
    } finally {
      abortRef.current = null;
      setAsking(false);
    }
  }

  if (err) {
    return (
      <div className="max-w-3xl mx-auto px-6 py-10">
        <div className="rounded-md border border-red-900/50 bg-red-950/30 text-red-300 px-4 py-3 text-sm">
          {err}
        </div>
        <Link to="/" className="text-accent text-sm mt-4 inline-block">
          ← Back
        </Link>
      </div>
    );
  }

  if (!project) {
    return <div className="max-w-3xl mx-auto px-6 py-10 text-text-muted">Loading…</div>;
  }

  const isReady = project.status === 'READY';

  return (
    <div className="max-w-5xl mx-auto px-6 py-8 flex flex-col h-[calc(100vh-3.5rem)]">
      {/* Header */}
      <div className="flex items-start justify-between mb-5 shrink-0">
        <div>
          <div className="flex items-center gap-3">
            <h1 className="text-xl font-semibold">{project.name}</h1>
            <StatusBadge status={project.status} />
          </div>
          {project.description && (
            <p className="text-text-muted text-sm mt-1">{project.description}</p>
          )}
          {isReady && (
            <div className="text-xs text-text-dim mt-2 flex gap-3">
              <span>{project.totalFiles} files</span>
              <span>·</span>
              <span>{project.totalChunks} chunks</span>
              <span>·</span>
              <span>{project.totalTokens?.toLocaleString()} tokens indexed</span>
            </div>
          )}
        </div>
        <Link to="/" className="text-sm text-text-muted hover:text-text">
          ← All projects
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

      {/* Chat view */}
      {isReady && (
        <>
          <div
            ref={scrollRef}
            className="flex-1 overflow-y-auto space-y-4 pr-2 pb-4"
          >
            {messages.length === 0 && (
              <div className="h-full flex flex-col items-center justify-center text-center">
                <div className="text-text-muted mb-5">
                  Ask anything about this codebase.
                </div>
                {suggestions.length > 0 && (
                  <div className="flex flex-wrap gap-2 justify-center max-w-2xl">
                    {suggestions.map((s) => (
                      <button
                        key={s}
                        onClick={() => ask(s)}
                        className="text-sm px-3 py-1.5 rounded-full border border-border bg-bg-elevated text-text-muted hover:text-text hover:border-accent-muted transition"
                      >
                        {s}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
            {messages.map((m, i) => {
              const isLast = i === messages.length - 1;
              const isStreaming = asking && isLast && m.role === 'assistant';
              return <ChatMessage key={m.id} msg={m} streaming={isStreaming} />;
            })}
            {asking && messages[messages.length - 1]?.content === '' && (
              <div className="flex justify-start">
                <div className="bg-bg-elevated border border-border rounded-2xl px-4 py-3 text-sm text-text-muted">
                  <span className="inline-flex gap-1">
                    <Dot delay="0" />
                    <Dot delay="0.15s" />
                    <Dot delay="0.3s" />
                  </span>
                </div>
              </div>
            )}
          </div>

          {/* Composer */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              ask(input);
            }}
            className="shrink-0 flex gap-2 pt-3 border-t border-border"
          >
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask about the codebase…"
              className="flex-1 bg-bg-elevated border border-border rounded-lg px-4 py-2.5 text-sm outline-none focus:border-accent-muted transition"
              disabled={asking}
            />
            {asking ? (
              <button
                type="button"
                onClick={cancel}
                className="px-5 py-2.5 rounded-lg border border-border text-text-muted hover:text-text hover:border-red-900/60 text-sm transition"
              >
                Stop
              </button>
            ) : (
              <button
                type="submit"
                disabled={!input.trim()}
                className="px-5 py-2.5 rounded-lg bg-accent text-bg font-medium text-sm hover:bg-accent/90 transition disabled:opacity-40"
              >
                Ask
              </button>
            )}
          </form>
        </>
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

import { useProgress } from '../lib/useProgress';
import type { ProjectStatus } from '../lib/api';

const PHASES = ['scanning', 'chunking', 'embedding', 'storing', 'ready'] as const;
type Phase = (typeof PHASES)[number];

export default function ProgressTracker({
  projectId,
  status,
}: {
  projectId: string;
  status: ProjectStatus;
}) {
  const enabled = status !== 'READY' && status !== 'ERROR';
  const { event } = useProgress(projectId, enabled);

  const currentPhase = (event?.phase ?? status.toLowerCase()) as Phase | string;
  const currentIdx = PHASES.indexOf(currentPhase as Phase);

  return (
    <div className="rounded-xl border border-border bg-bg-elevated p-5">
      <div className="flex items-center justify-between mb-4">
        <h3 className="font-medium">Ingesting…</h3>
        <span className="text-xs text-text-muted">{event?.message ?? `Status: ${status}`}</span>
      </div>

      <div className="flex items-center gap-2">
        {PHASES.map((p, i) => {
          const state =
            status === 'READY' || i < currentIdx
              ? 'done'
              : i === currentIdx
              ? 'active'
              : 'pending';
          return (
            <div key={p} className="flex items-center gap-2 flex-1">
              <div className="flex flex-col items-center flex-1">
                <div
                  className={`w-7 h-7 rounded-full flex items-center justify-center text-[11px] font-medium border transition ${
                    state === 'done'
                      ? 'bg-emerald-500/20 border-emerald-500/50 text-emerald-300'
                      : state === 'active'
                      ? 'bg-accent/20 border-accent/60 text-accent animate-pulse'
                      : 'bg-bg-panel border-border text-text-dim'
                  }`}
                >
                  {state === 'done' ? '✓' : i + 1}
                </div>
                <span
                  className={`mt-1 text-[10px] uppercase tracking-wide ${
                    state === 'pending' ? 'text-text-dim' : 'text-text-muted'
                  }`}
                >
                  {p}
                </span>
              </div>
              {i < PHASES.length - 1 && (
                <div
                  className={`h-px flex-1 ${
                    i < currentIdx ? 'bg-emerald-500/50' : 'bg-border'
                  }`}
                />
              )}
            </div>
          );
        })}
      </div>

      {event?.done !== undefined && event?.total !== undefined && event.total > 0 && (
        <div className="mt-4">
          <div className="h-1.5 bg-bg-panel rounded-full overflow-hidden">
            <div
              className="h-full bg-accent transition-all duration-300"
              style={{ width: `${Math.min(100, (event.done / event.total) * 100)}%` }}
            />
          </div>
          <div className="flex items-center justify-between text-xs text-text-muted mt-1.5">
            <span>
              {event.done.toLocaleString()} / {event.total.toLocaleString()}
              {event.percent !== undefined && <span className="ml-2">({event.percent}%)</span>}
            </span>
            <span className="flex gap-3">
              {event.meta?.rate !== undefined && (
                <span>{(event.meta.rate as number).toFixed(1)}/s</span>
              )}
              {event.meta?.etaSec !== undefined && (
                <span className="text-accent">~{formatEta(event.meta.etaSec as number)} left</span>
              )}
            </span>
          </div>
        </div>
      )}
    </div>
  );
}

function formatEta(sec: number): string {
  if (sec < 60) return `${sec}s`;
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return s === 0 ? `${m}m` : `${m}m ${s}s`;
}

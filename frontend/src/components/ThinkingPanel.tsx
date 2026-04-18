import { useState } from 'react';
import type { AgenticPlan, AgenticReflection } from '../lib/api';

export type ThinkingStep =
  | { kind: 'thought'; text: string }
  | { kind: 'plan'; plan: AgenticPlan; hop: number }
  | { kind: 'retrieve'; subQuery: string; hop: number; count: number | null }
  | { kind: 'reflect'; reflection: AgenticReflection };

export default function ThinkingPanel({
  steps,
  active,
}: {
  steps: ThinkingStep[];
  active: boolean;
}) {
  // Default open while streaming; collapsed once complete so the panel doesn't
  // dominate the answer. User can still expand it after the fact.
  const [open, setOpen] = useState(true);
  if (steps.length === 0 && !active) return null;

  const hopCount =
    new Set(
      steps
        .filter((s) => s.kind === 'plan' || s.kind === 'retrieve' || s.kind === 'reflect')
        .map((s) => ('hop' in s ? s.hop : (s as { reflection: { hop: number } }).reflection.hop))
    ).size || 1;

  const retrieveCount = steps.filter((s) => s.kind === 'retrieve').length;

  return (
    <div className="mb-2 rounded-lg border border-border-subtle bg-bg-panel/60 text-xs">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="w-full flex items-center justify-between px-3 py-2 text-text-muted hover:text-text transition"
      >
        <span className="flex items-center gap-2">
          <span
            className={`w-1.5 h-1.5 rounded-full ${
              active ? 'bg-accent animate-pulse' : 'bg-emerald-500'
            }`}
          />
          <span className="font-medium">
            {active ? 'Thinking…' : 'Thought process'}
          </span>
          <span className="text-text-dim">
            {hopCount} hop{hopCount === 1 ? '' : 's'} · {retrieveCount} search{retrieveCount === 1 ? '' : 'es'}
          </span>
        </span>
        <span className="text-text-dim">{open ? '▾' : '▸'}</span>
      </button>
      {open && (
        <ol className="px-3 pb-3 space-y-2 border-t border-border-subtle pt-2">
          {steps.map((s, i) => (
            <li key={i} className="flex gap-2">
              <span className="text-text-dim w-4 shrink-0 tabular-nums">{i + 1}.</span>
              <div className="flex-1 min-w-0">
                <StepRow step={s} />
              </div>
            </li>
          ))}
          {active && (
            <li className="flex gap-2 text-text-dim">
              <span className="w-4 shrink-0">·</span>
              <span className="italic">working…</span>
            </li>
          )}
        </ol>
      )}
    </div>
  );
}

function StepRow({ step }: { step: ThinkingStep }) {
  switch (step.kind) {
    case 'thought':
      return <div className="text-text-muted italic">{step.text}</div>;
    case 'plan':
      return (
        <div>
          <div className="text-text">
            <span className="text-accent">Plan</span>
            <span className="text-text-dim"> · hop {step.hop}</span>
            {step.plan.rationale && (
              <span className="text-text-muted"> — {step.plan.rationale}</span>
            )}
          </div>
          <ul className="mt-1 space-y-0.5">
            {step.plan.subQueries.map((q, i) => (
              <li key={i} className="text-text-muted">
                <span className="text-text-dim">›</span> {q}
              </li>
            ))}
          </ul>
        </div>
      );
    case 'retrieve':
      return (
        <div className="text-text-muted">
          <span className="text-sky-400">Search</span>
          <span className="text-text-dim"> · hop {step.hop}</span>{' '}
          <span className="font-mono text-[11px]">"{step.subQuery}"</span>
          {step.count === null ? (
            <span className="text-text-dim"> · running…</span>
          ) : (
            <span className="text-text-dim"> · {step.count} hits</span>
          )}
        </div>
      );
    case 'reflect':
      return (
        <div>
          <div className="text-text">
            <span
              className={
                step.reflection.sufficient ? 'text-emerald-400' : 'text-amber-400'
              }
            >
              Reflect
            </span>
            <span className="text-text-dim"> · hop {step.reflection.hop}</span>{' '}
            <span className="text-text-muted">
              {step.reflection.sufficient ? 'context is sufficient' : 'need more context'}
            </span>
          </div>
          {step.reflection.missing && !step.reflection.sufficient && (
            <div className="text-text-muted mt-0.5">
              <span className="text-text-dim">missing:</span> {step.reflection.missing}
            </div>
          )}
        </div>
      );
  }
}

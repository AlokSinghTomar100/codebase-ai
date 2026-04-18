import { useEffect, useState } from 'react';
import { api, type EvalResults } from '../lib/api';

// Displays measured retrieval quality — not marketing copy. Backed by
// backend/eval/latest.json, produced by `npm run eval`. Falls back gracefully
// when the eval hasn't been run yet.
export default function EvalBadge() {
  const [data, setData] = useState<EvalResults | null>(null);
  const [missing, setMissing] = useState(false);
  const [expanded, setExpanded] = useState(false);

  useEffect(() => {
    api
      .getEval()
      .then(setData)
      .catch(() => setMissing(true));
  }, []);

  if (missing) return null;
  if (!data) {
    return (
      <div className="text-xs text-text-dim">Loading benchmark…</div>
    );
  }

  const s = data.metrics.single;
  const a = data.metrics.agentic;
  const deltaRec5 = a.recallAt5 - s.recallAt5;
  const deltaMrr = a.mrr - s.mrr;

  return (
    <div className="rounded-lg border border-border bg-bg-elevated">
      <button
        type="button"
        onClick={() => setExpanded((v) => !v)}
        className="w-full px-4 py-3 text-left flex items-center justify-between gap-4 hover:bg-bg-panel/50 transition"
      >
        <div className="flex items-center gap-3 min-w-0">
          <span className="text-xs px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 shrink-0">
            measured
          </span>
          <div className="text-sm text-text-muted truncate">
            <span className="text-text">
              Agentic: <b>{(a.recallAt5 * 100).toFixed(0)}%</b> recall@5
            </span>
            <span className="text-text-dim mx-2">·</span>
            <span>vs single-shot {(s.recallAt5 * 100).toFixed(0)}%</span>
            <span className="text-text-dim mx-2">·</span>
            <span className={deltaRec5 >= 0 ? 'text-emerald-400' : 'text-amber-400'}>
              {deltaRec5 >= 0 ? '+' : ''}{(deltaRec5 * 100).toFixed(0)}pp
            </span>
            <span className="text-text-dim ml-3">
              on {data.queryCount} queries, {data.fixture.files} files
            </span>
          </div>
        </div>
        <span className="text-text-dim text-xs shrink-0">{expanded ? '▾' : '▸'}</span>
      </button>

      {expanded && (
        <div className="px-4 pb-4 pt-1 border-t border-border-subtle text-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead className="text-text-dim">
                <tr>
                  <th className="py-1.5 pr-4 font-normal">mode</th>
                  <th className="py-1.5 pr-4 font-normal tabular-nums">recall@5</th>
                  <th className="py-1.5 pr-4 font-normal tabular-nums">recall@10</th>
                  <th className="py-1.5 pr-4 font-normal tabular-nums">MRR</th>
                  <th className="py-1.5 pr-4 font-normal tabular-nums">nDCG@10</th>
                  <th className="py-1.5 pr-4 font-normal tabular-nums">avg ms</th>
                </tr>
              </thead>
              <tbody className="text-text-muted">
                <Row name="single" m={s} />
                <Row name="agentic" m={a} highlight />
                <tr className="text-text-dim">
                  <td className="py-1.5 pr-4">Δ</td>
                  <Delta v={a.recallAt5 - s.recallAt5} />
                  <Delta v={a.recallAt10 - s.recallAt10} />
                  <Delta v={a.mrr - s.mrr} />
                  <Delta v={a.ndcgAt10 - s.ndcgAt10} />
                  <td className="py-1.5 pr-4 tabular-nums">
                    {Math.round(a.avgDurationMs - s.avgDurationMs) >= 0 ? '+' : ''}
                    {Math.round(a.avgDurationMs - s.avgDurationMs)}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
          <div className="mt-3 text-text-dim text-[11px] leading-relaxed">
            Measured {new Date(data.ranAt).toLocaleString()} on a synthetic Express
            + Prisma todo API ({data.fixture.files} files · {data.fixture.chunks} chunks)
            using {data.delta.overall.simpleQueries} simple + {data.delta.overall.multiHopQueries} multi-hop
            ground-truth queries. Reproduce: <code className="text-text-muted">npm run eval</code> in
            <code className="text-text-muted">backend/</code>.
            {deltaMrr < 0 && (
              <span className="block mt-1">
                Note: agentic does multiple retrieval rounds so it's slower than single-shot,
                but the planner surfaces files the first hop missed.
              </span>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function Row({ name, m, highlight = false }: { name: string; m: EvalResults['metrics']['single']; highlight?: boolean }) {
  return (
    <tr className={highlight ? 'text-text' : ''}>
      <td className="py-1.5 pr-4">{name}</td>
      <td className="py-1.5 pr-4 tabular-nums">{(m.recallAt5 * 100).toFixed(1)}%</td>
      <td className="py-1.5 pr-4 tabular-nums">{(m.recallAt10 * 100).toFixed(1)}%</td>
      <td className="py-1.5 pr-4 tabular-nums">{m.mrr.toFixed(3)}</td>
      <td className="py-1.5 pr-4 tabular-nums">{m.ndcgAt10.toFixed(3)}</td>
      <td className="py-1.5 pr-4 tabular-nums">{Math.round(m.avgDurationMs)}</td>
    </tr>
  );
}

function Delta({ v }: { v: number }) {
  const sign = v > 0 ? '+' : '';
  const cls = v > 0 ? 'text-emerald-400' : v < 0 ? 'text-amber-400' : '';
  const isPercent = Math.abs(v) < 1; // recall is 0..1, MRR is 0..1
  const display = isPercent
    ? `${sign}${(v * 100).toFixed(1)}pp`
    : `${sign}${v.toFixed(3)}`;
  return <td className={`py-1.5 pr-4 tabular-nums ${cls}`}>{display}</td>;
}

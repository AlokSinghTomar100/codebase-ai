import type { ProjectStatus } from '../lib/api';
import clsx from 'clsx';

const styles: Record<ProjectStatus, string> = {
  PENDING: 'bg-slate-500/15 text-slate-300 border-slate-500/30',
  EXTRACTING: 'bg-blue-500/15 text-blue-300 border-blue-500/30',
  SCANNING: 'bg-blue-500/15 text-blue-300 border-blue-500/30',
  CHUNKING: 'bg-indigo-500/15 text-indigo-300 border-indigo-500/30',
  EMBEDDING: 'bg-purple-500/15 text-purple-300 border-purple-500/30',
  STORING: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
  READY: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
  ERROR: 'bg-red-500/15 text-red-300 border-red-500/30',
};

export default function StatusBadge({ status }: { status: ProjectStatus }) {
  const active = status !== 'READY' && status !== 'ERROR' && status !== 'PENDING';
  return (
    <span
      className={clsx(
        'inline-flex items-center gap-1.5 text-[11px] font-medium px-2 py-0.5 rounded-full border',
        styles[status]
      )}
    >
      {active && <span className="inline-block w-1.5 h-1.5 rounded-full bg-current animate-pulse" />}
      {status.toLowerCase()}
    </span>
  );
}

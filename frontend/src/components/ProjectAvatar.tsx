import { cn } from '../lib/cn';

type Size = 'sm' | 'md' | 'lg';

const SIZE: Record<Size, { box: string; text: string; svg: number }> = {
  sm: { box: 'w-9 h-9 rounded-lg', text: 'text-[13px]', svg: 36 },
  md: { box: 'w-11 h-11 rounded-xl', text: 'text-[15px]', svg: 44 },
  lg: { box: 'w-14 h-14 rounded-xl', text: 'text-[18px]', svg: 56 },
};

function hash(str: string) {
  let h = 0;
  const s = str || 'codebase';
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
  return h;
}

function initials(name: string) {
  const clean = (name || '?').trim();
  const parts = clean.split(/[\s_\-./]+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) {
    const w = parts[0];
    const up = w.slice(1).search(/[A-Z0-9]/);
    if (up > -1) return (w[0] + w[up + 1]).toUpperCase();
    return w.slice(0, 2).toUpperCase();
  }
  return (parts[0][0] + parts[1][0]).toUpperCase();
}

// 6 premium, futuristic patterns — all brand-tinted, editorial feel
const VARIANTS = [
  // 0: concentric rings
  (s: number) => (
    <g stroke="rgba(255,85,67,0.55)" fill="none" strokeWidth="1">
      <circle cx={s / 2} cy={s / 2} r={s * 0.18} />
      <circle cx={s / 2} cy={s / 2} r={s * 0.32} opacity="0.5" />
      <circle cx={s / 2} cy={s / 2} r={s * 0.46} opacity="0.25" />
    </g>
  ),
  // 1: diagonal hatch
  (s: number) => (
    <g stroke="rgba(255,85,67,0.35)" strokeWidth="1">
      {Array.from({ length: 10 }).map((_, i) => (
        <line
          key={i}
          x1={-s + i * s * 0.22}
          y1={s}
          x2={i * s * 0.22}
          y2={0}
        />
      ))}
    </g>
  ),
  // 2: bottom-right glow arc
  (s: number) => (
    <g>
      <circle
        cx={s * 0.95}
        cy={s * 0.95}
        r={s * 0.7}
        fill="url(#arcGrad)"
        opacity="0.55"
      />
      <defs>
        <radialGradient id="arcGrad">
          <stop offset="0%" stopColor="#ff5543" stopOpacity="0.55" />
          <stop offset="100%" stopColor="#ff5543" stopOpacity="0" />
        </radialGradient>
      </defs>
    </g>
  ),
  // 3: dot matrix
  (s: number) => (
    <g fill="rgba(255,85,67,0.55)">
      {Array.from({ length: 5 }).map((_, y) =>
        Array.from({ length: 5 }).map((_, x) => (
          <circle
            key={`${x}-${y}`}
            cx={s * 0.2 + x * s * 0.15}
            cy={s * 0.2 + y * s * 0.15}
            r={0.9}
            opacity={0.3 + ((x + y) % 4) * 0.15}
          />
        ))
      )}
    </g>
  ),
  // 4: grid cross
  (s: number) => (
    <g stroke="rgba(255,85,67,0.35)" strokeWidth="1">
      <line x1={s / 2} y1="0" x2={s / 2} y2={s} />
      <line x1="0" y1={s / 2} x2={s} y2={s / 2} />
      <circle
        cx={s / 2}
        cy={s / 2}
        r={s * 0.12}
        fill="rgba(255,85,67,0.65)"
        stroke="none"
      />
    </g>
  ),
  // 5: inverted brand fill (solid premium)
  () => null,
];

const SHELLS = [
  'bg-gradient-to-br from-surface-3 via-surface-2 to-surface-3 border border-line',
  'bg-gradient-to-tr from-surface-3 to-surface-2 border border-line',
  'bg-[linear-gradient(135deg,rgba(255,85,67,0.14),rgba(255,85,67,0.02))] border border-brand/25',
  'bg-surface-3 border border-line',
  'bg-[linear-gradient(155deg,rgba(255,85,67,0.18),rgba(255,85,67,0.03))] border border-brand/20',
  'bg-[linear-gradient(135deg,rgba(255,85,67,0.95),rgba(190,50,35,0.95))] border border-brand/40 shadow-[inset_0_1px_0_rgba(255,255,255,0.2)]',
];

export function ProjectAvatar({
  name,
  size = 'md',
  className,
}: {
  name: string;
  size?: Size;
  className?: string;
}) {
  const h = hash(name);
  const v = h % VARIANTS.length;
  const sz = SIZE[size];
  const isInverted = v === 5;
  const letters = initials(name);
  const Pattern = VARIANTS[v];

  return (
    <div
      aria-hidden
      className={cn(
        'relative shrink-0 overflow-hidden',
        sz.box,
        SHELLS[v],
        className
      )}
    >
      {!isInverted && (
        <svg
          className="absolute inset-0 w-full h-full pointer-events-none"
          viewBox={`0 0 ${sz.svg} ${sz.svg}`}
          preserveAspectRatio="xMidYMid slice"
        >
          {Pattern(sz.svg)}
        </svg>
      )}
      {/* subtle highlight + grain */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            'linear-gradient(180deg, rgba(255,255,255,0.08), rgba(255,255,255,0) 40%)',
        }}
      />
      <div className="relative w-full h-full flex items-center justify-center">
        <span
          className={cn(
            'font-display font-semibold tracking-tight',
            sz.text,
            isInverted ? 'text-white' : 'text-text'
          )}
          style={{ letterSpacing: '-0.02em' }}
        >
          {letters}
        </span>
      </div>
      {/* tiny corner chip — brand dot */}
      {!isInverted && (
        <span className="absolute top-1 right-1 w-1 h-1 rounded-full bg-brand/80 shadow-[0_0_6px_rgba(255,85,67,0.8)]" />
      )}
    </div>
  );
}

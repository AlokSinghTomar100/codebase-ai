import type { HTMLAttributes, ReactNode } from 'react';
import { cn } from '../../lib/cn';

type Tone = 'brand' | 'emerald' | 'amber' | 'sky' | 'violet' | 'neutral' | 'red';

interface BadgeProps extends HTMLAttributes<HTMLSpanElement> {
  tone?: Tone;
  dot?: boolean;
  icon?: ReactNode;
}

const TONE: Record<Tone, string> = {
  brand: 'bg-brand/15 text-brand border-brand/30',
  emerald: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30',
  amber: 'bg-amber-500/15 text-amber-400 border-amber-500/30',
  sky: 'bg-sky-500/15 text-sky-400 border-sky-500/30',
  violet: 'bg-violet-500/15 text-violet-400 border-violet-500/30',
  red: 'bg-red-500/15 text-red-400 border-red-500/30',
  neutral: 'bg-surface-3 text-text-muted border-line',
};

export function Badge({ tone = 'neutral', dot, icon, className, children, ...rest }: BadgeProps) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full border text-[11px] font-medium tracking-wide',
        TONE[tone],
        className
      )}
      {...rest}
    >
      {dot && (
        <span
          className={cn(
            'w-1.5 h-1.5 rounded-full',
            tone === 'emerald' && 'bg-emerald-400 animate-pulse-dot',
            tone === 'amber' && 'bg-amber-400 animate-pulse-dot',
            tone === 'brand' && 'bg-brand animate-pulse-dot',
            tone === 'red' && 'bg-red-400 animate-pulse-dot',
            tone === 'sky' && 'bg-sky-400 animate-pulse-dot',
            tone === 'violet' && 'bg-violet-400 animate-pulse-dot',
            tone === 'neutral' && 'bg-text-dim'
          )}
        />
      )}
      {icon && <span className="[&_svg]:w-3 [&_svg]:h-3">{icon}</span>}
      {children}
    </span>
  );
}

import type { ReactNode } from 'react';
import { cn } from '../../lib/cn';

export function Kbd({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <kbd
      className={cn(
        'inline-flex items-center justify-center min-w-[22px] h-[22px] px-1.5 rounded',
        'bg-surface-3 border border-line text-[11px] font-mono text-text-muted tracking-tight',
        className
      )}
    >
      {children}
    </kbd>
  );
}

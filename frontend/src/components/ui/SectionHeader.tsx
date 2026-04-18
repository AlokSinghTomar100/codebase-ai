import type { ReactNode } from 'react';
import { cn } from '../../lib/cn';

interface SectionHeaderProps {
  eyebrow?: string;
  title: ReactNode;
  description?: ReactNode;
  action?: ReactNode;
  align?: 'left' | 'center';
  as?: 'h1' | 'h2' | 'h3';
  className?: string;
}

export function SectionHeader({
  eyebrow,
  title,
  description,
  action,
  align = 'left',
  as = 'h1',
  className,
}: SectionHeaderProps) {
  const Heading = as;
  return (
    <div
      className={cn(
        'flex flex-col md:flex-row md:items-end gap-4 md:gap-6 mb-8',
        align === 'center' && 'md:flex-col md:items-center text-center',
        className
      )}
    >
      <div className={cn('flex-1 min-w-0', align === 'center' && 'flex flex-col items-center')}>
        {eyebrow && (
          <div className="text-[12px] text-text-dim font-mono tracking-widest uppercase mb-3">
            {eyebrow}
          </div>
        )}
        <Heading
          className={cn(
            'tracking-tight text-text',
            as === 'h1' && 'text-3xl md:text-4xl font-semibold',
            as === 'h2' && 'text-2xl md:text-3xl font-semibold',
            as === 'h3' && 'text-xl md:text-2xl font-semibold'
          )}
        >
          {title}
        </Heading>
        {description && (
          <p className="mt-2 text-[15px] text-text-muted max-w-2xl leading-relaxed">
            {description}
          </p>
        )}
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}

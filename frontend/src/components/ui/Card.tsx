import { forwardRef, type HTMLAttributes } from 'react';
import { cn } from '../../lib/cn';

type Elevation = 0 | 1 | 2 | 3;

interface CardProps extends HTMLAttributes<HTMLDivElement> {
  elevation?: Elevation;
  hover?: boolean;
  interactive?: boolean;
}

const ELEV: Record<Elevation, string> = {
  0: 'bg-transparent border border-line',
  1: 'bg-surface-2 border border-line',
  2: 'bg-surface-3 border border-line shadow-soft',
  3: 'bg-surface-3 border border-line-strong shadow-hero',
};

export const Card = forwardRef<HTMLDivElement, CardProps>(function Card(
  { elevation = 1, hover, interactive, className, ...rest },
  ref
) {
  return (
    <div
      ref={ref}
      className={cn(
        'rounded-lg transition-all duration-base ease-smooth',
        ELEV[elevation],
        hover && 'hover:border-brand/40 hover:-translate-y-0.5 hover:shadow-soft',
        interactive && 'cursor-pointer',
        className
      )}
      {...rest}
    />
  );
});

import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { cn } from '../../lib/cn';

type Size = 'sm' | 'md' | 'lg';

interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  size?: Size;
  tone?: 'default' | 'brand' | 'danger';
  label: string;
  children: ReactNode;
}

const SIZE: Record<Size, string> = {
  sm: 'w-7 h-7 [&_svg]:w-3.5 [&_svg]:h-3.5',
  md: 'w-9 h-9 [&_svg]:w-4 [&_svg]:h-4',
  lg: 'w-11 h-11 [&_svg]:w-5 [&_svg]:h-5',
};

export const IconButton = forwardRef<HTMLButtonElement, IconButtonProps>(function IconButton(
  { size = 'md', tone = 'default', label, className, children, ...rest },
  ref
) {
  return (
    <button
      ref={ref}
      type="button"
      aria-label={label}
      title={label}
      className={cn(
        'inline-flex items-center justify-center rounded-md transition-colors duration-fast',
        'text-text-muted hover:text-text hover:bg-surface-3',
        tone === 'brand' && 'text-brand hover:text-brand-hover hover:bg-brand/10',
        tone === 'danger' && 'hover:text-red-400 hover:bg-red-500/10',
        SIZE[size],
        className
      )}
      {...rest}
    >
      {children}
    </button>
  );
});

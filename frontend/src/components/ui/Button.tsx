import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { Loader2 } from 'lucide-react';
import { cn } from '../../lib/cn';

type Variant = 'primary' | 'secondary' | 'ghost' | 'link' | 'danger';
type Size = 'sm' | 'md' | 'lg';

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: Size;
  loading?: boolean;
  iconLeft?: ReactNode;
  iconRight?: ReactNode;
  asChild?: boolean;
}

const VARIANT: Record<Variant, string> = {
  primary:
    'bg-brand text-white hover:bg-brand-hover shadow-soft hover:shadow-glow active:scale-[0.98]',
  secondary:
    'bg-surface-2 text-text border border-line hover:border-brand/40 hover:text-brand',
  ghost:
    'text-text-muted hover:text-text hover:bg-surface-2',
  link:
    'text-brand hover:text-brand-hover underline-offset-4 hover:underline px-0 py-0 h-auto',
  danger:
    'bg-red-600/90 text-white hover:bg-red-600 shadow-soft',
};

const SIZE: Record<Size, string> = {
  sm: 'h-8 px-3 text-[13px] rounded-md gap-1.5',
  md: 'h-10 px-4 text-sm rounded-md gap-2',
  lg: 'h-12 px-6 text-[15px] rounded-lg gap-2',
};

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = 'primary', size = 'md', loading, iconLeft, iconRight, className, children, disabled, ...rest },
  ref
) {
  return (
    <button
      ref={ref}
      disabled={disabled || loading}
      className={cn(
        'inline-flex items-center justify-center font-medium tracking-tight',
        'transition-all duration-fast ease-smooth',
        'disabled:opacity-50 disabled:pointer-events-none',
        SIZE[size],
        VARIANT[variant],
        className
      )}
      {...rest}
    >
      {loading ? (
        <Loader2 className="w-4 h-4 animate-spin" />
      ) : (
        iconLeft && <span className="shrink-0 [&_svg]:w-4 [&_svg]:h-4">{iconLeft}</span>
      )}
      {children}
      {!loading && iconRight && (
        <span className="shrink-0 [&_svg]:w-4 [&_svg]:h-4">{iconRight}</span>
      )}
    </button>
  );
});

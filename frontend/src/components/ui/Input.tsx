import { forwardRef, type InputHTMLAttributes, type ReactNode, type TextareaHTMLAttributes } from 'react';
import { cn } from '../../lib/cn';

const BASE =
  'w-full bg-surface-2 border border-line rounded-md text-text placeholder:text-text-dim ' +
  'transition-colors duration-fast ease-smooth ' +
  'focus:border-brand/60 focus:bg-surface-3 ' +
  'disabled:opacity-50 disabled:cursor-not-allowed';

interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  leadingIcon?: ReactNode;
  trailingIcon?: ReactNode;
  error?: boolean;
}

export const Input = forwardRef<HTMLInputElement, InputProps>(function Input(
  { leadingIcon, trailingIcon, error, className, ...rest },
  ref
) {
  if (!leadingIcon && !trailingIcon) {
    return (
      <input
        ref={ref}
        className={cn(BASE, 'px-3.5 py-2.5 text-[14px]', error && 'border-red-500/60 focus:border-red-500', className)}
        {...rest}
      />
    );
  }
  return (
    <div
      className={cn(
        'flex items-center',
        BASE,
        'focus-within:border-brand/60 focus-within:bg-surface-3',
        error && 'border-red-500/60 focus-within:border-red-500',
        className
      )}
    >
      {leadingIcon && (
        <span className="pl-3 pr-2 text-text-dim shrink-0 [&_svg]:w-4 [&_svg]:h-4">{leadingIcon}</span>
      )}
      <input
        ref={ref}
        className="flex-1 bg-transparent border-0 outline-none py-2.5 text-[14px] placeholder:text-text-dim min-w-0"
        style={{ paddingLeft: leadingIcon ? 0 : '14px', paddingRight: trailingIcon ? 0 : '14px' }}
        {...rest}
      />
      {trailingIcon && (
        <span className="pr-3 pl-2 text-text-dim shrink-0 [&_svg]:w-4 [&_svg]:h-4">{trailingIcon}</span>
      )}
    </div>
  );
});

interface TextareaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  error?: boolean;
}

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(function Textarea(
  { className, error, ...rest },
  ref
) {
  return (
    <textarea
      ref={ref}
      className={cn(
        BASE,
        'px-3.5 py-2.5 text-[14px] resize-y min-h-[96px]',
        error && 'border-red-500/60 focus:border-red-500',
        className
      )}
      {...rest}
    />
  );
});

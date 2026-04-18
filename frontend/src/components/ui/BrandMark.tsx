import { cn } from '../../lib/cn';

export function BrandMark({ size = 20, className }: { size?: number; className?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      className={cn('text-brand', className)}
      aria-hidden
    >
      <path
        d="M12 1.5v6M12 16.5v6M1.5 12h6M16.5 12h6M4.4 4.4l4.3 4.3M15.3 15.3l4.3 4.3M19.6 4.4l-4.3 4.3M8.7 15.3l-4.3 4.3"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
      <circle cx="12" cy="12" r="2.2" fill="currentColor" />
    </svg>
  );
}

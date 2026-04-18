import { Toaster, toast } from 'sonner';

export function ToastProvider() {
  return (
    <Toaster
      theme="dark"
      position="bottom-right"
      toastOptions={{
        classNames: {
          toast:
            'bg-surface-3 border border-line-strong text-text shadow-soft rounded-lg text-[13px]',
          description: 'text-text-muted',
          actionButton: 'bg-brand text-white rounded-md px-2 py-1 text-[12px]',
          cancelButton: 'bg-surface-4 text-text-muted rounded-md px-2 py-1 text-[12px]',
          error: 'border-red-500/40',
          success: 'border-emerald-500/40',
          info: 'border-sky-500/40',
          warning: 'border-amber-500/40',
        },
      }}
    />
  );
}

export { toast };

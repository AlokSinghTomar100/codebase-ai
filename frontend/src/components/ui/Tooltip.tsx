import * as RTooltip from '@radix-ui/react-tooltip';
import type { ReactNode } from 'react';
import { cn } from '../../lib/cn';

interface TooltipProps {
  content: ReactNode;
  children: ReactNode;
  side?: 'top' | 'bottom' | 'left' | 'right';
  align?: 'start' | 'center' | 'end';
  delayMs?: number;
}

export function Tooltip({ content, children, side = 'top', align = 'center', delayMs = 200 }: TooltipProps) {
  return (
    <RTooltip.Provider delayDuration={delayMs}>
      <RTooltip.Root>
        <RTooltip.Trigger asChild>{children}</RTooltip.Trigger>
        <RTooltip.Portal>
          <RTooltip.Content
            side={side}
            align={align}
            sideOffset={6}
            className={cn(
              'z-50 px-2.5 py-1.5 rounded-md text-[12px] bg-surface-4 border border-line-strong text-text shadow-soft',
              'data-[state=delayed-open]:animate-fade-up data-[state=instant-open]:animate-fade-up'
            )}
          >
            {content}
            <RTooltip.Arrow className="fill-surface-4" />
          </RTooltip.Content>
        </RTooltip.Portal>
      </RTooltip.Root>
    </RTooltip.Provider>
  );
}

import { Tooltip as Primitive } from 'radix-ui';
import { type ComponentProps, type ReactElement, type ReactNode, useContext } from 'react';
import { cn } from '@/lib/utils';
import { usePopupContainer } from './popup-container';
import { TooltipProviderContext } from './tooltip-context';

/** Optional app-level provider: adjacent tooltips share their delay. */
export function TooltipProvider({
  delayDuration = 0,
  children,
  ...props
}: ComponentProps<typeof Primitive.Provider>) {
  return (
    <TooltipProviderContext value>
      <Primitive.Provider delayDuration={delayDuration} {...props}>
        {children}
      </Primitive.Provider>
    </TooltipProviderContext>
  );
}

export interface TooltipProps {
  content: ReactNode;
  /** One element that takes a ref and DOM props. It must be focusable. */
  children: ReactElement;
  side?: 'top' | 'right' | 'bottom' | 'left';
  align?: 'start' | 'center' | 'end';
  className?: string;
}

/**
 * Shown on hover and keyboard focus; Escape hides it. Never the only source of
 * information: touch screens do not show it.
 */
export function Tooltip({
  content,
  children,
  side = 'top',
  align = 'center',
  className,
}: TooltipProps) {
  const provided = useContext(TooltipProviderContext);
  const { remember, container } = usePopupContainer('tooltip');
  const tooltip = (
    <Primitive.Root>
      <Primitive.Trigger asChild ref={remember}>
        {children}
      </Primitive.Trigger>
      <Primitive.Portal container={container}>
        <Primitive.Content
          side={side}
          align={align}
          sideOffset={4}
          collisionPadding={8}
          className={cn(
            // Above dialogs and toasts, which also contain icon buttons.
            'pointer-events-none z-(--z-skip-link) max-w-[calc(100vw-1rem)] animate-fade',
            // Compact exception: the 16px line.
            'rounded-sm bg-sidebar px-2 py-1 text-xs/(--font-leading-xs) text-sidebar-text-active',
            className,
          )}
        >
          {content}
        </Primitive.Content>
      </Primitive.Portal>
    </Primitive.Root>
  );

  return provided ? tooltip : <TooltipProvider>{tooltip}</TooltipProvider>;
}

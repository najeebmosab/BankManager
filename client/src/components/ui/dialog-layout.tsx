import type { ComponentProps, ReactNode } from 'react';
import { cn } from '@/lib/utils';

/** Fixed header. The title, description, and close control come from the primitive used. */
export function DialogHeaderLayout({
  title,
  description,
  close,
}: {
  title: ReactNode;
  description?: ReactNode;
  close?: ReactNode;
}) {
  return (
    <div className="flex items-start justify-between gap-3 border-b border-border pt-4 pr-3 pb-3 pl-4 sm:pt-5 sm:pr-4 sm:pb-4 sm:pl-6">
      <div className="min-w-0">
        {title}
        {description}
      </div>
      {close}
    </div>
  );
}

/** A scrolling body must be reachable by keyboard. */
function makeScrollableFocusable(node: HTMLDivElement | null) {
  if (!node) return undefined;
  const update = () => {
    if (node.scrollHeight > node.clientHeight) node.tabIndex = 0;
    else node.removeAttribute('tabindex');
  };
  update();
  if (typeof ResizeObserver === 'undefined') return undefined;
  const observer = new ResizeObserver(update);
  observer.observe(node);
  const contents = new MutationObserver(update);
  contents.observe(node, { childList: true, subtree: true, characterData: true });
  return () => {
    observer.disconnect();
    contents.disconnect();
  };
}

export function DialogBody({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div
      ref={makeScrollableFocusable}
      data-dialog-body=""
      className={cn(
        '@container/dialog min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain p-4',
        'sm:px-6 sm:py-5 short:flex-none short:overflow-visible',
        className,
      )}
      {...props}
    />
  );
}

/** DOM order is Cancel, then the primary action, which sits at the end of the row. */
export function DialogFooter({ className, ...props }: ComponentProps<'div'>) {
  return (
    <div
      className={cn(
        'flex flex-wrap justify-end gap-2 border-t border-border px-4 pt-3',
        'pb-[calc(0.75rem+env(safe-area-inset-bottom))] sm:px-6 sm:py-4',
        'max-xs:*:grow max-xs:*:basis-28',
        className,
      )}
      {...props}
    />
  );
}

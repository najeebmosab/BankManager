import { Dialog as DialogPrimitive } from 'radix-ui';
import type { ComponentProps } from 'react';
import { cn } from '@/lib/utils';
import { revealKeyboardFocus, type DialogFocusOptions, useDialogFocus } from './dialog-focus';
import { type SheetSide, sheetVariants } from './sheet-variants';

export function Sheet(props: ComponentProps<typeof DialogPrimitive.Root>) {
  return <DialogPrimitive.Root {...props} />;
}

export function SheetTrigger(props: ComponentProps<typeof DialogPrimitive.Trigger>) {
  return <DialogPrimitive.Trigger {...props} />;
}

export function SheetClose(props: ComponentProps<typeof DialogPrimitive.Close>) {
  return <DialogPrimitive.Close {...props} />;
}

export function SheetTitle(props: ComponentProps<typeof DialogPrimitive.Title>) {
  return <DialogPrimitive.Title tabIndex={-1} data-dialog-title="" {...props} />;
}

export function SheetDescription(props: ComponentProps<typeof DialogPrimitive.Description>) {
  return <DialogPrimitive.Description {...props} />;
}

export type SheetContentProps = Omit<
  ComponentProps<typeof DialogPrimitive.Content>,
  'onOpenAutoFocus' | 'onCloseAutoFocus'
> &
  DialogFocusOptions & { side?: SheetSide };

/** A panel attached to a viewport edge, for example the navigation drawer. */
export function SheetContent({
  className,
  side,
  returnFocusRef,
  fallbackFocusRef,
  shouldRestoreFocus,
  ...props
}: SheetContentProps) {
  const focus = useDialogFocus({ returnFocusRef, fallbackFocusRef, shouldRestoreFocus });

  return (
    <DialogPrimitive.Portal>
      <DialogPrimitive.Overlay className="fixed inset-0 z-(--z-overlay) animate-fade bg-scrim" />
      <DialogPrimitive.Content
        className={cn(sheetVariants({ side }), className)}
        aria-modal="true"
        onOpenAutoFocus={focus.onOpenAutoFocus}
        onCloseAutoFocus={focus.onCloseAutoFocus}
        onFocus={revealKeyboardFocus}
        {...props}
      />
    </DialogPrimitive.Portal>
  );
}

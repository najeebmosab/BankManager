import { X } from 'lucide-react';
import { Dialog as DialogPrimitive } from 'radix-ui';
import type { ComponentProps, ReactNode } from 'react';
import { IconButton } from '@/components/ui/icon-button';
import { cn } from '@/lib/utils';
import { DialogHeaderLayout } from './dialog-layout';
import { dialogContentVariants, dialogOverlayClasses, type DialogSize } from './dialog-variants';
import {
  type DialogFocusOptions,
  keepFocusInDialog,
  revealKeyboardFocus,
  useDialogFocus,
} from './dialog-focus';

export function Dialog(props: ComponentProps<typeof DialogPrimitive.Root>) {
  return <DialogPrimitive.Root {...props} />;
}

export function DialogTrigger(props: ComponentProps<typeof DialogPrimitive.Trigger>) {
  return <DialogPrimitive.Trigger {...props} />;
}

export function DialogClose(props: ComponentProps<typeof DialogPrimitive.Close>) {
  return <DialogPrimitive.Close {...props} />;
}

export type DialogContentProps = Omit<
  ComponentProps<typeof DialogPrimitive.Content>,
  'onOpenAutoFocus' | 'onCloseAutoFocus'
> &
  DialogFocusOptions & {
    size?: DialogSize;
    /** A request is running: Escape and outside clicks are ignored. */
    busy?: boolean;
    /** `false` for content that must not be lost by a stray click. */
    dismissOnOutsideClick?: boolean;
  };

export function DialogContent({
  className,
  size,
  busy = false,
  dismissOnOutsideClick = true,
  returnFocusRef,
  fallbackFocusRef,
  shouldRestoreFocus,
  onEscapeKeyDown,
  onInteractOutside,
  ...props
}: DialogContentProps) {
  const focus = useDialogFocus({ returnFocusRef, fallbackFocusRef, shouldRestoreFocus });

  return (
    <DialogPrimitive.Portal>
      <DialogPrimitive.Overlay className={dialogOverlayClasses} onMouseDown={keepFocusInDialog}>
        <DialogPrimitive.Content
          className={cn(dialogContentVariants({ size }), className)}
          aria-modal="true"
          aria-busy={busy || undefined}
          onOpenAutoFocus={focus.onOpenAutoFocus}
          onCloseAutoFocus={focus.onCloseAutoFocus}
          onEscapeKeyDown={(event) => {
            if (busy) event.preventDefault();
            onEscapeKeyDown?.(event);
          }}
          onInteractOutside={(event) => {
            if (busy || !dismissOnOutsideClick) event.preventDefault();
            onInteractOutside?.(event);
          }}
          onFocus={revealKeyboardFocus}
          {...props}
        />
      </DialogPrimitive.Overlay>
    </DialogPrimitive.Portal>
  );
}

export function DialogTitle(props: ComponentProps<typeof DialogPrimitive.Title>) {
  return <DialogPrimitive.Title tabIndex={-1} data-dialog-title="" {...props} />;
}

export function DialogDescription({
  className,
  ...props
}: ComponentProps<typeof DialogPrimitive.Description>) {
  return (
    <DialogPrimitive.Description className={cn('mt-1 text-fg-secondary', className)} {...props} />
  );
}

export function DialogHeader({
  title,
  description,
  showClose = true,
}: {
  title: ReactNode;
  description?: ReactNode;
  showClose?: boolean;
}) {
  return (
    <DialogHeaderLayout
      title={<DialogTitle>{title}</DialogTitle>}
      description={description ? <DialogDescription>{description}</DialogDescription> : null}
      close={
        showClose ? (
          <DialogPrimitive.Close asChild>
            {/* No tooltip: it would take the first Escape away from the dialog. */}
            <IconButton label="Close dialog" tooltip={false}>
              <X aria-hidden="true" />
            </IconButton>
          </DialogPrimitive.Close>
        ) : null
      }
    />
  );
}

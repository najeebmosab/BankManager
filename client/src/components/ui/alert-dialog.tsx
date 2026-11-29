import { X } from 'lucide-react';
import { AlertDialog as AlertDialogPrimitive } from 'radix-ui';
import { type ComponentProps, type ReactNode, useRef } from 'react';
import { IconButton } from '@/components/ui/icon-button';
import { cn } from '@/lib/utils';
import {
  type DialogFocusOptions,
  keepFocusInDialog,
  revealKeyboardFocus,
  useDialogFocus,
} from './dialog-focus';
import { DialogHeaderLayout } from './dialog-layout';
import { dialogContentVariants, dialogOverlayClasses, type DialogSize } from './dialog-variants';

export function AlertDialog(props: ComponentProps<typeof AlertDialogPrimitive.Root>) {
  return <AlertDialogPrimitive.Root {...props} />;
}

export function AlertDialogTrigger(props: ComponentProps<typeof AlertDialogPrimitive.Trigger>) {
  return <AlertDialogPrimitive.Trigger {...props} />;
}

export function AlertDialogCancel(props: ComponentProps<typeof AlertDialogPrimitive.Cancel>) {
  return <AlertDialogPrimitive.Cancel {...props} />;
}

export type AlertDialogContentProps = Omit<
  ComponentProps<typeof AlertDialogPrimitive.Content>,
  'onOpenAutoFocus' | 'onCloseAutoFocus'
> &
  DialogFocusOptions & {
    size?: DialogSize;
    /** A request is running: Escape and outside clicks are ignored. */
    busy?: boolean;
    /** Radix never closes an alert dialog from outside; set this to allow it. */
    onOutsideClick?: (() => void) | undefined;
  };

export function AlertDialogContent({
  className,
  size = 'sm',
  busy = false,
  onOutsideClick,
  returnFocusRef,
  fallbackFocusRef,
  shouldRestoreFocus,
  onEscapeKeyDown,
  ...props
}: AlertDialogContentProps) {
  const focus = useDialogFocus({ returnFocusRef, fallbackFocusRef, shouldRestoreFocus });
  const pressedOnScrim = useRef(false);

  return (
    <AlertDialogPrimitive.Portal>
      <AlertDialogPrimitive.Overlay
        className={dialogOverlayClasses}
        onPointerDown={(event) => {
          pressedOnScrim.current = event.target === event.currentTarget;
        }}
        onMouseDown={keepFocusInDialog}
        onClick={(event) => {
          // A text selection dragged out of the dialog is not an outside click.
          const outside = pressedOnScrim.current && event.target === event.currentTarget;
          pressedOnScrim.current = false;
          if (!busy && outside) onOutsideClick?.();
        }}
      >
        <AlertDialogPrimitive.Content
          className={cn(dialogContentVariants({ size }), className)}
          aria-modal="true"
          aria-busy={busy || undefined}
          onOpenAutoFocus={focus.onOpenAutoFocus}
          onCloseAutoFocus={focus.onCloseAutoFocus}
          onEscapeKeyDown={(event) => {
            if (busy) event.preventDefault();
            onEscapeKeyDown?.(event);
          }}
          onFocus={revealKeyboardFocus}
          {...props}
        />
      </AlertDialogPrimitive.Overlay>
    </AlertDialogPrimitive.Portal>
  );
}

export function AlertDialogTitle(props: ComponentProps<typeof AlertDialogPrimitive.Title>) {
  return <AlertDialogPrimitive.Title tabIndex={-1} data-dialog-title="" {...props} />;
}

export function AlertDialogDescription({
  className,
  ...props
}: ComponentProps<typeof AlertDialogPrimitive.Description>) {
  return (
    <AlertDialogPrimitive.Description
      className={cn('mt-1 text-fg-secondary', className)}
      {...props}
    />
  );
}

export function AlertDialogHeader({
  title,
  description,
  showClose = false,
}: {
  title: ReactNode;
  description?: ReactNode;
  showClose?: boolean;
}) {
  return (
    <DialogHeaderLayout
      title={<AlertDialogTitle>{title}</AlertDialogTitle>}
      description={
        description ? <AlertDialogDescription>{description}</AlertDialogDescription> : null
      }
      close={
        showClose ? (
          <AlertDialogPrimitive.Cancel asChild>
            <IconButton label="Close dialog" tooltip={false}>
              <X aria-hidden="true" />
            </IconButton>
          </AlertDialogPrimitive.Cancel>
        ) : null
      }
    />
  );
}

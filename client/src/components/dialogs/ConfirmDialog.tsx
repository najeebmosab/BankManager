import { type ReactNode, type RefObject, useEffect, useId, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { SubjectSummary, type SubjectSummaryProps } from '@/components/data-display/SubjectSummary';
import { FailureAlert } from '@/components/forms/FailureAlert';
import { type SubmitFailure, UNEXPECTED_FAILURE } from '@/components/forms/submit-failure';
import { UnsavedChangesGuard } from '@/components/forms/UnsavedChangesGuard';
import { AlertDialog, AlertDialogContent, AlertDialogHeader } from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { DialogBody, DialogFooter } from '@/components/ui/dialog-layout';
import { LiveRegion } from '@/components/ui/live-region';
import { reportUnexpectedError } from '@/lib/error-reporting';

export interface ConfirmDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string | undefined;
  subject?: SubjectSummaryProps | undefined;
  /** Consequences and permanence. */
  children: ReactNode;
  /** Names the action, for example "Deactivate customer". */
  confirmLabel: string;
  cancelLabel?: string | undefined;
  /** Where data access is lost or the change is permanent. */
  destructive?: boolean | undefined;
  progressText?: string | undefined;
  /** Resolve with `undefined` on success, or with the refusal to show. */
  onConfirm: () => Promise<SubmitFailure | undefined>;
  /** Runs after the dialog was asked to close; the place for a toast. */
  onSuccess?: (() => void) | undefined;
  dismissOnOutsideClick?: boolean | undefined;
  returnFocusRef?: RefObject<HTMLElement | null> | undefined;
  fallbackFocusRef?: RefObject<HTMLElement | null> | undefined;
}

export function ConfirmDialog({ open, ...props }: ConfirmDialogProps) {
  // Mounted per opening, so an old error or progress never reappears.
  return open ? <ConfirmDialogSession {...props} /> : null;
}

function ConfirmDialogSession({
  onOpenChange,
  title,
  description,
  subject,
  children,
  confirmLabel,
  cancelLabel = 'Cancel',
  destructive = false,
  progressText = 'Working…',
  onConfirm,
  onSuccess,
  dismissOnOutsideClick = true,
  returnFocusRef,
  fallbackFocusRef,
}: Omit<ConfirmDialogProps, 'open'>) {
  const consequencesId = useId();
  // A ref, so that a second activation is refused before React re-renders.
  const busyRef = useRef(false);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<SubmitFailure | null>(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const close = () => {
    if (!busyRef.current) onOpenChange(false);
  };

  const confirm = async () => {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    setFailure(null);
    let refusal: SubmitFailure | undefined;
    try {
      refusal = await onConfirm();
    } catch (error) {
      reportUnexpectedError('confirm-dialog', error);
      refusal = UNEXPECTED_FAILURE;
    }
    // Left while the request ran: nothing may act on the current page.
    if (!mountedRef.current) return;
    if (refusal) {
      busyRef.current = false;
      setBusy(false);
      setFailure(refusal);
      return;
    }
    // The ref stays busy: a closing dialog must not accept the action again. The
    // navigation guard is released first, so that `onSuccess` may navigate.
    flushSync(() => {
      setBusy(false);
    });
    onOpenChange(false);
    onSuccess?.();
  };

  return (
    <AlertDialog
      open
      onOpenChange={(next) => {
        if (!next) close();
      }}
    >
      <AlertDialogContent
        busy={busy}
        onOutsideClick={dismissOnOutsideClick ? close : undefined}
        returnFocusRef={returnFocusRef}
        fallbackFocusRef={fallbackFocusRef}
        // Without a subtitle, the consequences describe the dialog.
        {...(description ? {} : { 'aria-describedby': consequencesId })}
      >
        <AlertDialogHeader title={title} description={description} showClose={!busy} />
        <DialogBody>
          {failure ? <FailureAlert failure={failure} /> : null}
          {subject ? <SubjectSummary {...subject} /> : null}
          <div id={consequencesId}>{children}</div>
        </DialogBody>
        <DialogFooter>
          <Button disabled={busy} onClick={close}>
            {cancelLabel}
          </Button>
          <Button
            variant={destructive ? 'destructive' : 'primary'}
            loading={busy}
            loadingText={progressText}
            onClick={() =>
              void confirm().catch((error: unknown) => {
                reportUnexpectedError('confirm-dialog', error);
              })
            }
          >
            {confirmLabel}
          </Button>
        </DialogFooter>
        <LiveRegion>{busy ? progressText : ''}</LiveRegion>
        {busy ? <UnsavedChangesGuard when busy /> : null}
      </AlertDialogContent>
    </AlertDialog>
  );
}

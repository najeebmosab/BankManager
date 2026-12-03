import { RefreshCw } from 'lucide-react';
import { type ReactNode, useEffect, useId, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { SubjectSummary, type SubjectSummaryProps } from '@/components/data-display/SubjectSummary';
import { FailureAlert } from '@/components/forms/FailureAlert';
import { UnsavedChangesGuard } from '@/components/forms/UnsavedChangesGuard';
import { AlertDialog, AlertDialogContent, AlertDialogHeader } from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { DialogBody, DialogFooter } from '@/components/ui/dialog-layout';
import { LiveRegion } from '@/components/ui/live-region';
import { reportUnexpectedError } from '@/lib/error-reporting';
import { type AdminFailure, adminFailureOf } from './admin-failure';

export interface AdminConfirmDialogProps {
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string | undefined;
  subject?: SubjectSummaryProps | undefined;
  /** Consequences; hidden once a blocking refusal is shown. */
  children?: ReactNode;
  confirmLabel: string;
  destructive?: boolean | undefined;
  progressText?: string | undefined;
  /** Resolve with `undefined` on success, or with the refusal to show. */
  onConfirm: () => Promise<AdminFailure | undefined>;
  onSuccess?: (() => void) | undefined;
  onReload: () => void;
}

/**
 * The confirmation dialog of the shared catalogue (ConfirmDialog), with the
 * administration states: a blocking refusal leaves only Close, and some refusals offer
 * a reload. Mount it per opening.
 */
export function AdminConfirmDialog({
  onOpenChange,
  title,
  description,
  subject,
  children,
  confirmLabel,
  destructive = false,
  progressText = 'Working…',
  onConfirm,
  onSuccess,
  onReload,
}: AdminConfirmDialogProps) {
  const consequencesId = useId();
  // A ref, so that a second activation is refused before React re-renders.
  const busyRef = useRef(false);
  const [busy, setBusy] = useState(false);
  const [refusal, setRefusal] = useState<AdminFailure | null>(null);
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
    setRefusal(null);
    let outcome: AdminFailure | undefined;
    try {
      outcome = await onConfirm();
    } catch (error) {
      reportUnexpectedError('confirm-dialog', error);
      outcome = adminFailureOf(error);
    }
    // Left while the request ran: nothing may act on the current page.
    if (!mountedRef.current) return;
    if (outcome) {
      busyRef.current = false;
      setBusy(false);
      setRefusal(outcome);
      return;
    }
    flushSync(() => {
      setBusy(false);
    });
    onOpenChange(false);
    onSuccess?.();
  };

  const blocked = refusal?.blocking ?? false;

  return (
    <AlertDialog
      open
      onOpenChange={(next) => {
        if (!next) close();
      }}
    >
      <AlertDialogContent
        busy={busy}
        onOutsideClick={close}
        {...(description ? {} : { 'aria-describedby': consequencesId })}
      >
        <AlertDialogHeader title={title} description={description} showClose={!busy} />
        <DialogBody>
          {subject ? <SubjectSummary {...subject} /> : null}
          {refusal ? <FailureAlert failure={refusal.failure} /> : null}
          {refusal?.reload ? (
            <Button size="sm" onClick={onReload}>
              <RefreshCw aria-hidden="true" />
              Reload and verify
            </Button>
          ) : null}
          <div id={consequencesId}>{blocked ? null : children}</div>
        </DialogBody>
        <DialogFooter>
          {blocked ? (
            <Button onClick={close}>Close</Button>
          ) : (
            <>
              <Button disabled={busy} onClick={close}>
                Cancel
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
            </>
          )}
        </DialogFooter>
        <LiveRegion>{busy ? progressText : ''}</LiveRegion>
        {busy ? <UnsavedChangesGuard when busy /> : null}
      </AlertDialogContent>
    </AlertDialog>
  );
}

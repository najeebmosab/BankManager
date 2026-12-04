import { RefreshCw } from 'lucide-react';
import { type ReactNode, useEffect, useId, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { SubjectSummary } from '@/components/data-display/SubjectSummary';
import { FailureAlert } from '@/components/forms/FailureAlert';
import type { SubmitFailure } from '@/components/forms/submit-failure';
import { UnsavedChangesGuard } from '@/components/forms/UnsavedChangesGuard';
import { Alert } from '@/components/ui/alert';
import { AlertDialog, AlertDialogContent, AlertDialogHeader } from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { DialogBody, DialogFooter } from '@/components/ui/dialog-layout';
import { LiveRegion } from '@/components/ui/live-region';
import { OutcomeNotice } from '@/features/customers/OutcomeNotice';
import { useToast } from '@/hooks/use-toast';
import { ApiError } from '@/lib/api-error';
import { reportUnexpectedError } from '@/lib/error-reporting';
import { useCan } from '@/lib/permissions';
import { ACTION_PERMISSIONS } from './account-actions';
import { useAccountChange, useRecheckAccount } from './account-api';
import { accountFailureOf } from './account-failure';
import {
  type Account,
  ACCOUNT_STATUS_LABEL,
  type LifecycleAction,
  LIFECYCLE_FROM,
  LIFECYCLE_TARGET,
} from './account-model';
import { accountSubject } from './account-subject';

interface ActionCopy {
  title: string;
  description: string;
  consequence: string;
  confirmLabel: string;
  progressText: string;
  toast: string;
  /** Why the change is not available from another status (`invalid-transition`). */
  invalidText: string;
  destructive: boolean;
}

/** The approved wording of ACC-D2, ACC-D3, and ACC-D4. */
const COPY: Readonly<Record<LifecycleAction, ActionCopy>> = {
  freeze: {
    title: 'Freeze account',
    description: 'The account can be unfrozen later.',
    consequence:
      'No deposit, withdrawal, or transfer will be possible. The balance does not change.',
    confirmLabel: 'Freeze account',
    progressText: 'Freezing…',
    toast: 'Account frozen',
    invalidText: 'Only an active account can be frozen.',
    destructive: false,
  },
  unfreeze: {
    title: 'Unfreeze account',
    description: 'The status returns to Active.',
    consequence:
      'The account can be used again when its customer is active. The balance does not change.',
    confirmLabel: 'Unfreeze account',
    progressText: 'Unfreezing…',
    toast: 'Account unfrozen',
    invalidText: 'Only a frozen account can be unfrozen.',
    destructive: false,
  },
  close: {
    title: 'Close account',
    description: 'Needs an Active account with a balance of exactly ₪0.00.',
    consequence: 'The account and its transaction history are kept.',
    confirmLabel: 'Close account permanently',
    progressText: 'Closing…',
    toast: 'Account closed',
    invalidText: 'The account is already closed.',
    destructive: true,
  },
};

type View =
  /** The confirmation; `notice` after a check that left the change to be made. */
  | { kind: 'confirm'; notice?: 'concurrent' | 'checked' | undefined }
  | { kind: 'refused'; failure: SubmitFailure; retry: boolean }
  /** Nothing may be sent before the account is read again. */
  | { kind: 'unknown'; requestId: string | undefined }
  | { kind: 'checkFailed'; requestId: string | undefined }
  /** The change is not available from the current status; `null` when it is not known. */
  | { kind: 'notAvailable'; status: Account['status'] | null }
  /** ACC-D4 `blocked-frozen`. */
  | { kind: 'blockedFrozen' }
  /** ACC-D4 `blocked-balance`. */
  | { kind: 'blockedBalance' };

/** What the account as read allows; `notice` is shown when the change can be made. */
function viewFor(action: LifecycleAction, account: Account, notice?: 'concurrent' | 'checked') {
  if (action === 'close') {
    if (account.status === 'frozen') return { kind: 'blockedFrozen' } as const;
    if (account.status === 'active' && account.balanceMinor !== 0) {
      return { kind: 'blockedBalance' } as const;
    }
  }
  return account.status === LIFECYCLE_FROM[action]
    ? ({ kind: 'confirm', notice } as const)
    : ({ kind: 'notAvailable', status: account.status } as const);
}

export interface AccountStatusDialogProps {
  account: Account;
  action: LifecycleAction;
  onOpenChange: (open: boolean) => void;
  /** Opens another lifecycle dialog for the same account (Unfreeze from ACC-D4). */
  onSwitch?: ((account: Account, action: LifecycleAction) => void) | undefined;
}

/**
 * ACC-D2 (freeze), ACC-D3 (unfreeze), and ACC-D4 (close). Opening it changes nothing; no
 * request body is sent, the customer's status does not block it (BR-ACC-07), and the
 * server decides.
 */
export function AccountStatusDialog({
  account: initial,
  action,
  onOpenChange,
  onSwitch,
}: AccountStatusDialogProps) {
  const copy = COPY[action];
  const target = LIFECYCLE_TARGET[action];
  const can = useCan();
  const change = useAccountChange();
  const recheck = useRecheckAccount();
  const { toast } = useToast();
  const consequencesId = useId();
  const bodyId = useId();
  const [account, setAccount] = useState<Account>(initial);
  const [view, setView] = useState<View>(() => viewFor(action, initial));
  const [viewCount, setViewCount] = useState(0);
  // A ref, so that a second activation is refused before React re-renders.
  const busyRef = useRef(false);
  const [busy, setBusy] = useState<'sending' | 'checking' | null>(null);
  const mounted = useRef(true);
  // Read through functions: a request may end after the dialog was closed.
  const isMounted = () => mounted.current;
  const isBusy = () => busyRef.current;
  const statusRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  useEffect(() => {
    // The control that was used may be gone; the explanation takes focus.
    if (viewCount > 0) statusRef.current?.focus();
  }, [viewCount]);

  const show = (next: View) => {
    setView(next);
    setViewCount((count) => count + 1);
  };

  const close = () => {
    if (!isBusy()) onOpenChange(false);
  };

  const finish = (message: string, tone: 'success' | 'info') => {
    flushSync(() => {
      setBusy(null);
    });
    busyRef.current = false;
    onOpenChange(false);
    toast({ message, tone });
  };

  /** Reads the account again; `null` when it could not be read. */
  const reread = async (): Promise<Account | null> => {
    try {
      const current = await recheck(initial.id);
      if (isMounted()) setAccount(current);
      return current;
    } catch (error) {
      if (!(error instanceof ApiError)) reportUnexpectedError('query', error);
      return null;
    }
  };

  /**
   * Reads the account again and shows what its current status allows. The record never
   * proves that this request made a change (D7-11).
   */
  const settleFromRecord = async (
    after: 'concurrent' | 'checked',
    requestId: string | undefined,
  ) => {
    const current = await reread();
    if (!isMounted()) return;
    if (current === null) {
      show({ kind: 'checkFailed', requestId });
      return;
    }
    if (current.status === target) {
      finish(`The account is already ${ACCOUNT_STATUS_LABEL[target].toLowerCase()}.`, 'info');
      return;
    }
    show(viewFor(action, current, after));
  };

  const run = async (work: 'sending' | 'checking', task: () => Promise<void>) => {
    if (isBusy()) return;
    busyRef.current = true;
    setBusy(work);
    try {
      await task();
    } catch (error) {
      reportUnexpectedError('confirm-dialog', error);
      if (isMounted()) show({ kind: 'unknown', requestId: undefined });
    }
    if (!isMounted() || !isBusy()) return;
    busyRef.current = false;
    setBusy(null);
  };

  const confirm = () =>
    run('sending', async () => {
      try {
        await change.mutateAsync({ kind: action, id: initial.id });
      } catch (error) {
        if (!isMounted()) return;
        const failure = accountFailureOf(error);
        switch (failure.kind) {
          case 'concurrent':
            await settleFromRecord('concurrent', failure.requestId);
            return;
          case 'unknown':
            show({ kind: 'unknown', requestId: failure.requestId });
            return;
          case 'invalidTransition': {
            // Explained from the current status; nothing is offered to send (no-op).
            const current = await reread();
            if (!isMounted()) return;
            if (current === null) {
              show({ kind: 'notAvailable', status: null });
              return;
            }
            const next = viewFor(action, current);
            show(next.kind === 'confirm' ? { kind: 'notAvailable', status: null } : next);
            return;
          }
          case 'balanceNotZero': {
            // The view follows the account as read now (R7-F2); the blocked view stays
            // when it cannot be read or still holds money.
            const current = await reread();
            if (!isMounted()) return;
            if (current === null) {
              show({ kind: 'blockedBalance' });
              return;
            }
            const next = viewFor(action, current);
            // Emptied meanwhile: nothing was saved, and the change may be made now.
            show(next.kind === 'confirm' ? { kind: 'confirm', notice: 'concurrent' } : next);
            return;
          }
          case 'refused':
            show({ kind: 'refused', failure: failure.failure, retry: failure.retry });
            return;
          case 'customerNotActive':
          case 'customerNotFound':
            show({
              kind: 'refused',
              retry: false,
              failure: {
                title: 'The request could not be completed',
                message: 'The server refused the request. Nothing was changed.',
              },
            });
            return;
        }
      }
      if (isMounted()) finish(copy.toast, 'success');
    });

  const check = () =>
    run('checking', () =>
      settleFromRecord(
        'checked',
        // The request ID of the unsettled request is kept after a failed check (R7-F6).
        view.kind === 'unknown' || view.kind === 'checkFailed' ? view.requestId : undefined,
      ),
    );

  const sending = busy === 'sending';
  const working = busy !== null;
  const offersConfirm = view.kind === 'confirm' || (view.kind === 'refused' && view.retry);
  const offersCheck = view.kind === 'unknown' || view.kind === 'checkFailed';
  const canUnfreeze = onSwitch !== undefined && can(...ACTION_PERMISSIONS.unfreeze);
  const canEmpty =
    can('transactions.withdraw', 'accounts.view') || can('transactions.transfer', 'accounts.view');

  let title = copy.title;
  let body: ReactNode = null;
  let subjectStatus = account.status;
  switch (view.kind) {
    case 'notAvailable':
      title = 'This change is not available';
      body = (
        <Alert
          tone="warning"
          role="alert"
          title={
            view.status === null
              ? 'The status has changed'
              : `Current status: ${ACCOUNT_STATUS_LABEL[view.status]}`
          }
        >
          <p>
            {view.status === null
              ? 'The status of this account has changed. Close this dialog; the page shows the current status.'
              : copy.invalidText}
          </p>
        </Alert>
      );
      break;
    case 'blockedFrozen':
      title = 'A frozen account cannot be closed';
      body = (
        <Alert tone="warning" role="alert" title="Unfreeze the account first">
          <p>Closing needs an Active account with a balance of exactly ₪0.00.</p>
        </Alert>
      );
      break;
    case 'blockedBalance':
      title = 'The account cannot be closed yet';
      body = (
        <>
          <Alert tone="warning" role="alert" title="The balance must be exactly ₪0.00">
            <p>The account still holds money.</p>
          </Alert>
          {/* ACC-D4: the wording depends on whether this employee can empty the account. */}
          <p>
            {canEmpty
              ? 'Withdraw or transfer the whole balance, then close the account.'
              : 'The balance must first be withdrawn or transferred by an employee with that permission, while the account and its customer are active.'}
          </p>
        </>
      );
      break;
    case 'unknown':
      body = (
        <OutcomeNotice
          tone="warning"
          title="We could not confirm whether the change was saved"
          requestId={view.requestId}
        >
          <p>Do not send it again yet. Check the current status first.</p>
        </OutcomeNotice>
      );
      break;
    case 'checkFailed':
      body = (
        <OutcomeNotice
          tone="warning"
          title="The account could not be checked"
          requestId={view.requestId}
        >
          <p>It is still not known whether the change was saved. Check again.</p>
        </OutcomeNotice>
      );
      break;
    case 'refused':
      body = <FailureAlert failure={view.failure} />;
      break;
    case 'confirm':
      subjectStatus = LIFECYCLE_FROM[action];
      body =
        view.notice === 'concurrent' ? (
          <OutcomeNotice tone="warning" title="Another change happened at the same time">
            <p>Nothing was saved. The account was loaded again; review it, then try again.</p>
          </OutcomeNotice>
        ) : view.notice === 'checked' ? (
          <OutcomeNotice tone="info" title="Checked: no change is visible on the record">
            <p>
              The account was loaded again and does not show this change. Review it before sending
              again.
            </p>
          </OutcomeNotice>
        ) : null;
      break;
  }
  const blocked =
    view.kind === 'notAvailable' || view.kind === 'blockedFrozen' || view.kind === 'blockedBalance';
  const description = blocked ? undefined : copy.description;

  const confirmLabel =
    view.kind === 'confirm' && view.notice === 'checked'
      ? 'Send again'
      : view.kind === 'confirm' && view.notice === 'concurrent'
        ? 'Try again'
        : copy.confirmLabel;

  return (
    <AlertDialog
      open
      onOpenChange={(next) => {
        if (!next) close();
      }}
    >
      <AlertDialogContent
        busy={working}
        onOutsideClick={close}
        // A blocked view is described by its explanation, not the empty consequences.
        {...(description ? {} : { 'aria-describedby': blocked ? bodyId : consequencesId })}
      >
        <AlertDialogHeader title={title} description={description} showClose={!working} />
        <DialogBody>
          {/* A blocked view leads with the account, as in the references. */}
          {blocked ? <SubjectSummary {...accountSubject(account, subjectStatus)} /> : null}
          <div ref={statusRef} id={bodyId} tabIndex={-1} className="space-y-4 focus:outline-none">
            {body}
          </div>
          {blocked ? null : <SubjectSummary {...accountSubject(account, subjectStatus)} />}
          <div id={consequencesId} className="space-y-4">
            {offersConfirm && action === 'close' ? (
              <Alert tone="danger" title="This cannot be undone">
                <p>A closed account can never be reopened, frozen, or used.</p>
              </Alert>
            ) : null}
            {offersConfirm ? <p>{copy.consequence}</p> : null}
          </div>
        </DialogBody>
        <DialogFooter>
          <Button disabled={working} onClick={close}>
            {offersConfirm ? 'Cancel' : 'Close'}
          </Button>
          {view.kind === 'blockedFrozen' && canUnfreeze ? (
            <Button
              variant="primary"
              onClick={() => {
                onSwitch(account, 'unfreeze');
              }}
            >
              Unfreeze
            </Button>
          ) : null}
          {offersCheck ? (
            <Button
              variant="primary"
              loading={busy === 'checking'}
              loadingText="Checking…"
              onClick={() => void check()}
            >
              <RefreshCw aria-hidden="true" />
              Check status
            </Button>
          ) : null}
          {offersConfirm ? (
            <Button
              variant={copy.destructive ? 'destructive' : 'primary'}
              loading={sending}
              loadingText={copy.progressText}
              onClick={() => void confirm()}
            >
              {confirmLabel}
            </Button>
          ) : null}
        </DialogFooter>
        <LiveRegion>
          {sending ? copy.progressText : busy === 'checking' ? 'Checking…' : ''}
        </LiveRegion>
        {working ? <UnsavedChangesGuard when busy /> : null}
      </AlertDialogContent>
    </AlertDialog>
  );
}

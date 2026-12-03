import { RefreshCw } from 'lucide-react';
import { type ReactNode, useEffect, useId, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { Link } from 'react-router';
import { SubjectSummary } from '@/components/data-display/SubjectSummary';
import { FailureAlert } from '@/components/forms/FailureAlert';
import type { SubmitFailure } from '@/components/forms/submit-failure';
import { UnsavedChangesGuard } from '@/components/forms/UnsavedChangesGuard';
import { Alert } from '@/components/ui/alert';
import { AlertDialog, AlertDialogContent, AlertDialogHeader } from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { DialogBody, DialogFooter } from '@/components/ui/dialog-layout';
import { LiveRegion } from '@/components/ui/live-region';
import { OpenAccountsList } from '@/features/accounts/OpenAccountsList';
import { useToast } from '@/hooks/use-toast';
import { ApiError } from '@/lib/api-error';
import { reportUnexpectedError } from '@/lib/error-reporting';
import { useCan } from '@/lib/permissions';
import { customerAccountsPath, useCustomerChange, useRecheckCustomer } from './customer-api';
import { customerFailureOf } from './customer-failure';
import {
  type Customer,
  type CustomerStatus,
  isAllowedTransition,
  STATUS_LABEL,
  STATUS_TARGET,
  type StatusAction,
} from './customer-model';
import { customerSubject } from './customer-subject';
import { OutcomeNotice } from './OutcomeNotice';

interface ActionCopy {
  title: string;
  description: string;
  consequence: string;
  confirmLabel: string;
  progressText: string;
  toast: string;
  destructive: boolean;
}

/** The approved wording of CUS-D3, CUS-D4, and CUS-D5. */
const COPY: Readonly<Record<StatusAction, ActionCopy>> = {
  suspend: {
    title: 'Suspend customer',
    description: 'You can reactivate the customer later.',
    consequence:
      'No deposit, withdrawal, or transfer will be possible for this customer, and no new account can be opened. Account statuses and balances do not change.',
    confirmLabel: 'Suspend customer',
    progressText: 'Suspending…',
    toast: 'Customer suspended',
    destructive: false,
  },
  reactivate: {
    title: 'Reactivate customer',
    description: 'The status returns to Active.',
    consequence:
      'Accounts can be opened again and active accounts can be used. Frozen and closed accounts stay as they are.',
    confirmLabel: 'Reactivate customer',
    progressText: 'Reactivating…',
    toast: 'Customer reactivated',
    destructive: false,
  },
  deactivate: {
    title: 'Deactivate customer',
    description: 'Possible only when every account is closed.',
    consequence:
      'The customer cannot take part in financial operations or open accounts. The record and its history are kept; customers are never deleted.',
    confirmLabel: 'Deactivate customer',
    progressText: 'Deactivating…',
    toast: 'Customer deactivated',
    destructive: true,
  },
};

type View =
  /** The confirmation; `notice` after a check that left the change to be made. */
  | { kind: 'confirm'; notice?: 'concurrent' | 'checked' | undefined }
  | { kind: 'refused'; failure: SubmitFailure; retry: boolean }
  /** Nothing may be sent before the customer is read again. */
  | { kind: 'unknown'; requestId: string | undefined }
  | { kind: 'checkFailed'; requestId: string | undefined }
  /** The change is not available from the current status; `null` when it is not known. */
  | { kind: 'notAvailable'; status: CustomerStatus | null }
  /** CUSTOMER_HAS_OPEN_ACCOUNTS. */
  | { kind: 'blocked' };

/** Why a change is not available from a status (CUS-D3 to CUS-D5 `invalid-transition`). */
function notAvailableText(status: CustomerStatus | null, target: CustomerStatus): string {
  if (status === null) {
    return 'The status of this customer has changed. Close this dialog; the page shows the current status.';
  }
  if (status === 'suspended' && target === 'inactive') {
    return 'A suspended customer cannot be deactivated directly. Reactivate the customer, then deactivate.';
  }
  if (status === 'inactive' && target === 'suspended') {
    return 'An inactive customer cannot be suspended. The only allowed change is reactivation.';
  }
  return `The customer is already ${STATUS_LABEL[target].toLowerCase()}, so there is nothing to change.`;
}

export interface CustomerStatusDialogProps {
  customer: Customer;
  action: StatusAction;
  onOpenChange: (open: boolean) => void;
}

/**
 * CUS-D3 (suspend), CUS-D4 (reactivate), and CUS-D5 (deactivate). Opening it changes
 * nothing; it is offered only for an allowed transition, and the server decides.
 */
export function CustomerStatusDialog({
  customer,
  action,
  onOpenChange,
}: CustomerStatusDialogProps) {
  const copy = COPY[action];
  const target = STATUS_TARGET[action];
  const change = useCustomerChange();
  const recheck = useRecheckCustomer();
  const can = useCan();
  // Account numbers and balances are shown only with accounts.view; API-14 also needs
  // customers.view (CUS-D5, R7-F4).
  const canViewAccounts = can('accounts.view', 'customers.view');
  const { toast } = useToast();
  const consequencesId = useId();
  const [status, setStatus] = useState<CustomerStatus>(customer.status);
  const [view, setView] = useState<View>(() =>
    isAllowedTransition(action, customer.status)
      ? { kind: 'confirm' }
      : { kind: 'notAvailable', status: customer.status },
  );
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

  /**
   * Reads the customer again and shows what its current status allows. `after` is the
   * notice shown when the change can still be made.
   */
  const settleFromRecord = async (
    after: 'concurrent' | 'checked',
    requestId: string | undefined,
  ) => {
    let current: CustomerStatus;
    try {
      current = (await recheck(customer.id)).status;
    } catch (error) {
      if (!(error instanceof ApiError)) reportUnexpectedError('query', error);
      if (!isMounted()) return;
      show({
        kind: 'checkFailed',
        requestId: error instanceof ApiError ? error.requestId : requestId,
      });
      return;
    }
    if (!isMounted()) return;
    setStatus(current);
    if (current === target) {
      // The record shows the change; this request is not claimed to have made it.
      finish(`The customer is already ${STATUS_LABEL[target].toLowerCase()}.`, 'info');
      return;
    }
    show(
      isAllowedTransition(action, current)
        ? { kind: 'confirm', notice: after }
        : { kind: 'notAvailable', status: current },
    );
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
        await change.mutateAsync({ kind: 'status', id: customer.id, status: target });
      } catch (error) {
        if (!isMounted()) return;
        const failure = customerFailureOf(error);
        switch (failure.kind) {
          case 'concurrent':
            await settleFromRecord('concurrent', failure.requestId);
            return;
          case 'unknown':
            show({ kind: 'unknown', requestId: failure.requestId });
            return;
          case 'invalidTransition': {
            // Explained from the current status; nothing is offered to send (no-op).
            let current: CustomerStatus | null = null;
            try {
              current = (await recheck(customer.id)).status;
            } catch (recheckError) {
              if (!(recheckError instanceof ApiError)) {
                reportUnexpectedError('query', recheckError);
              }
            }
            if (!isMounted()) return;
            if (current !== null) setStatus(current);
            show({ kind: 'notAvailable', status: current });
            return;
          }
          case 'openAccounts':
            // The open accounts are requested only with accounts.view (CUS-D5).
            show({ kind: 'blocked' });
            return;
          case 'fields':
            show({ kind: 'refused', failure: failure.failure, retry: false });
            return;
          case 'refused':
            show({ kind: 'refused', failure: failure.failure, retry: failure.retry });
            return;
        }
      }
      if (isMounted()) finish(copy.toast, 'success');
    });

  const check = () =>
    run('checking', () =>
      settleFromRecord('checked', view.kind === 'unknown' ? view.requestId : undefined),
    );

  const sending = busy === 'sending';
  const working = busy !== null;
  const offersConfirm = view.kind === 'confirm' || (view.kind === 'refused' && view.retry);
  const offersCheck = view.kind === 'unknown' || view.kind === 'checkFailed';
  const title =
    view.kind === 'notAvailable'
      ? 'This status change is not available'
      : view.kind === 'blocked'
        ? 'Deactivation is blocked'
        : copy.title;
  const description = offersConfirm || offersCheck ? copy.description : undefined;

  let body: ReactNode;
  let blockedDetail: ReactNode = null;
  switch (view.kind) {
    case 'notAvailable':
      body = (
        <Alert
          tone="warning"
          role="alert"
          title={
            view.status === null
              ? 'The status has changed'
              : `Current status: ${STATUS_LABEL[view.status]}`
          }
        >
          <p>{notAvailableText(view.status, target)}</p>
        </Alert>
      );
      break;
    case 'blocked':
      body = (
        <OutcomeNotice tone="warning" title="This customer has open accounts">
          <p>
            Every account must be closed before deactivation. A frozen account must be unfrozen,
            emptied, and then closed.
          </p>
        </OutcomeNotice>
      );
      // `blocked-open-accounts` lists them; `blocked-no-account-access` shows no account data.
      blockedDetail = canViewAccounts ? (
        <OpenAccountsList customerId={customer.id} />
      ) : (
        <p>Your role cannot view accounts. Ask a colleague with access to close them.</p>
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
          title="The customer could not be checked"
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
      body =
        view.notice === 'concurrent' ? (
          <OutcomeNotice tone="warning" title="Another change happened at the same time">
            <p>
              Nothing was saved. The customer was loaded again; review the status, then try again.
            </p>
          </OutcomeNotice>
        ) : view.notice === 'checked' ? (
          <OutcomeNotice tone="info" title="Checked: no change is visible on the record">
            <p>
              The customer was loaded again and does not show this change. Review it before sending
              again.
            </p>
          </OutcomeNotice>
        ) : null;
      break;
  }

  const confirmLabel =
    view.kind === 'confirm' && view.notice === 'checked'
      ? 'Send again'
      : view.kind === 'confirm' && view.notice === 'concurrent'
        ? 'Try again'
        : copy.confirmLabel;

  const subject = <SubjectSummary {...customerSubject(customer, status)} />;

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
        {...(description ? {} : { 'aria-describedby': consequencesId })}
      >
        <AlertDialogHeader title={title} description={description} showClose={!working} />
        <DialogBody>
          {/* The blocked view leads with the customer (CUS-D5 reference); others with the notice. */}
          {view.kind === 'blocked' ? subject : null}
          <div ref={statusRef} tabIndex={-1} className="space-y-4 focus:outline-none">
            {body}
          </div>
          {blockedDetail}
          {view.kind === 'blocked' ? null : subject}
          <div id={consequencesId}>{offersConfirm ? <p>{copy.consequence}</p> : null}</div>
        </DialogBody>
        <DialogFooter>
          <Button disabled={working} onClick={close}>
            {offersConfirm ? 'Cancel' : 'Close'}
          </Button>
          {view.kind === 'blocked' && canViewAccounts ? (
            <Button variant="primary" asChild>
              <Link
                to={customerAccountsPath(customer.id)}
                onClick={() => {
                  onOpenChange(false);
                }}
              >
                View accounts
              </Link>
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

import {
  CheckCheck,
  CircleAlert,
  CircleCheck,
  History,
  RefreshCw,
  ShieldCheck,
  TriangleAlert,
} from 'lucide-react';
import { type ReactNode, type RefObject, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import { ReviewSummary } from '@/components/data-display/ReviewSummary';
import { ConfirmDialog } from '@/components/dialogs/ConfirmDialog';
import { EmptyState } from '@/components/feedback/EmptyState';
import { ErrorState } from '@/components/feedback/ErrorState';
import { LoadingSkeleton } from '@/components/feedback/LoadingSkeleton';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { TextLink } from '@/components/ui/link';
import { useApiClient } from '@/features/auth/session-context';
import { PageHeader } from '@/layouts/PageHeader';
import { ApiError } from '@/lib/api-error';
import { formatDateTime } from '@/lib/dates';
import { formatMoney } from '@/lib/money';
import { useCan } from '@/lib/permissions';
import { useQueryClient } from '@tanstack/react-query';
import {
  cancelById,
  type CancelOutcome,
  executeById,
  type RecoveryOutcome,
} from './financial-flow';
import { type Notice, refusalNotice } from './financial-messages';
import { CURRENCY_LABEL, operationItems } from './operation-summary';
import {
  refreshAfterFinancial,
  TRANSACTIONS_PATH,
  transactionPath,
  usePendingOperation,
} from './transaction-api';
import {
  type FinalRejectionCode,
  isPendingOperation,
  OPERATION_LABEL,
  OPERATION_NOUN,
  OPERATION_PERMISSION,
  type PendingOperation,
  REJECTION_TEXT,
  type TransactionType,
} from './transaction-model';

/** OI-24: after two minutes the guidance escalates; nothing else changes. */
const OVERDUE_MS = 2 * 60 * 1000;

type Result =
  | {
      kind: 'executed';
      operation: TransactionType;
      transaction: { id: string; transactionNumber: string };
      /** True with `Idempotent-Replayed`: it had been completed before this retry. */
      replayed: boolean;
    }
  | {
      kind: 'cancel-too-late';
      operation: TransactionType;
      transaction: { id: string; transactionNumber: string } | undefined;
    }
  | { kind: 'cancelled'; operation: TransactionType }
  | { kind: 'rejected'; operation: TransactionType; code: FinalRejectionCode }
  | { kind: 'gone' };

/**
 * TXN-03 at /transactions/unresolved (design delta §3). Authentication only: the page
 * lists the employee's own pending operation from the server (API-52). Retry (API-53)
 * and Cancel (API-54) each need an explicit confirmation (FD-04); a retry needs the
 * operation's permission, a cancellation does not (FD-03).
 */
export function RecoveryPage() {
  const api = useApiClient();
  const queryClient = useQueryClient();
  const can = useCan();
  const pending = usePendingOperation();
  const [result, setResult] = useState<Result | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [forbidden, setForbidden] = useState(false);
  const [confirming, setConfirming] = useState<'retry' | 'cancel' | null>(null);
  const [lastAttempt, setLastAttempt] = useState<number | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const headingRef = useRef<HTMLHeadingElement>(null);
  const noticeRef = useRef<HTMLDivElement>(null);
  // Where a confirmation returns focus when it closes: the notice it produced, or else
  // its opener; once the page shows a result, the opener is gone and the result heading
  // is the fallback (delta §7).
  const noticeTarget = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setNow(Date.now());
    }, 15_000);
    return () => {
      window.clearInterval(timer);
    };
  }, []);

  // After a retry or a cancel, focus moves to what the server answered (delta §7).
  useEffect(() => {
    if (result) headingRef.current?.focus();
  }, [result]);
  useEffect(() => {
    if (notice) noticeRef.current?.focus();
  }, [notice]);

  const operation = pending.data;
  const open = isPendingOperation(operation) ? operation : null;

  const showNotice = (next: Notice) => {
    noticeTarget.current = noticeRef.current;
    setNotice(next);
  };

  const settleRetry = (outcome: RecoveryOutcome, subject: PendingOperation) => {
    setLastAttempt(Date.now());
    switch (outcome.kind) {
      case 'executed':
        setResult({
          kind: 'executed',
          operation: subject.operation,
          transaction: outcome.transaction,
          replayed: outcome.replayed,
        });
        return;
      case 'rejected':
        setResult({ kind: 'rejected', operation: subject.operation, code: outcome.code });
        return;
      case 'cancelled':
        setResult({ kind: 'cancelled', operation: subject.operation });
        return;
      case 'gone':
        setResult({ kind: 'gone' });
        return;
      case 'forbidden':
        setForbidden(true);
        showNotice(refusalNotice(outcome.error, OPERATION_NOUN[subject.operation]));
        return;
      case 'unknown':
        showNotice(refusalNotice(outcome.error, OPERATION_NOUN[subject.operation]));
        return;
      case 'refused':
        showNotice(refusalNotice(outcome.error, OPERATION_NOUN[subject.operation]));
        return;
    }
  };

  const settleCancel = (outcome: CancelOutcome, subject: PendingOperation) => {
    switch (outcome.kind) {
      case 'cancelled':
        setResult({ kind: 'cancelled', operation: subject.operation });
        return;
      case 'executed':
        setResult({
          kind: 'cancel-too-late',
          operation: subject.operation,
          transaction: outcome.transaction,
        });
        return;
      case 'rejected':
        setResult({ kind: 'rejected', operation: subject.operation, code: outcome.code });
        return;
      case 'gone':
        setResult({ kind: 'gone' });
        return;
      case 'unconfirmed':
        showNotice({
          tone: 'warning',
          title: 'Cancellation not confirmed',
          text: `The ${OPERATION_NOUN[subject.operation]} is still pending; try again.`,
          requestId: outcome.error?.requestId,
        });
        return;
    }
  };

  const retry = async (subject: PendingOperation) => {
    noticeTarget.current = null;
    setNotice(null);
    settleRetry(await executeById(api, subject.id), subject);
    void refreshAfterFinancial(queryClient);
    return undefined;
  };

  const cancel = async (subject: PendingOperation) => {
    noticeTarget.current = null;
    setNotice(null);
    settleCancel(await cancelById(api, subject.id), subject);
    void refreshAfterFinancial(queryClient);
    return undefined;
  };

  if (result) return <ResultView result={result} headingRef={headingRef} />;

  if (pending.isPending) {
    return (
      <>
        <PageHeader title="Unresolved operation" subtitle="Visible only to you." />
        <LoadingSkeleton shape="details" count={4} />
      </>
    );
  }

  if (pending.isError && operation === undefined) {
    return (
      <>
        <PageHeader title="Unresolved operation" subtitle="Visible only to you." />
        <ErrorState
          title="The operation could not be loaded"
          description="It is not known whether an operation is waiting. Try again."
          requestId={pending.error instanceof ApiError ? pending.error.requestId : undefined}
          retrying={pending.isFetching}
          onRetry={() => void pending.refetch()}
        />
      </>
    );
  }

  if (!open) {
    return (
      <>
        <PageHeader title="Unresolved operation" subtitle="Visible only to you." />
        <Card>
          <EmptyState
            icon={CheckCheck}
            title="Nothing to resolve"
            description="You have no operation without a confirmed outcome."
            headingLevel={2}
          />
        </Card>
      </>
    );
  }

  const kind = open.operation;
  const noun = OPERATION_NOUN[kind];
  const amount = formatMoney(open.amountMinor);
  const canRetry = can(OPERATION_PERMISSION[kind]) && !forbidden;
  const canViewHistory = can('transactions.view');
  const since = lastAttempt ?? Date.parse(open.createdAt);
  const overdue = now - since > OVERDUE_MS;

  return (
    <>
      <PageHeader
        title={`Unresolved ${noun}`}
        badges={
          <Badge tone="warning" icon={TriangleAlert}>
            Outcome unknown
          </Badge>
        }
        subtitle={`Registered ${formatDateTime(open.createdAt)}. Visible only to you.`}
      />
      <div className="flex flex-col gap-4">
        <Alert tone="warning" title={`Do not enter this ${noun} again`}>
          <p>It may already have been completed.</p>
        </Alert>
        {overdue ? (
          <Alert tone="warning" title="Still unresolved after 2 minutes">
            <p>
              Neither the wait nor a missing record shows whether money moved. Keep this request.
              Retry safely, cancel it, or ask a supervisor for help.
            </p>
          </Alert>
        ) : null}
        {notice ? (
          <div ref={noticeRef} tabIndex={-1} className="focus:outline-none">
            <Alert
              tone={notice.tone}
              role={
                notice.tone === 'danger' || notice.title.startsWith('Cancellation')
                  ? 'alert'
                  : 'status'
              }
              title={notice.title}
            >
              <p>{notice.text}</p>
              {notice.requestId ? <p className="text-sm">Request ID {notice.requestId}</p> : null}
            </Alert>
          </div>
        ) : null}
        <Card title="The request">
          <ReviewSummary
            amountLabel={`${OPERATION_LABEL[kind]} amount`}
            amountMinor={open.amountMinor}
            currencyLabel={CURRENCY_LABEL}
            items={operationItems(
              kind,
              {
                source: open.source
                  ? { id: open.source.id, accountNumber: open.source.accountNumber }
                  : undefined,
                destination: open.destination
                  ? { id: open.destination.id, accountNumber: open.destination.accountNumber }
                  : undefined,
              },
              open.description,
            )}
          />
        </Card>
        <Card title="Resolve it">
          <div className="flex flex-col gap-3">
            <ol className="list-decimal space-y-2 pl-5">
              {canRetry ? (
                <li>
                  <strong>Retry safely</strong> with the same request. If it was not completed, this
                  performs it now; if it was, you receive the original result. It is never performed
                  twice.
                </li>
              ) : (
                <li>
                  Your role no longer includes this operation, so it cannot be retried. You can
                  cancel it.
                </li>
              )}
              <li>
                <strong>Cancel the operation</strong> if it should not happen. If it was not
                performed, it never will be. If it was already performed, cancelling does not
                reverse it.
              </li>
              {canViewHistory ? (
                <li>
                  <TextLink to={TRANSACTIONS_PATH}>
                    <History aria-hidden="true" className="inline size-4" /> Check transaction
                    history
                  </TextLink>{' '}
                  if it helps the customer. It cannot settle this request: a record that looks the
                  same may belong to another operation, and a missing record proves nothing.
                </li>
              ) : (
                <li>Your role cannot view transaction history.</li>
              )}
            </ol>
            <p>
              It stays here until a retry returns its result, the server rejects it, or you cancel
              it. It cannot be marked as completed by hand.
            </p>
            <div className="flex flex-wrap justify-end gap-2">
              <Button
                onClick={() => {
                  setConfirming('cancel');
                }}
              >
                Cancel operation
              </Button>
              {canRetry ? (
                <Button
                  variant="primary"
                  onClick={() => {
                    setConfirming('retry');
                  }}
                >
                  <RefreshCw aria-hidden="true" />
                  Retry safely
                </Button>
              ) : null}
            </div>
          </div>
        </Card>
      </div>
      <ConfirmDialog
        open={confirming === 'retry'}
        onOpenChange={(next) => {
          if (!next) setConfirming(null);
        }}
        title={`Retry the ${noun} of ${amount} now?`}
        confirmLabel={`Retry ${noun} ${amount}`}
        cancelLabel="Not now"
        progressText="Retrying…"
        dismissOnOutsideClick={false}
        returnFocusRef={noticeTarget}
        fallbackFocusRef={headingRef}
        onConfirm={() => retry(open)}
      >
        <p>
          If it was not completed, this performs it now. If it was completed, you receive the
          original result. It is never performed twice.
        </p>
      </ConfirmDialog>
      <ConfirmDialog
        open={confirming === 'cancel'}
        onOpenChange={(next) => {
          if (!next) setConfirming(null);
        }}
        title={`Cancel the ${noun} of ${amount}?`}
        confirmLabel={`Cancel ${noun} ${amount}`}
        cancelLabel="Keep it pending"
        destructive
        progressText="Cancelling…"
        dismissOnOutsideClick={false}
        returnFocusRef={noticeTarget}
        fallbackFocusRef={headingRef}
        onConfirm={() => cancel(open)}
      >
        <p>
          If it was not performed, it never will be. If it was already performed, cancelling does
          not reverse it; you will see the transaction.
        </p>
      </ConfirmDialog>
    </>
  );
}

function ResultView({
  result,
  headingRef,
}: {
  result: Result;
  headingRef: RefObject<HTMLHeadingElement | null>;
}) {
  const can = useCan();
  const view = (transaction: { id: string; transactionNumber: string } | undefined): ReactNode =>
    transaction && can('transactions.view') ? (
      <Button variant="primary" asChild>
        <Link to={transactionPath(transaction.id)}>View transaction</Link>
      </Button>
    ) : null;

  if (result.kind === 'gone') {
    return (
      <>
        <PageHeader title="Unresolved operation" subtitle="Visible only to you." />
        <Card>
          <EmptyState
            icon={CheckCheck}
            title="Nothing to resolve"
            description="This operation was resolved elsewhere."
            headingLevel={2}
            headingRef={headingRef}
            announce
          />
        </Card>
      </>
    );
  }

  const noun = OPERATION_NOUN[result.operation];
  const label = OPERATION_LABEL[result.operation];
  let content: ReactNode;
  switch (result.kind) {
    case 'executed':
      content = (
        <EmptyState
          icon={CircleCheck}
          title={
            result.replayed ? `The ${noun} had been completed` : `The retry performed the ${noun}`
          }
          description={
            result.replayed
              ? `The server returned the original transaction ${result.transaction.transactionNumber}. It was performed once.`
              : `The first attempt had not been performed. Transaction ${result.transaction.transactionNumber} was performed once, by this retry.`
          }
          headingLevel={2}
          headingRef={headingRef}
          announce
          actions={view(result.transaction)}
        />
      );
      break;
    case 'cancel-too-late':
      content = (
        <EmptyState
          icon={CircleCheck}
          title={`This ${noun} had already been performed`}
          description={`Cancelling does not reverse it.${
            result.transaction ? ` Transaction ${result.transaction.transactionNumber}.` : ''
          }`}
          headingLevel={2}
          headingRef={headingRef}
          announce
          actions={view(result.transaction)}
        />
      );
      break;
    case 'cancelled':
      content = (
        <EmptyState
          icon={ShieldCheck}
          title={`${label} cancelled`}
          description="It will never be performed. No money moved."
          headingLevel={2}
          headingRef={headingRef}
          announce
        />
      );
      break;
    case 'rejected':
      content = (
        <div className="flex flex-col gap-4">
          <h2 ref={headingRef} tabIndex={-1} className="text-lg font-semibold focus:outline-none">
            {`${label} not performed`}
          </h2>
          <Alert tone="danger" role="alert" title={REJECTION_TEXT[result.code].title}>
            <p>{REJECTION_TEXT[result.code].text} No money moved. The operation is closed.</p>
            <p className="text-sm">
              Error code <span className="font-mono">{result.code}</span>
            </p>
          </Alert>
        </div>
      );
      break;
  }

  return (
    <>
      <PageHeader
        title={`Resolved ${noun}`}
        badges={
          <Badge
            tone={result.kind === 'rejected' ? 'danger' : 'success'}
            icon={result.kind === 'rejected' ? CircleAlert : CircleCheck}
          >
            Resolved
          </Badge>
        }
        subtitle="Visible only to you."
      />
      <Card>{content}</Card>
    </>
  );
}

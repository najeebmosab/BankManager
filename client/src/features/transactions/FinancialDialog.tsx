import { History, RefreshCw } from 'lucide-react';
import { type ReactNode, useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import { z } from 'zod';
import { CopyableValue } from '@/components/data-display/CopyableValue';
import { DescriptionList } from '@/components/data-display/DescriptionList';
import { ReviewSummary } from '@/components/data-display/ReviewSummary';
import { Steps } from '@/components/data-display/Steps';
import { ConfirmDialog } from '@/components/dialogs/ConfirmDialog';
import { DiscardChangesDialog } from '@/components/dialogs/DiscardChangesDialog';
import { LoadingSkeleton } from '@/components/feedback/LoadingSkeleton';
import { SuccessMark } from '@/components/feedback/SuccessMark';
import { Form } from '@/components/forms/Form';
import { FormMessages } from '@/components/forms/FormMessages';
import { FormSubmitButton } from '@/components/forms/FormSubmitButton';
import { MoneyField } from '@/components/forms/MoneyField';
import { amountSchema } from '@/components/forms/money-schema';
import { TextAreaField } from '@/components/forms/TextAreaField';
import { UnsavedChangesGuard } from '@/components/forms/UnsavedChangesGuard';
import { useFormSubmission } from '@/components/forms/use-form-submission';
import { useZodForm } from '@/components/forms/use-zod-form';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader } from '@/components/ui/dialog';
import { DialogBody, DialogFooter } from '@/components/ui/dialog-layout';
import { TextLink } from '@/components/ui/link';
import { LiveRegion } from '@/components/ui/live-region';
import type { Account } from '@/features/accounts/account-model';
import { useApiClient } from '@/features/auth/session-context';
import { fullName } from '@/features/customers/customer-model';
import { reportUnexpectedError } from '@/lib/error-reporting';
import { formatDateTime } from '@/lib/dates';
import { formatMoney } from '@/lib/money';
import { useCan } from '@/lib/permissions';
import { useQueryClient } from '@tanstack/react-query';
import { AccountPicker } from './AccountPicker';
import {
  cancelByKey,
  type CancelOutcome,
  type ExecutionOutcome,
  executeByKey,
  newIdempotencyKey,
  register,
  registerAndExecute,
  type RegistrationOutcome,
  type SendOutcome,
} from './financial-flow';
import {
  type AccountSide,
  CURRENCY_LABEL,
  operationItems,
  operationPhrase,
} from './operation-summary';
import {
  refreshAfterFinancial,
  RECOVERY_PATH,
  TRANSACTIONS_PATH,
  transactionPath,
  usePendingOperation,
} from './transaction-api';
import {
  type FinalRejectionCode,
  type FinancialRequest,
  isPendingOperation,
  OPERATION_LABEL,
  OPERATION_NOUN,
  OPERATION_VERB,
  type PendingOperation,
  REJECTION_TEXT,
  type Transaction,
  type TransactionType,
} from './transaction-model';
import { type Notice, refusalNotice, registrationRefusal } from './financial-messages';

const DESCRIPTION_MAX = 200;
const STEP_LABELS = ['Details', 'Review', 'Result'] as const;

function detailsSchema(kind: TransactionType) {
  return z
    .object({
      source: z.string(),
      destination: z.string(),
      amount: amountSchema,
      description: z
        .string()
        .trim()
        .min(1, 'Enter a description.')
        .max(DESCRIPTION_MAX, `Use at most ${String(DESCRIPTION_MAX)} characters.`),
    })
    .superRefine((values, context) => {
      if (kind !== 'deposit' && values.source === '') {
        context.addIssue({ code: 'custom', path: ['source'], message: 'Choose a source account.' });
      }
      if (kind !== 'withdrawal' && values.destination === '') {
        context.addIssue({
          code: 'custom',
          path: ['destination'],
          message: 'Choose a destination account.',
        });
      }
      if (kind === 'transfer' && values.source !== '' && values.source === values.destination) {
        context.addIssue({
          code: 'custom',
          path: ['destination'],
          message: 'Choose a different account from the source.',
        });
      }
    });
}

type DetailsInput = z.input<ReturnType<typeof detailsSchema>>;
type DetailsValues = z.output<ReturnType<typeof detailsSchema>>;

function requestOf(kind: TransactionType, values: DetailsValues): FinancialRequest {
  const common = { amountMinor: values.amount, description: values.description };
  switch (kind) {
    case 'deposit':
      return { operation: 'deposit', destinationAccountId: values.destination, ...common };
    case 'withdrawal':
      return { operation: 'withdrawal', sourceAccountId: values.source, ...common };
    case 'transfer':
      return {
        operation: 'transfer',
        sourceAccountId: values.source,
        destinationAccountId: values.destination,
        ...common,
      };
  }
}

/** The request in flight: its key lives in this component's memory only (delta §2). */
interface Sent {
  request: FinancialRequest;
  key: string;
}

/**
 * Every answer a step of this dialog can receive. An already-executed registration is
 * turned into its replayed execution before it reaches a step (G2-05).
 */
type Outcome =
  SendOutcome | ExecutionOutcome | Exclude<RegistrationOutcome, { kind: 'already-executed' }>;

type Step =
  /** Decided by the API-52 answer read after opening (see `openingStep`). */
  | { kind: 'opening' }
  | { kind: 'checking' }
  | { kind: 'check-failed' }
  | { kind: 'blocked'; pending: PendingOperation | null }
  | { kind: 'details'; refusal: Notice | null }
  | { kind: 'review'; request: FinancialRequest }
  | { kind: 'sending'; sent: Sent; label: string }
  | { kind: 'success'; transaction: Transaction; replayed: boolean; byRetry: boolean }
  | { kind: 'rejected'; code: FinalRejectionCode; requestId?: string | undefined }
  | { kind: 'cancelled'; byKey: boolean }
  | { kind: 'cancel-too-late'; transaction: { id: string; transactionNumber: string } | undefined }
  | { kind: 'unknown'; sent: Sent; notice: Notice | null }
  | { kind: 'registration-unknown'; sent: Sent; notice: Notice | null }
  /** Registered by an explicit retry and not performed: execution needs a confirmation (R8). */
  | { kind: 'registered'; sent: Sent; notice: Notice | null };

export interface FinancialDialogProps {
  kind: TransactionType;
  onOpenChange: (open: boolean) => void;
  /** The account the dialog was opened from (account page); preselected only if active. */
  account?: Account | undefined;
}

/**
 * TXN-D1 to D3 under ADR-014 B+ (design delta 0.2.0 + B+). Details → Review → Result.
 * Confirm registers the reviewed request (API-51) and executes it only when that answer
 * arrived and the record is pending (R8). Nothing is stored in the browser; an unknown
 * outcome stays on the server and in the shell warning.
 */
export function FinancialDialog({ kind, onOpenChange, account }: FinancialDialogProps) {
  const api = useApiClient();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const can = useCan();
  const noun = OPERATION_NOUN[kind];
  const label = OPERATION_LABEL[kind];
  const contextSide = kind === 'deposit' ? 'destination' : 'source';
  const preset = account?.status === 'active' ? account.id : '';

  // Every account a picker listed, so that the review and receipt can name what was chosen.
  const [seen, setSeen] = useState<ReadonlyMap<string, Account>>(
    () => new Map(account ? [[account.id, account]] : []),
  );
  const remember = useCallback((accounts: readonly Account[]) => {
    setSeen((known) => {
      if (accounts.every((listed) => known.get(listed.id) === listed)) return known;
      const next = new Map(known);
      for (const listed of accounts) next.set(listed.id, listed);
      return next;
    });
  }, []);

  const form = useZodForm(detailsSchema(kind), {
    defaultValues: {
      source: contextSide === 'source' ? preset : '',
      destination: contextSide === 'destination' ? preset : '',
      amount: '',
      description: '',
    },
  });
  const { isDirty } = form.formState;
  const [chosen, setStep] = useState<Step>({ kind: 'opening' });
  const [confirmingCancel, setConfirmingCancel] = useState(false);
  const [confirmingDiscard, setConfirmingDiscard] = useState(false);
  // A ref, so that a second activation is refused before React re-renders.
  const busy = useRef(false);
  const mounted = useRef(true);
  const contentRef = useRef<HTMLDivElement>(null);
  const firstStep = useRef(true);

  /**
   * API-52, read again when the dialog opens: an operation that is pending blocks a new
   * one (FD-02). Until an answer arrives after opening, nothing can be entered.
   */
  const pendingCheck = usePendingOperation();
  // Only an answer received after this moment counts as the check of this opening.
  const [checkSince, setCheckSince] = useState(() => Date.now());
  const checkAgain = () => {
    setCheckSince(Date.now());
    setStep({ kind: 'opening' });
    void pendingCheck.refetch();
  };

  const step: Exclude<Step, { kind: 'opening' }> =
    chosen.kind === 'opening' ? openingStep(pendingCheck, checkSince) : chosen;

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  // Each new step is announced from its title; the first one uses the dialog's own focus.
  useEffect(() => {
    if (firstStep.current) {
      firstStep.current = false;
      return;
    }
    const content = contentRef.current;
    // Details starts at the first field (the account search); every other step at its
    // title, so that Enter cannot confirm by accident (TXN-D interaction).
    const target =
      step.kind === 'details'
        ? content?.querySelector<HTMLElement>('[data-dialog-body] input:not([type="hidden"])')
        : null;
    (target ?? content?.querySelector<HTMLElement>('[data-dialog-title]'))?.focus();
  }, [step.kind]);

  const submission = useFormSubmission({
    form,
    // Review validates and sends nothing.
    onSubmit: () => Promise.resolve(undefined),
    onSuccess: (values) => {
      setStep({ kind: 'review', request: requestOf(kind, values) });
    },
  });

  const show = (outcome: Outcome, sent: Sent, byRetry: boolean) => {
    switch (outcome.kind) {
      case 'executed':
        setStep({
          kind: 'success',
          transaction: outcome.transaction,
          replayed: outcome.replayed,
          byRetry,
        });
        return;
      case 'rejected':
        setStep({
          kind: 'rejected',
          code: outcome.code,
          requestId: 'requestId' in outcome ? outcome.requestId : undefined,
        });
        return;
      case 'cancelled':
        setStep({ kind: 'cancelled', byKey: false });
        return;
      case 'registered':
        setStep({ kind: 'registered', sent, notice: null });
        return;
      case 'unknown':
        setStep({
          kind: 'unknown',
          sent,
          notice: byRetry ? refusalNotice(outcome.error, noun) : null,
        });
        return;
      case 'refused':
        setStep({
          kind: 'unknown',
          sent,
          notice: refusalNotice(outcome.error, noun, { retry: byRetry }),
        });
        return;
      case 'not-registered': {
        const refusal = registrationRefusal(outcome.error);
        if (refusal.field) form.setError(refusal.field.name, { message: refusal.field.message });
        setStep({ kind: 'details', refusal: refusal.notice });
        return;
      }
      case 'blocked':
        setStep({ kind: 'blocked', pending: null });
        return;
      case 'registration-unknown':
        setStep({
          kind: 'registration-unknown',
          sent,
          notice: byRetry ? refusalNotice(outcome.error, noun, { registration: true }) : null,
        });
        return;
    }
  };

  /** One request at a time; the outcome is shown only if this dialog is still open. */
  const run = async (
    sent: Sent,
    progress: string,
    send: () => Promise<Outcome>,
    byRetry: boolean,
  ) => {
    if (busy.current) return;
    busy.current = true;
    setStep({ kind: 'sending', sent, label: progress });
    let outcome: Outcome;
    try {
      outcome = await send();
    } catch (error) {
      // The flow functions classify every answer; this is a defect, shown as unknown.
      reportUnexpectedError('mutation', error);
      outcome = { kind: 'unknown', error: undefined };
    }
    busy.current = false;
    void refreshAfterFinancial(queryClient);
    if (mounted.current) show(outcome, sent, byRetry);
  };

  const confirm = (request: FinancialRequest) => {
    // The key is created at confirmation, for this reviewed payload only (BR-IDM-01).
    const sent = { request, key: newIdempotencyKey() };
    void run(sent, `Sending ${noun}…`, () => registerAndExecute(api, sent.key, request), false);
  };

  /** Unknown execution: the same key and payload again, after the employee's click. */
  const retry = (sent: Sent) => {
    void run(sent, 'Retrying…', () => executeByKey(api, sent.key, sent.request), true);
  };

  /**
   * Lost registration: register again with the same key, and only that. A pending record
   * then waits for its own confirmation; an executed one only replays its result (R8).
   */
  const registerAgain = (sent: Sent) => {
    void run(
      sent,
      'Registering…',
      async () => {
        const outcome = await register(api, sent.key, sent.request, {
          afterUncertainRegistration: true,
        });
        return outcome.kind === 'already-executed'
          ? executeByKey(api, sent.key, sent.request)
          : outcome;
      },
      true,
    );
  };

  /** The registered request, performed after the employee confirmed it. */
  const perform = (sent: Sent) => {
    void run(sent, `Sending ${noun}…`, () => executeByKey(api, sent.key, sent.request), false);
  };

  const showCancel = (outcome: CancelOutcome, sent: Sent, byKey: boolean, from: Step['kind']) => {
    switch (outcome.kind) {
      case 'cancelled':
        setStep({ kind: 'cancelled', byKey });
        return;
      case 'executed':
        setStep({ kind: 'cancel-too-late', transaction: outcome.transaction });
        return;
      case 'rejected':
        setStep({ kind: 'rejected', code: outcome.code });
        return;
      case 'gone':
      case 'unconfirmed': {
        const notice: Notice = {
          tone: 'warning',
          title: 'Cancellation not confirmed',
          text: `The ${noun} is still unresolved. Try again.`,
          requestId: outcome.kind === 'unconfirmed' ? outcome.error?.requestId : undefined,
        };
        setStep(
          from === 'registration-unknown'
            ? { kind: 'registration-unknown', sent, notice }
            : from === 'registered'
              ? { kind: 'registered', sent, notice }
              : { kind: 'unknown', sent, notice },
        );
        return;
      }
    }
  };

  /** API-55 with the in-memory key: settles a lost registration or a pending record. */
  const cancel = async (sent: Sent, from: 'unknown' | 'registration-unknown' | 'registered') => {
    if (busy.current) return;
    busy.current = true;
    setStep({ kind: 'sending', sent, label: 'Cancelling…' });
    let outcome: CancelOutcome;
    try {
      outcome = await cancelByKey(api, sent.key);
    } catch (error) {
      reportUnexpectedError('mutation', error);
      outcome = { kind: 'unconfirmed', error: undefined };
    }
    busy.current = false;
    void refreshAfterFinancial(queryClient);
    if (mounted.current) showCancel(outcome, sent, from !== 'unknown', from);
  };

  const sending = step.kind === 'sending';
  // A lost registration is closed only by its own button, never by Escape or the close
  // control: closing loses the in-memory key that API-55 needs (delta §2).
  const closable = !sending && step.kind !== 'registration-unknown';
  const close = () => {
    if (busy.current || !closable) return;
    if (step.kind === 'details' && isDirty) setConfirmingDiscard(true);
    else onOpenChange(false);
  };
  const leaveTo = (to: string) => {
    onOpenChange(false);
    void navigate(to);
  };
  const startAgain = (keepEntry: boolean) => {
    if (!keepEntry) {
      form.reset({
        source: contextSide === 'source' ? preset : '',
        destination: contextSide === 'destination' ? preset : '',
        amount: '',
        description: '',
      });
    }
    checkAgain();
  };

  const side = (id: string | undefined, accountNumber?: string): AccountSide | undefined =>
    id === undefined || id === '' ? undefined : { id, accountNumber, account: seen.get(id) };
  const requestItems = (request: FinancialRequest) =>
    operationItems(
      request.operation,
      {
        source: request.operation === 'deposit' ? undefined : side(request.sourceAccountId),
        destination:
          request.operation === 'withdrawal' ? undefined : side(request.destinationAccountId),
      },
      request.description,
    );
  const review = (request: FinancialRequest) => (
    <ReviewSummary
      amountLabel={`${label} amount`}
      amountMinor={request.amountMinor}
      currencyLabel={CURRENCY_LABEL}
      items={requestItems(request)}
    />
  );
  const historyLink = can('transactions.view') ? (
    <TextLink
      to={TRANSACTIONS_PATH}
      onClick={() => {
        onOpenChange(false);
      }}
    >
      <History aria-hidden="true" className="inline size-4" /> Check transaction history
    </TextLink>
  ) : null;

  const view = render();

  function render(): {
    title: string;
    description?: string;
    alert?: boolean;
    body: ReactNode;
    footer: ReactNode;
  } {
    switch (step.kind) {
      case 'checking':
        return {
          title: `New ${noun}`,
          description: 'Checking for operations without a confirmed outcome…',
          body: <LoadingSkeleton shape="details" count={3} />,
          footer: <Button onClick={close}>Cancel</Button>,
        };
      case 'check-failed':
        return {
          title: `New ${noun}`,
          body: (
            <Alert tone="warning" live title="Could not check for unresolved operations">
              <p>Financial actions are paused until this check succeeds.</p>
            </Alert>
          ),
          footer: (
            <>
              <Button onClick={close}>Close</Button>
              <Button variant="primary" onClick={checkAgain}>
                <RefreshCw aria-hidden="true" />
                Try again
              </Button>
            </>
          ),
        };
      case 'blocked':
        return {
          title: 'Resolve the earlier operation first',
          description: 'Nothing new has been sent.',
          body: (
            <Alert tone="warning" live title="An operation has no confirmed outcome">
              <p>
                {step.pending
                  ? `${operationPhrase(step.pending.operation, step.pending.amountMinor)}. `
                  : ''}
                It may already have been completed, so a new operation cannot start until it is
                resolved. Do not enter it again.
              </p>
            </Alert>
          ),
          footer: (
            <>
              <Button onClick={close}>Close</Button>
              <Button
                variant="primary"
                onClick={() => {
                  leaveTo(RECOVERY_PATH);
                }}
              >
                Resolve it
              </Button>
            </>
          ),
        };
      case 'details':
        return {
          title: `New ${noun}`,
          description: 'Step 1 of 3. You will review everything before it is sent.',
          body: null,
          footer: null,
        };
      case 'review':
        return {
          title: `Review ${noun}`,
          description: 'Nothing has been sent yet. Check every value.',
          body: (
            <>
              <Steps labels={STEP_LABELS} current={1} />
              {review(step.request)}
            </>
          ),
          footer: (
            <>
              <Button
                onClick={() => {
                  setStep({ kind: 'details', refusal: null });
                }}
              >
                Back
              </Button>
              <Button
                variant="primary"
                onClick={() => {
                  confirm(step.request);
                }}
              >
                {`${OPERATION_VERB[kind]} ${formatMoney(step.request.amountMinor)}`}
              </Button>
            </>
          ),
        };
      case 'sending':
        return {
          title: step.label === 'Cancelling…' ? `Cancelling ${noun}…` : `Sending ${noun}…`,
          description: 'Keep this window open. Do not enter the operation again.',
          body: (
            <>
              <Steps labels={STEP_LABELS} current={1} />
              <Alert tone="info" title="Processing">
                <p>Waiting for the server to confirm the result.</p>
              </Alert>
              {review(step.sent.request)}
            </>
          ),
          footer: (
            <Button variant="primary" loading loadingText={step.label}>
              {step.label}
            </Button>
          ),
        };
      case 'success':
        return successView(step.transaction, step.replayed, step.byRetry);
      case 'cancel-too-late':
        return {
          title: `${label} completed`,
          body: (
            <>
              <Steps labels={STEP_LABELS} current={2} />
              <Alert tone="info" live title={`This ${noun} had already been performed`}>
                <p>Cancelling does not reverse it.</p>
              </Alert>
              {step.transaction ? (
                <p className="text-fg-muted">
                  Transaction{' '}
                  <CopyableValue
                    value={step.transaction.transactionNumber}
                    label="transaction number"
                  />
                </p>
              ) : null}
            </>
          ),
          footer: (
            <>
              {step.transaction && can('transactions.view') ? (
                <Button
                  onClick={() => {
                    leaveTo(transactionPath(step.transaction?.id ?? ''));
                  }}
                >
                  View transaction
                </Button>
              ) : null}
              <Button
                variant="primary"
                onClick={() => {
                  onOpenChange(false);
                }}
              >
                Done
              </Button>
            </>
          ),
        };
      case 'rejected': {
        const reason = REJECTION_TEXT[step.code];
        return {
          title: `${label} not performed`,
          description: 'The server rejected it. This operation is closed.',
          body: (
            <>
              <Steps labels={STEP_LABELS} current={2} />
              <Alert tone="danger" live title={reason.title}>
                <p>
                  {reason.text} No money moved. This operation is closed; you can start a new one.
                </p>
                <p className="text-sm">
                  Error code <span className="font-mono">{step.code}</span>
                  {step.requestId ? ` · Request ID ${step.requestId}` : ''}
                </p>
              </Alert>
            </>
          ),
          footer: (
            <>
              <Button
                onClick={() => {
                  onOpenChange(false);
                }}
              >
                Close
              </Button>
              <Button
                variant="primary"
                onClick={() => {
                  startAgain(true);
                }}
              >
                Start again
              </Button>
            </>
          ),
        };
      }
      case 'cancelled':
        return {
          title: `${label} cancelled`,
          body: (
            <Alert tone="info" live title="It will never be performed">
              <p>
                {step.byKey
                  ? 'This request was cancelled. It will never be performed. No money moved. You can enter it again.'
                  : 'This operation was cancelled and will never be performed. No money moved.'}
              </p>
            </Alert>
          ),
          footer: (
            <>
              <Button
                onClick={() => {
                  onOpenChange(false);
                }}
              >
                Close
              </Button>
              <Button
                variant="primary"
                onClick={() => {
                  startAgain(step.byKey);
                }}
              >
                {`New ${noun}`}
              </Button>
            </>
          ),
        };
      case 'unknown':
        return {
          title: 'Outcome not confirmed',
          description: `The ${noun} was sent, but no confirmation arrived. It may or may not have been completed.`,
          alert: true,
          body: (
            <>
              <Alert tone="warning" live title="Do not enter this operation again">
                <p>
                  Retrying here sends the same request, so it cannot be performed twice. If it was
                  not completed, retrying performs it now. The operation is kept on the server: you
                  can resolve it later from any page, or from another device after signing in.
                </p>
              </Alert>
              {noticeAlert(step.notice)}
              <ol className="list-decimal space-y-1 pl-5">
                <li>
                  <strong>Retry safely.</strong> If it already succeeded, you receive the original
                  result; if not, it is performed now, so be ready to complete it with the customer.
                </li>
                <li>
                  <strong>Cancel the operation</strong> if the customer no longer wants it. If it
                  was already performed, cancelling does not reverse it.
                </li>
                {historyLink ? (
                  <li>{historyLink} if it helps the customer. It cannot settle this request.</li>
                ) : null}
              </ol>
              {review(step.sent.request)}
            </>
          ),
          footer: (
            <>
              <Button
                onClick={() => {
                  onOpenChange(false);
                }}
              >
                Resolve later
              </Button>
              <Button
                onClick={() => {
                  setConfirmingCancel(true);
                }}
              >
                Cancel operation
              </Button>
              <Button
                variant="primary"
                onClick={() => {
                  retry(step.sent);
                }}
              >
                <RefreshCw aria-hidden="true" />
                {`Retry ${noun} ${formatMoney(step.sent.request.amountMinor)}`}
              </Button>
            </>
          ),
        };
      case 'registered':
        return {
          title: `Confirm the ${noun}`,
          description: `This ${noun} of ${formatMoney(step.sent.request.amountMinor)} is registered and has not been performed.`,
          body: (
            <>
              <Alert tone="info" live title="Registered, not performed">
                <p>
                  The server registered this request. Confirm to perform it now, or cancel it so
                  that it never runs. It is never performed twice.
                </p>
              </Alert>
              {noticeAlert(step.notice)}
              {review(step.sent.request)}
            </>
          ),
          footer: (
            <>
              <Button
                onClick={() => {
                  onOpenChange(false);
                }}
              >
                Resolve later
              </Button>
              <Button onClick={() => void cancel(step.sent, 'registered')}>
                Cancel this request
              </Button>
              <Button
                variant="primary"
                onClick={() => {
                  perform(step.sent);
                }}
              >
                {`${OPERATION_VERB[kind]} ${formatMoney(step.sent.request.amountMinor)}`}
              </Button>
            </>
          ),
        };
      case 'registration-unknown':
        return {
          title: 'Registration not confirmed',
          description: `This ${noun} of ${formatMoney(step.sent.request.amountMinor)} has not been performed. We could not confirm whether the server registered it.`,
          alert: true,
          body: (
            <>
              <Alert tone="warning" live title="Do not enter this operation again yet">
                <p>
                  Cancel this request to make sure it never runs, or retry its registration. A retry
                  performs nothing: if the request is registered, you confirm it again before it is
                  performed. It is never performed twice.
                </p>
              </Alert>
              {noticeAlert(step.notice)}
              <Alert tone="warning" title="If you close without resolving">
                <p>
                  If this request reaches the server later, it will appear under “Resolve it”. It
                  will never run without your confirmation.
                </p>
              </Alert>
              {review(step.sent.request)}
            </>
          ),
          footer: (
            <>
              <Button
                onClick={() => {
                  onOpenChange(false);
                }}
              >
                Close without resolving
              </Button>
              <Button
                onClick={() => {
                  registerAgain(step.sent);
                }}
              >
                <RefreshCw aria-hidden="true" />
                Retry registration
              </Button>
              <Button
                variant="primary"
                onClick={() => void cancel(step.sent, 'registration-unknown')}
              >
                Cancel this request
              </Button>
            </>
          ),
        };
    }
  }

  function successView(transaction: Transaction, replayed: boolean, byRetry: boolean) {
    const sides = operationItems(
      transaction.type,
      {
        source: transaction.source
          ? side(transaction.source.id, transaction.source.accountNumber)
          : undefined,
        destination: transaction.destination
          ? side(transaction.destination.id, transaction.destination.accountNumber)
          : undefined,
      },
      transaction.description,
    );
    return {
      title: `${OPERATION_LABEL[transaction.type]} completed`,
      body: (
        <>
          <Steps labels={STEP_LABELS} current={2} />
          <div className="flex flex-col items-center gap-2 text-center" role="status">
            <SuccessMark />
            <p>
              <strong>
                {`${OPERATION_LABEL[transaction.type]} of ${formatMoney(transaction.amountMinor)} was recorded.`}
              </strong>
            </p>
            <p className="text-fg-muted">
              Transaction{' '}
              <CopyableValue value={transaction.transactionNumber} label="transaction number" />
            </p>
          </div>
          {replayed ? (
            <Alert tone="info" title="This is the original result">
              <p>
                The server had already completed this request. It was not performed a second time.
              </p>
            </Alert>
          ) : byRetry ? (
            <Alert tone="info" title="Performed by this retry">
              <p>
                The first attempt had not been recorded. This retry performed the operation, once.
              </p>
            </Alert>
          ) : null}
          <DescriptionList
            columns="single"
            items={[
              ...sides,
              { label: 'Amount', value: formatMoney(transaction.amountMinor) },
              { label: 'Performed by', value: fullName(transaction.performedBy) },
              { label: 'Date and time', value: formatDateTime(transaction.createdAt) },
            ]}
          />
        </>
      ),
      footer: (
        <>
          <Button
            onClick={() => {
              startAgain(false);
            }}
          >{`New ${OPERATION_NOUN[transaction.type]}`}</Button>
          {can('transactions.view') ? (
            <Button
              onClick={() => {
                leaveTo(transactionPath(transaction.id));
              }}
            >
              View transaction
            </Button>
          ) : null}
          <Button
            variant="primary"
            onClick={() => {
              onOpenChange(false);
            }}
          >
            Done
          </Button>
        </>
      ),
    };
  }

  const details = step.kind === 'details';
  const source = form.watch('source');
  const destination = form.watch('destination');

  return (
    <>
      <Dialog
        open
        onOpenChange={(next) => {
          if (!next) close();
        }}
      >
        <DialogContent
          ref={contentRef}
          size={kind === 'transfer' ? 'lg' : 'md'}
          busy={sending}
          // The review, the unknown outcome, and the receipt survive a stray click.
          dismissOnOutsideClick={step.kind === 'checking' || step.kind === 'blocked'}
          {...(view.alert ? { role: 'alertdialog' } : {})}
          {...(view.description ? {} : { 'aria-describedby': undefined })}
        >
          <DialogHeader title={view.title} description={view.description} showClose={closable} />
          {details ? (
            <Form
              submission={submission}
              hideMessages
              className="min-h-0 flex-1 gap-0 short:flex-none"
            >
              <DialogBody>
                <Steps labels={STEP_LABELS} current={0} />
                {step.refusal ? noticeAlert(step.refusal) : null}
                <FormMessages />
                <div
                  className={
                    kind === 'transfer'
                      ? 'grid gap-4 @[40rem]/dialog:grid-cols-2'
                      : 'flex flex-col gap-4'
                  }
                >
                  {kind === 'deposit' ? null : (
                    <AccountPicker<DetailsInput>
                      name="source"
                      label="Source account"
                      selected={seen.get(source)}
                      onSeen={remember}
                    />
                  )}
                  {kind === 'withdrawal' ? null : (
                    <AccountPicker<DetailsInput>
                      name="destination"
                      label="Destination account"
                      selected={seen.get(destination)}
                      onSeen={remember}
                    />
                  )}
                </div>
                <MoneyField<DetailsInput>
                  name="amount"
                  label="Amount"
                  hint="Between ₪0.01 and ₪1,000,000.00."
                />
                <TextAreaField<DetailsInput>
                  name="description"
                  label="Description"
                  rows={2}
                  maxLength={DESCRIPTION_MAX}
                  hint="1 to 200 characters. Do not include personal data."
                />
              </DialogBody>
              <DialogFooter>
                <Button onClick={close}>Cancel</Button>
                <FormSubmitButton>Review</FormSubmitButton>
              </DialogFooter>
            </Form>
          ) : (
            <>
              <DialogBody>{view.body}</DialogBody>
              <DialogFooter>{view.footer}</DialogFooter>
            </>
          )}
          <LiveRegion>{sending ? step.label : ''}</LiveRegion>
        </DialogContent>
      </Dialog>
      {/* A lost registration also guards navigation: leaving loses the key (G2-07). */}
      {sending || (details && isDirty) || step.kind === 'registration-unknown' ? (
        <UnsavedChangesGuard when busy={sending} />
      ) : null}
      <DiscardChangesDialog
        open={confirmingDiscard}
        onKeepEditing={() => {
          setConfirmingDiscard(false);
        }}
        onDiscard={() => {
          setConfirmingDiscard(false);
          onOpenChange(false);
        }}
      />
      <ConfirmDialog
        open={confirmingCancel && step.kind === 'unknown'}
        onOpenChange={(open) => {
          if (!open) setConfirmingCancel(false);
        }}
        title={
          step.kind === 'unknown'
            ? `Cancel the ${noun} of ${formatMoney(step.sent.request.amountMinor)}?`
            : `Cancel the ${noun}?`
        }
        confirmLabel={
          step.kind === 'unknown'
            ? `Cancel ${noun} ${formatMoney(step.sent.request.amountMinor)}`
            : `Cancel ${noun}`
        }
        cancelLabel="Keep it pending"
        destructive
        progressText="Cancelling…"
        onConfirm={() => {
          // Closed here: the dialog unmounts while cancelling, so its own close never
          // runs, and it would reopen over an unconfirmed answer (G2-01).
          setConfirmingCancel(false);
          if (step.kind === 'unknown') void cancel(step.sent, 'unknown');
          return Promise.resolve(undefined);
        }}
      >
        <p>
          If it was not performed, it never will be. If it was already performed, cancelling does
          not reverse it; you will see the transaction.
        </p>
      </ConfirmDialog>
    </>
  );
}

function noticeAlert(notice: Notice | null): ReactNode {
  if (!notice) return null;
  return (
    <Alert tone={notice.tone} live title={notice.title}>
      <p>{notice.text}</p>
      {notice.requestId ? <p className="text-sm">Request ID {notice.requestId}</p> : null}
    </Alert>
  );
}

/**
 * The first step, from an API-52 answer received after `since` (the opening, or the last
 * explicit check). Once such an answer arrived, a later failed refresh does not take the
 * entry away; the server enforces FD-02 at registration in any case.
 */
function openingStep(
  check: Pick<
    ReturnType<typeof usePendingOperation>,
    'data' | 'dataUpdatedAt' | 'errorUpdatedAt' | 'isFetching'
  >,
  since: number,
): Exclude<Step, { kind: 'opening' }> {
  if (check.dataUpdatedAt >= since && check.data !== undefined) {
    return isPendingOperation(check.data)
      ? { kind: 'blocked', pending: check.data }
      : { kind: 'details', refusal: null };
  }
  if (check.errorUpdatedAt >= since && !check.isFetching) return { kind: 'check-failed' };
  return { kind: 'checking' };
}

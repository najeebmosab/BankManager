import { RefreshCw } from 'lucide-react';
import { type ReactNode, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { UseFormReturn } from 'react-hook-form';
import { z } from 'zod';
import { SubjectSummary } from '@/components/data-display/SubjectSummary';
import { DiscardChangesDialog } from '@/components/dialogs/DiscardChangesDialog';
import { Form } from '@/components/forms/Form';
import { FormMessages } from '@/components/forms/FormMessages';
import { FormSubmitButton } from '@/components/forms/FormSubmitButton';
import { SearchInput } from '@/components/forms/SearchInput';
import { SelectField } from '@/components/forms/SelectField';
import type { SubmitFailure } from '@/components/forms/submit-failure';
import { UnsavedChangesGuard } from '@/components/forms/UnsavedChangesGuard';
import { useFormSubmission } from '@/components/forms/use-form-submission';
import { useZodForm } from '@/components/forms/use-zod-form';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader } from '@/components/ui/dialog';
import { DialogBody, DialogFooter } from '@/components/ui/dialog-layout';
import { TextLink } from '@/components/ui/link';
import { LiveRegion } from '@/components/ui/live-region';
import { StatusBadge } from '@/components/ui/status-badge';
import { refreshCustomers, useCustomerList } from '@/features/customers/customer-api';
import { type CustomerStatus, fullName } from '@/features/customers/customer-model';
import { OutcomeNotice } from '@/features/customers/OutcomeNotice';
import { useToast } from '@/hooks/use-toast';
import { ApiError } from '@/lib/api-error';
import { reportUnexpectedError } from '@/lib/error-reporting';
import { useCan } from '@/lib/permissions';
import { useQueryClient } from '@tanstack/react-query';
import { accountPath, useAccountChange, useReadCustomerAccounts } from './account-api';
import { accountFailureOf } from './account-failure';
import {
  type Account,
  type AccountAnswer,
  ACCOUNT_TYPE_LABEL,
  ACCOUNT_TYPES,
  isAccount,
} from './account-model';

/** The customer an account is opened for, when the dialog starts from a profile. */
export interface OpenAccountCustomer {
  id: string;
  customerNumber: string;
  firstName: string;
  lastName: string;
  status: CustomerStatus;
}

const openAccountSchema = z.object({
  customerId: z.string().min(1, 'Choose a customer.'),
  accountType: z
    .string()
    .min(1, 'Choose an account type.')
    .refine((value) => ACCOUNT_TYPES.some((type) => type === value), {
      message: 'Choose an account type.',
    }),
});

type OpenAccountInput = z.input<typeof openAccountSchema>;
type OpenAccountValues = z.output<typeof openAccountSchema>;

const TYPE_OPTIONS = ACCOUNT_TYPES.map((type) => ({
  value: type,
  label: ACCOUNT_TYPE_LABEL[type],
}));

/** Customers listed for selection: the first page, by last name (API-09). */
const PICKER_PAGE_SIZE = 20;

/**
 * An account opened this long before the request was sent is not shown as a possible
 * result of it. The margin covers a difference between this computer's clock and the
 * server's.
 */
const RECENT_MARGIN_MS = 5 * 60 * 1000;

/** The states after an answer that did not say whether the account was opened. */
type Outcome =
  | { kind: 'none' }
  /** CONCURRENT_MODIFICATION: nothing was saved; the same values may be sent again. */
  | { kind: 'concurrent' }
  /** Nothing may be sent before the customer's accounts are read again (D7-11). */
  | { kind: 'unknown'; requestId: string | undefined }
  | { kind: 'checkFailed'; requestId: string | undefined }
  /** Recent accounts of this type exist: they may be this request's result. */
  | { kind: 'found'; accounts: readonly Account[] }
  /** Checked: no such account yet, so sending again is offered. */
  | { kind: 'notFound' }
  /** Without `accounts.view` the result cannot be checked, so nothing is offered to send. */
  | { kind: 'uncheckable'; requestId: string | undefined }
  /** The fixed customer was refused (CUSTOMER_NOT_ACTIVE or CUSTOMER_NOT_FOUND). */
  | { kind: 'customerRefused'; notActive: boolean; requestId: string | undefined };

export interface OpenAccountDialogProps {
  onOpenChange: (open: boolean) => void;
  /** Fixed customer (ACC-D1 `preselected`); otherwise the dialog searches active customers. */
  customer?: OpenAccountCustomer | undefined;
  /** After 201 with the full Account, that is, to an actor holding `accounts.view`. */
  onOpened: (account: Account) => void;
}

/** ACC-D1. Needs `accounts.create` and `customers.view`; the server decides. */
export function OpenAccountDialog({ onOpenChange, customer, onOpened }: OpenAccountDialogProps) {
  const can = useCan();
  const canCheck = can('accounts.view', 'customers.view');
  const change = useAccountChange();
  const readCustomerAccounts = useReadCustomerAccounts();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const form = useZodForm(openAccountSchema, {
    defaultValues: { customerId: customer?.id ?? '', accountType: '' },
  });
  const { isDirty } = form.formState;
  const [outcome, setOutcome] = useState<Outcome>({ kind: 'none' });
  const [noticeCount, setNoticeCount] = useState(0);
  const [checking, setChecking] = useState(false);
  const [confirmingDiscard, setConfirmingDiscard] = useState(false);
  // A definite refusal that sending again cannot change (for example FORBIDDEN).
  const [definite, setDefinite] = useState(false);
  const opened = useRef<AccountAnswer | null>(null);
  const sent = useRef<{ values: OpenAccountValues; at: number } | null>(null);
  const leaving = useRef(false);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const show = (next: Outcome) => {
    setOutcome(next);
    setNoticeCount((count) => count + 1);
  };

  const submit = async (values: OpenAccountValues): Promise<SubmitFailure | undefined> => {
    const accountType = ACCOUNT_TYPES.find((type) => type === values.accountType);
    if (accountType === undefined) {
      return { fieldErrors: [{ field: 'accountType', message: 'Choose an account type.' }] };
    }
    sent.current = { values, at: Date.now() };
    setOutcome({ kind: 'none' });
    try {
      opened.current = await change.mutateAsync({
        kind: 'open',
        customerId: values.customerId,
        accountType,
      });
      return undefined;
    } catch (error) {
      // A thrown value that is not an API answer is a defect: reported, then treated as
      // an unknown outcome, since the request may have been sent (G3-CS-8).
      if (!(error instanceof ApiError)) reportUnexpectedError('mutation', error);
      const failure = accountFailureOf(error);
      const requestId = failure.kind === 'refused' ? undefined : failure.requestId;
      const withRequestId = requestId === undefined ? {} : { requestId };
      switch (failure.kind) {
        case 'unknown':
          show(
            canCheck
              ? { kind: 'unknown', requestId: failure.requestId }
              : { kind: 'uncheckable', requestId: failure.requestId },
          );
          // Hidden behind the notice; it only keeps the dialog open.
          return { title: 'We could not confirm whether the account was opened' };
        case 'concurrent':
          show({ kind: 'concurrent' });
          return {
            title: 'Another change happened at the same time',
            message:
              'Nothing was saved. Review the values, then try again. (CONCURRENT_MODIFICATION)',
            tone: 'warning',
            ...withRequestId,
          };
        case 'customerNotActive':
        case 'customerNotFound': {
          const notActive = failure.kind === 'customerNotActive';
          if (customer) {
            show({ kind: 'customerRefused', notActive, requestId: failure.requestId });
            return { title: 'No account was opened' };
          }
          // The list is read again: the customer leaves it, and another must be chosen.
          form.setValue('customerId', '');
          void refreshCustomers(queryClient);
          return notActive
            ? {
                title: 'This customer is not active',
                message:
                  'No account was opened. Accounts can be opened only for active customers. Choose another customer. (CUSTOMER_NOT_ACTIVE)',
                ...withRequestId,
              }
            : {
                title: 'Customer not found',
                message:
                  'No account was opened. Search for the customer again. (CUSTOMER_NOT_FOUND)',
                ...withRequestId,
              };
        }
        case 'refused':
          if (!failure.retry) setDefinite(true);
          return failure.failure;
        case 'invalidTransition':
        case 'balanceNotZero':
          return {
            title: 'The request could not be completed',
            message: 'The server refused the request. No account was opened.',
            ...withRequestId,
          };
      }
    }
  };

  const check = async () => {
    const attempt = sent.current;
    if (checking || attempt === null) return;
    setChecking(true);
    let next: Outcome;
    try {
      const accounts = await readCustomerAccounts(attempt.values.customerId);
      const recent = accounts.filter(
        (account) =>
          account.accountType === attempt.values.accountType &&
          Date.parse(account.createdAt) >= attempt.at - RECENT_MARGIN_MS,
      );
      next = recent.length > 0 ? { kind: 'found', accounts: recent } : { kind: 'notFound' };
    } catch (error) {
      if (!(error instanceof ApiError)) reportUnexpectedError('query', error);
      next = {
        kind: 'checkFailed',
        requestId: error instanceof ApiError ? error.requestId : undefined,
      };
    }
    if (!mounted.current) return;
    setChecking(false);
    show(next);
  };

  const submission = useFormSubmission({
    form,
    onSubmit: submit,
    onSuccess: () => {
      onOpenChange(false);
      toast({ message: 'Account opened with a balance of ₪0.00', tone: 'success' });
      // Without accounts.view the new account could not be read: only the toast.
      const answer = opened.current;
      if (answer && isAccount(answer)) {
        leaving.current = true;
        onOpened(answer);
      }
    },
  });
  const { submitting } = submission;
  const busy = submitting || checking;

  const waitingForCheck = outcome.kind === 'unknown' || outcome.kind === 'checkFailed';
  const submitHidden =
    waitingForCheck ||
    outcome.kind === 'found' ||
    outcome.kind === 'uncheckable' ||
    outcome.kind === 'customerRefused' ||
    definite;
  // After an unknown outcome the values are sent unchanged, or not at all.
  const locked = outcome.kind !== 'none' && outcome.kind !== 'concurrent';
  const notice = noticeOf(outcome);
  // Only while the typed values may still be sent; after an unknown or refused outcome
  // closing discards nothing that could be sent (R7-F7).
  const confirmDiscard =
    isDirty &&
    !definite &&
    (outcome.kind === 'none' || outcome.kind === 'concurrent' || outcome.kind === 'notFound');
  // The notice stands in for the request alert of the form.
  const shown = notice ? { ...submission, failure: null } : submission;

  const noticeRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // The control that was used may be gone; the notice explains what happens next.
    if (noticeCount > 0) noticeRef.current?.focus();
  }, [noticeCount]);

  const requestClose = () => {
    if (submission.isBusy() || busy) return;
    if (confirmDiscard) setConfirmingDiscard(true);
    else onOpenChange(false);
  };

  return (
    <>
      <Dialog
        open
        onOpenChange={(next) => {
          if (!next) requestClose();
        }}
      >
        <DialogContent size="md" busy={busy} shouldRestoreFocus={() => !leaving.current}>
          <DialogHeader
            title="Open account"
            description="The account number is generated. It starts Active with ₪0.00 in ILS."
            showClose={!busy}
          />
          <Form submission={shown} hideMessages className="min-h-0 flex-1 gap-0 short:flex-none">
            <DialogBody>
              {notice ? (
                <div ref={noticeRef} tabIndex={-1} className="focus:outline-none">
                  {notice}
                </div>
              ) : null}
              <FormMessages />
              {customer ? (
                <SubjectSummary
                  title={<span className="wrap-anywhere">{fullName(customer)}</span>}
                  meta={<span className="tabular-nums">{customer.customerNumber}</span>}
                  status={<StatusBadge kind="customer" status={customer.status} />}
                />
              ) : (
                <CustomerPicker form={form} disabled={locked} />
              )}
              {outcome.kind === 'customerRefused' ? null : (
                <SelectField<OpenAccountInput>
                  name="accountType"
                  label="Account type"
                  options={TYPE_OPTIONS}
                  placeholder="Choose a type"
                  hint="Both types work the same way. No interest."
                  disabled={locked}
                />
              )}
            </DialogBody>
            <DialogFooter>
              <Button disabled={busy} onClick={requestClose}>
                {submitHidden ? 'Close' : 'Cancel'}
              </Button>
              {waitingForCheck ? (
                <Button
                  variant="primary"
                  loading={checking}
                  loadingText="Checking…"
                  onClick={() => void check()}
                >
                  <RefreshCw aria-hidden="true" />
                  Check accounts
                </Button>
              ) : null}
              {submitHidden ? null : (
                <FormSubmitButton loadingText="Opening account…" disabled={checking}>
                  {outcome.kind === 'notFound'
                    ? 'Send again'
                    : outcome.kind === 'concurrent'
                      ? 'Try again'
                      : 'Open account'}
                </FormSubmitButton>
              )}
            </DialogFooter>
          </Form>
          <LiveRegion>
            {submitting ? 'Opening account…' : checking ? "Checking the customer's accounts…" : ''}
          </LiveRegion>
        </DialogContent>
      </Dialog>
      {confirmDiscard || busy ? <UnsavedChangesGuard when busy={busy} /> : null}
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
    </>
  );
}

function noticeOf(outcome: Outcome): ReactNode {
  switch (outcome.kind) {
    case 'none':
    case 'concurrent':
      return null;
    case 'unknown':
      return (
        <OutcomeNotice
          tone="warning"
          title="We could not confirm whether the account was opened"
          requestId={outcome.requestId}
        >
          <p>Do not send it again yet. Check the customer’s accounts first.</p>
        </OutcomeNotice>
      );
    case 'checkFailed':
      return (
        <OutcomeNotice
          tone="warning"
          title="The accounts could not be checked"
          requestId={outcome.requestId}
        >
          <p>It is still not known whether the account was opened. Check again.</p>
        </OutcomeNotice>
      );
    case 'found':
      return (
        <OutcomeNotice tone="info" title="An account of this type was opened recently">
          <p>
            It may be the result of this request, or of another employee’s. Check it before opening
            another.
          </p>
          <ul className="space-y-1">
            {outcome.accounts.map((account) => (
              <li key={account.id}>
                <TextLink to={accountPath(account.id)}>
                  <span className="tabular-nums">{account.accountNumber}</span>
                </TextLink>
              </li>
            ))}
          </ul>
        </OutcomeNotice>
      );
    case 'notFound':
      return (
        <OutcomeNotice tone="info" title="Checked: no new account is visible for this customer">
          <p>
            This does not show that the earlier request failed. Review the values, then send again.
            They are sent unchanged.
          </p>
        </OutcomeNotice>
      );
    case 'uncheckable':
      return (
        <OutcomeNotice
          tone="warning"
          title="We could not confirm whether the account was opened"
          requestId={outcome.requestId}
        >
          <p>
            Your role cannot view accounts, so the result cannot be checked here. Sending again
            could open a second account. Ask a colleague who can view accounts to check this
            customer’s accounts.
          </p>
        </OutcomeNotice>
      );
    case 'customerRefused':
      return outcome.notActive ? (
        <Alert tone="danger" role="alert" title="This customer is not active">
          <p>No account was opened. Accounts can be opened only for active customers.</p>
          {outcome.requestId ? <p>Request ID {outcome.requestId}</p> : null}
        </Alert>
      ) : (
        <Alert tone="danger" role="alert" title="Customer not found">
          <p>No account was opened. The customer record no longer exists.</p>
          {outcome.requestId ? <p>Request ID {outcome.requestId}</p> : null}
        </Alert>
      );
  }
}

function countText(total: number, shown: number): string {
  if (total === 0) return 'No active customer matches. Change the search.';
  const matches = `${String(total)} active customer${total === 1 ? '' : 's'} match.`;
  return total > shown
    ? `${matches} The first ${String(shown)} are listed; refine the search.`
    : matches;
}

/**
 * Search and selection of an active customer (API-09 with `status=active`). The search
 * text is personal data: it stays in this component, never in the address or a query key.
 */
function CustomerPicker({
  form,
  disabled,
}: {
  form: UseFormReturn<OpenAccountInput, unknown, OpenAccountValues>;
  disabled: boolean;
}) {
  const [search, setSearch] = useState('');
  const query = useCustomerList({
    page: 1,
    pageSize: PICKER_PAGE_SIZE,
    sort: 'lastName',
    order: 'asc',
    search,
    status: 'active',
  });
  // While a new search runs, the previous matches stay listed, so the selected customer
  // stays visible and what is submitted is what is shown (R7-F1).
  const shownRows = query.data?.data;
  const rows = query.isPlaceholderData ? undefined : shownRows;
  const options = (shownRows ?? []).map((candidate) => ({
    value: candidate.id,
    label: `${fullName(candidate)} · ${candidate.customerNumber}`,
  }));

  // A selection that the control no longer shows is cleared: new matches without it, or
  // a failed search, which lists nothing (R7-F1, R7-RR1). Only the placeholder state,
  // which still lists the previous matches, keeps it.
  const selected = form.watch('customerId');
  const missing =
    selected !== '' &&
    !query.isPlaceholderData &&
    !options.some((option) => option.value === selected);
  // Before paint: the control never shows a choice that is not submitted.
  useLayoutEffect(() => {
    if (missing && !disabled) form.setValue('customerId', '');
  }, [missing, disabled, form]);

  const total = query.data?.pagination.totalItems;
  const status = query.isError
    ? 'Customers could not be loaded.'
    : rows === undefined || total === undefined
      ? 'Searching…'
      : countText(total, rows.length);

  return (
    <>
      <div className="flex min-w-0 flex-col gap-1">
        {/* The control's own name is "Find customer"; this is its visible label. */}
        <p aria-hidden="true" className="font-medium">
          Find customer
        </p>
        <SearchInput
          label="Find customer"
          placeholder="Name, number, national ID, email, or phone"
          value={search}
          onSearch={setSearch}
          disabled={disabled}
          className="md:max-w-none"
        />
        <p className="text-xs text-fg-muted">
          Name, customer number, national ID, email, or phone.
        </p>
      </div>
      <SelectField<OpenAccountInput>
        name="customerId"
        label="Customer"
        options={options}
        placeholder="Choose a customer"
        disabled={disabled}
      />
      <div className="flex flex-wrap items-center gap-2">
        <p role="status" className="text-sm text-fg-muted">
          {status}
        </p>
        {query.isError ? (
          <Button
            size="sm"
            loading={query.isFetching}
            loadingText="Trying again…"
            onClick={() => void query.refetch()}
          >
            <RefreshCw aria-hidden="true" />
            Try again
          </Button>
        ) : null}
      </div>
    </>
  );
}

import { Search } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { SubmitFailure } from '@/components/forms/submit-failure';
import { Button } from '@/components/ui/button';
import { TextLink } from '@/components/ui/link';
import { useToast } from '@/hooks/use-toast';
import { ApiError } from '@/lib/api-error';
import { reportUnexpectedError } from '@/lib/error-reporting';
import { useCan } from '@/lib/permissions';
import { customerPath, useCustomerChange, useFindByNationalId } from './customer-api';
import { customerFailureOf } from './customer-failure';
import {
  customerFormSchema,
  type CustomerFormValues,
  EMPTY_CUSTOMER_FORM,
} from './customer-form-schemas';
import { type CustomerAnswer, type CustomerDetail, isDetail } from './customer-model';
import { CustomerFormDialog, type FormNotice } from './CustomerFormDialog';
import { OutcomeNotice } from './OutcomeNotice';

export interface AddCustomerDialogProps {
  onOpenChange: (open: boolean) => void;
  /**
   * After 201, only when the server answered the full record, that is, to an actor that
   * holds `customers.view` at that moment (P6-04): open the new profile.
   */
  onCreated: (customer: CustomerDetail) => void;
}

/** The states after an answer that did not say whether the customer was added. */
type Outcome =
  | { kind: 'none' }
  /** CONCURRENT_MODIFICATION: nothing was saved; the same values may be sent again. */
  | { kind: 'concurrent' }
  /** With `customers.view`: nothing may be sent before the national ID is searched. */
  | { kind: 'unknown'; requestId: string | undefined }
  | { kind: 'searchFailed'; requestId: string | undefined }
  /** A customer with this national ID exists: nothing is offered to send. */
  | { kind: 'found'; customer: CustomerDetail }
  /** Outcome checked: none found yet, so sending again is safe. */
  | { kind: 'notFound' }
  /** Without `customers.view`: no search; sending again is a deliberate choice. */
  | { kind: 'unknownWithoutView'; requestId: string | undefined };

const SAFE_TO_SEND_AGAIN =
  'Sending again is safe: the bank refuses a second customer with the same national ID.';

/** CUS-D1. Needs `customers.create`; the server decides. */
export function AddCustomerDialog({ onOpenChange, onCreated }: AddCustomerDialogProps) {
  const can = useCan();
  const canView = can('customers.view');
  const change = useCustomerChange();
  const findByNationalId = useFindByNationalId();
  const { toast } = useToast();
  const [schema] = useState(() => customerFormSchema());
  const [outcome, setOutcome] = useState<Outcome>({ kind: 'none' });
  const [searching, setSearching] = useState(false);
  const [noticeCount, setNoticeCount] = useState(0);
  const created = useRef<CustomerAnswer | null>(null);
  const sent = useRef<CustomerFormValues | null>(null);
  // Once an outcome was unknown, a later duplicate may be the first request's customer.
  const uncertain = useRef(false);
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

  const submit = async (values: CustomerFormValues): Promise<SubmitFailure | undefined> => {
    sent.current = values;
    setOutcome({ kind: 'none' });
    try {
      created.current = await change.mutateAsync({ kind: 'create', body: values });
      return undefined;
    } catch (error) {
      // A thrown value that is not an API answer is a defect: reported, then treated as
      // an unknown outcome, since the request may have been sent (G3-CS-8).
      if (!(error instanceof ApiError)) reportUnexpectedError('mutation', error);
      const failure = customerFailureOf(error);
      switch (failure.kind) {
        case 'fields': {
          if (!uncertain.current) return failure.failure;
          return {
            ...failure.failure,
            fieldErrors: (failure.failure.fieldErrors ?? []).map((problem) =>
              problem.field === 'nationalId'
                ? {
                    ...problem,
                    message:
                      'A customer with this national ID already exists. It may have been created by your earlier request.',
                  }
                : problem,
            ),
          };
        }
        case 'unknown': {
          uncertain.current = true;
          show(
            canView
              ? { kind: 'unknown', requestId: failure.requestId }
              : { kind: 'unknownWithoutView', requestId: failure.requestId },
          );
          // Hidden behind the notice; it only keeps the dialog open.
          return { title: 'We could not confirm whether the customer was added' };
        }
        case 'concurrent':
          show({ kind: 'concurrent' });
          return {
            title: 'Another change happened at the same time',
            message:
              'Nothing was saved. Review the values, then try again. (CONCURRENT_MODIFICATION)',
            tone: 'warning',
            ...(failure.requestId === undefined ? {} : { requestId: failure.requestId }),
          };
        case 'refused':
          return failure.failure;
        case 'invalidTransition':
        case 'openAccounts':
          return {
            title: 'The request could not be completed',
            message: 'The server refused the request. Nothing was added.',
          };
      }
    }
  };

  const search = async () => {
    const nationalId = sent.current?.nationalId;
    if (searching || nationalId === undefined) return;
    setSearching(true);
    let next: Outcome;
    try {
      const customer = await findByNationalId(nationalId);
      next = customer ? { kind: 'found', customer } : { kind: 'notFound' };
    } catch (error) {
      if (!(error instanceof ApiError)) reportUnexpectedError('query', error);
      next = {
        kind: 'searchFailed',
        requestId: error instanceof ApiError ? error.requestId : undefined,
      };
    }
    if (!mounted.current) return;
    setSearching(false);
    show(next);
  };

  const notice = noticeOf(outcome, noticeCount);
  const checking = outcome.kind === 'unknown' || outcome.kind === 'searchFailed';
  const locked = outcome.kind !== 'none' && outcome.kind !== 'concurrent';
  const sendAgain = outcome.kind === 'notFound' || outcome.kind === 'unknownWithoutView';

  return (
    <CustomerFormDialog
      onOpenChange={onOpenChange}
      title="Add customer"
      description="All fields are required. The customer number is generated and the status starts as Active."
      schema={schema}
      defaultValues={EMPTY_CUSTOMER_FORM}
      onSubmit={submit}
      onSuccess={() => {
        toast({ message: 'Customer added', tone: 'success' });
        // Without customers.view the profile could not be read: only the toast (CUS-D1).
        // The answer form shows what the server decided, even if the permission changed
        // during the session (P6-04).
        const answer = created.current;
        if (answer && isDetail(answer)) {
          leaving.current = true;
          onCreated(answer);
        }
      }}
      submitLabel={
        sendAgain ? 'Send again' : outcome.kind === 'concurrent' ? 'Try again' : 'Add customer'
      }
      progressText="Adding customer…"
      notice={notice}
      submitHidden={checking || outcome.kind === 'found'}
      footerAction={
        checking ? (
          <Button
            variant="primary"
            loading={searching}
            loadingText="Searching…"
            onClick={() => void search()}
          >
            <Search aria-hidden="true" />
            Search customer
          </Button>
        ) : null
      }
      locked={locked}
      working={searching}
      workingText="Searching for the national ID…"
      confirmDiscard={outcome.kind !== 'found'}
      shouldRestoreFocus={() => !leaving.current}
    />
  );
}

function noticeOf(outcome: Outcome, count: number): FormNotice | null {
  const key = String(count);
  switch (outcome.kind) {
    case 'none':
    case 'concurrent':
      return null;
    case 'unknown':
      return {
        key,
        content: (
          <OutcomeNotice
            tone="warning"
            title="We could not confirm whether the customer was added"
            requestId={outcome.requestId}
          >
            <p>Do not send it again yet. Search for a customer with this national ID first.</p>
          </OutcomeNotice>
        ),
      };
    case 'searchFailed':
      return {
        key,
        content: (
          <OutcomeNotice
            tone="warning"
            title="The search could not be completed"
            requestId={outcome.requestId}
          >
            <p>It is still not known whether the customer was added. Search again.</p>
          </OutcomeNotice>
        ),
      };
    case 'found':
      return {
        key,
        content: (
          <OutcomeNotice tone="info" title="A customer with this national ID now exists">
            <p>
              It may be the result of this request. Customer number{' '}
              <span className="tabular-nums">{outcome.customer.customerNumber}</span>.
            </p>
            <p>
              <TextLink to={customerPath(outcome.customer.id)}>Open customer profile</TextLink>
            </p>
          </OutcomeNotice>
        ),
      };
    case 'notFound':
      return {
        key,
        content: (
          <OutcomeNotice tone="info" title="No customer with this national ID was found yet">
            <p>
              This does not show that the earlier request failed. {SAFE_TO_SEND_AGAIN} The values
              below are sent unchanged.
            </p>
          </OutcomeNotice>
        ),
      };
    case 'unknownWithoutView':
      return {
        key,
        content: (
          <OutcomeNotice
            tone="warning"
            title="We could not confirm whether the customer was added"
            requestId={outcome.requestId}
          >
            <p>
              Your role cannot search customers, so the result cannot be checked here.{' '}
              {SAFE_TO_SEND_AGAIN} The values below are sent unchanged.
            </p>
            <p>
              If the answer is then that this national ID is already in use, a customer with this
              national ID already exists. It may have been created by the first request.
            </p>
          </OutcomeNotice>
        ),
      };
  }
}

import { RefreshCw } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { ErrorState } from '@/components/feedback/ErrorState';
import { LoadingSkeleton } from '@/components/feedback/LoadingSkeleton';
import type { SubmitFailure } from '@/components/forms/submit-failure';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader } from '@/components/ui/dialog';
import { DialogBody, DialogFooter } from '@/components/ui/dialog-layout';
import { useToast } from '@/hooks/use-toast';
import { ApiError } from '@/lib/api-error';
import { reportUnexpectedError } from '@/lib/error-reporting';
import {
  type UpdateCustomerBody,
  useCustomer,
  useCustomerChange,
  useRecheckCustomer,
} from './customer-api';
import { customerFailureOf } from './customer-failure';
import {
  changedFields,
  CUSTOMER_FIELDS,
  customerFormSchema,
  type CustomerFormValues,
  formValuesOf,
  recordShows,
} from './customer-form-schemas';
import { type Customer, type CustomerDetail, fullName } from './customer-model';
import {
  CustomerFormDialog,
  type FormNotice,
  type FormValueReplacement,
} from './CustomerFormDialog';
import { OutcomeNotice } from './OutcomeNotice';

export interface EditCustomerDialogProps {
  /** The row or profile it was opened from: names the dialog while the record loads. */
  customer: Customer;
  onOpenChange: (open: boolean) => void;
}

const subjectLine = (customer: Customer) => `${fullName(customer)} · ${customer.customerNumber}`;

/** Said when a check finds the values already saved, without claiming this request did it. */
const ALREADY_SHOWN = 'The customer record already shows these values. Nothing more to save.';

type CustomerField = keyof CustomerFormValues;

/** A field that both this form and another change changed, with the newer value. */
interface ReviewItem {
  field: CustomerField;
  latest: string;
}

const FIELD_LABEL: Readonly<Record<CustomerField, string>> = {
  firstName: 'First name',
  lastName: 'Last name',
  nationalId: 'National ID',
  dateOfBirth: 'Date of birth',
  email: 'Email',
  phone: 'Phone',
  address: 'Address',
};

/**
 * CUS-D2. The record is read first, because the list form has no full national ID and
 * no address or date of birth. Allowed in every status (S6-06).
 */
export function EditCustomerDialog({ customer, onOpenChange }: EditCustomerDialogProps) {
  const query = useCustomer(customer.id, { fresh: true });
  const [initial, setInitial] = useState<CustomerDetail | null>(null);

  // The form keeps the record it was opened with; later reads never reset typed input.
  const loaded = query.isFetchedAfterMount && !query.isError ? query.data : undefined;
  if (initial === null && loaded) setInitial(loaded);

  if (initial) {
    return <EditCustomerForm initial={initial} onOpenChange={onOpenChange} />;
  }

  const failed = query.isError && !query.isFetching;
  return (
    <Dialog
      open
      onOpenChange={(next) => {
        if (!next) onOpenChange(false);
      }}
    >
      <DialogContent size="md">
        <DialogHeader title="Edit customer" description={subjectLine(customer)} />
        <DialogBody>
          {failed ? (
            <ErrorState
              headingLevel={3}
              title="The customer could not be loaded"
              requestId={query.error instanceof ApiError ? query.error.requestId : undefined}
              retrying={query.isFetching}
              onRetry={() => void query.refetch()}
            />
          ) : (
            <LoadingSkeleton shape="details" count={5} />
          )}
        </DialogBody>
        <DialogFooter>
          <Button
            onClick={() => {
              onOpenChange(false);
            }}
          >
            Close
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

type Outcome =
  | { kind: 'none' }
  /**
   * A newer record was loaded; the fields the user did not change now show it, and
   * `review` lists the fields that both the user and the other change changed (P6-03).
   * Sending again is the user's explicit choice after review. `nothingSaved`: the server
   * refused the edit; otherwise it followed an unknown outcome, and whether the earlier
   * request was applied is not known (I-09).
   */
  | { kind: 'concurrent'; review: readonly ReviewItem[]; nothingSaved: boolean }
  /** Nothing may be sent before the record is read again. */
  | { kind: 'unknown'; requestId: string | undefined }
  /** `nothingSaved`: the read followed a refusal (409), so nothing was saved. */
  | { kind: 'checkFailed'; requestId: string | undefined; nothingSaved: boolean }
  /** Outcome checked: the record does not show the change, so it may be sent again. */
  | { kind: 'checked' };

function EditCustomerForm({
  initial,
  onOpenChange,
}: {
  initial: CustomerDetail;
  onOpenChange: (open: boolean) => void;
}) {
  const change = useCustomerChange();
  const recheck = useRecheckCustomer();
  const { toast } = useToast();
  const [schema] = useState(() => customerFormSchema());
  const [defaults] = useState(() => formValuesOf(initial));
  /**
   * The record the next edit is based on: its values decide what changed, and its
   * `updatedAt` is the version the server must still hold (P6-03). It moves forward only
   * when a newer record is loaded after a conflict.
   */
  const [base, setBase] = useState<CustomerDetail>(initial);
  const [replacement, setReplacement] = useState<FormValueReplacement | null>(null);
  const [outcome, setOutcome] = useState<Outcome>({ kind: 'none' });
  const [noticeCount, setNoticeCount] = useState(0);
  const [checking, setChecking] = useState(false);
  const sent = useRef<UpdateCustomerBody>({});
  const sentValues = useRef<CustomerFormValues | null>(null);
  /** The last answer was a refusal (409), not an unknown outcome: nothing was saved. */
  const refused = useRef(false);
  const alreadyShown = useRef(false);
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

  /** Reads the record again: the record, or the failure of the read. */
  const readLatest = async (): Promise<CustomerDetail | ApiError | undefined> => {
    try {
      return await recheck(initial.id);
    } catch (error) {
      if (error instanceof ApiError) return error;
      reportUnexpectedError('query', error);
      return undefined;
    }
  };

  /**
   * Moves the form onto a newer record without losing what the user typed (P6-03). A
   * field the user did not change takes the newer value; a field the user changed keeps
   * the typed value, and is listed for review when the newer record changed it too.
   * Nothing is sent.
   */
  const rebase = (latest: CustomerDetail, values: CustomerFormValues) => {
    const previous = formValuesOf(base);
    const changedElsewhere = changedFields(previous, formValuesOf(latest));
    const changedHere = changedFields(previous, values);
    const updates: Partial<CustomerFormValues> = {};
    const review: ReviewItem[] = [];
    for (const field of CUSTOMER_FIELDS) {
      const latestValue = changedElsewhere[field];
      if (latestValue === undefined) continue;
      if (changedHere[field] === undefined) updates[field] = latestValue;
      else review.push({ field, latest: latestValue });
    }
    setBase(latest);
    setReplacement({ key: latest.updatedAt, values: updates });
    show({ kind: 'concurrent', review, nothingSaved: refused.current });
  };

  const submit = async (values: CustomerFormValues): Promise<SubmitFailure | undefined> => {
    const body = changedFields(formValuesOf(base), values);
    if (Object.keys(body).length === 0) {
      // Any earlier notice gives way, so that this answer is seen (review finding R-F2).
      setOutcome({ kind: 'none' });
      return {
        message: 'There are no changes to save. Change a field, or cancel.',
        tone: 'warning',
      };
    }
    sent.current = body;
    sentValues.current = values;
    setOutcome({ kind: 'none' });
    try {
      await change.mutateAsync({
        kind: 'update',
        id: initial.id,
        expectedUpdatedAt: base.updatedAt,
        body,
      });
      return undefined;
    } catch (error) {
      // A thrown value that is not an API answer is a defect: reported, then treated as
      // an unknown outcome, since the request may have been sent (G3-CS-8).
      if (!(error instanceof ApiError)) reportUnexpectedError('mutation', error);
      const failure = customerFailureOf(error);
      switch (failure.kind) {
        case 'fields':
        case 'refused':
          return failure.failure;
        case 'unknown':
          refused.current = false;
          show({ kind: 'unknown', requestId: failure.requestId });
          return { title: 'We could not confirm whether the change was saved' };
        case 'concurrent': {
          // Nothing was saved. The newer record is read; nothing is sent again without
          // the user's review, and nothing newer is overwritten automatically (P6-03).
          refused.current = true;
          const latest = await readLatest();
          if (!mounted.current) return undefined;
          if (latest instanceof ApiError || latest === undefined) {
            show({
              kind: 'checkFailed',
              requestId: latest instanceof ApiError ? latest.requestId : failure.requestId,
              nothingSaved: true,
            });
          } else if (recordShows(latest, body)) {
            alreadyShown.current = true;
            return undefined;
          } else {
            rebase(latest, values);
          }
          return { title: 'Another change happened at the same time' };
        }
        case 'invalidTransition':
        case 'openAccounts':
          return {
            title: 'The request could not be completed',
            message: 'The server refused the request. Check the current record.',
          };
      }
    }
  };

  const check = async () => {
    if (checking) return;
    setChecking(true);
    const latest = await readLatest();
    if (!mounted.current) return;
    setChecking(false);
    if (latest instanceof ApiError || latest === undefined) {
      show({
        kind: 'checkFailed',
        requestId: latest instanceof ApiError ? latest.requestId : undefined,
        nothingSaved: refused.current,
      });
      return;
    }
    if (recordShows(latest, sent.current)) {
      onOpenChange(false);
      toast({ message: ALREADY_SHOWN, tone: 'info' });
      return;
    }
    // Unchanged since the form was based on it: the request was not applied, and the
    // same values may be sent again on the same version. Otherwise another change came
    // first, and the user reviews it before anything is sent (P6-03).
    if (latest.updatedAt === base.updatedAt || sentValues.current === null) {
      show({ kind: 'checked' });
    } else {
      rebase(latest, sentValues.current);
    }
  };

  const mustCheck = outcome.kind === 'unknown' || outcome.kind === 'checkFailed';

  return (
    <CustomerFormDialog
      onOpenChange={onOpenChange}
      title="Edit customer"
      description={subjectLine(initial)}
      schema={schema}
      defaultValues={defaults}
      replaceValues={replacement}
      onSubmit={submit}
      onSuccess={() => {
        toast(
          alreadyShown.current
            ? { message: ALREADY_SHOWN, tone: 'info' }
            : { message: 'Customer updated', tone: 'success' },
        );
      }}
      submitLabel={
        outcome.kind === 'checked'
          ? 'Send again'
          : outcome.kind === 'concurrent'
            ? 'Save after review'
            : 'Save changes'
      }
      progressText="Saving…"
      notice={noticeOf(outcome, noticeCount)}
      submitHidden={mustCheck}
      footerAction={
        mustCheck ? (
          <Button
            variant="primary"
            loading={checking}
            loadingText="Checking…"
            onClick={() => void check()}
          >
            <RefreshCw aria-hidden="true" />
            Check status
          </Button>
        ) : null
      }
      locked={mustCheck}
      working={checking}
      workingText="Checking the current record…"
    />
  );
}

function noticeOf(outcome: Outcome, count: number): FormNotice | null {
  const key = String(count);
  switch (outcome.kind) {
    case 'none':
      return null;
    case 'concurrent':
      return {
        key,
        content: (
          <OutcomeNotice tone="warning" title="Someone else changed this customer">
            <p>
              {outcome.nothingSaved
                ? 'Nothing was saved.'
                : 'It is not known whether your earlier request was saved, and the record has changed since.'}{' '}
              The form now shows the latest record, and your changes are kept.
            </p>
            {outcome.review.length > 0 ? (
              <>
                <p>
                  The other update also changed fields that you changed. The form keeps your values:
                </p>
                <ul className="list-disc pl-5">
                  {outcome.review.map(({ field, latest }) => (
                    <li key={field}>
                      {FIELD_LABEL[field]}: the latest record has “{latest}”
                    </li>
                  ))}
                </ul>
              </>
            ) : null}
            <p>Review the values, then save again.</p>
          </OutcomeNotice>
        ),
      };
    case 'unknown':
      return {
        key,
        content: (
          <OutcomeNotice
            tone="warning"
            title="We could not confirm whether the change was saved"
            requestId={outcome.requestId}
          >
            <p>Do not send it again yet. Check the current record first.</p>
          </OutcomeNotice>
        ),
      };
    case 'checkFailed':
      return {
        key,
        content: (
          <OutcomeNotice
            tone="warning"
            title="The record could not be checked"
            requestId={outcome.requestId}
          >
            <p>
              {outcome.nothingSaved
                ? 'Nothing was saved, but the latest record could not be loaded. Check again before saving.'
                : 'It is still not known whether the change was saved. Check again.'}
            </p>
          </OutcomeNotice>
        ),
      };
    case 'checked':
      return {
        key,
        content: (
          <OutcomeNotice tone="info" title="Checked: no change is visible on the record">
            <p>
              The record was loaded again and does not show this change. Review it before sending
              again.
            </p>
          </OutcomeNotice>
        ),
      };
  }
}

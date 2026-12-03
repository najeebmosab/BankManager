import { type ReactNode, useEffect, useRef, useState } from 'react';
import { DiscardChangesDialog } from '@/components/dialogs/DiscardChangesDialog';
import { Form } from '@/components/forms/Form';
import { FormMessages } from '@/components/forms/FormMessages';
import { FormSubmitButton } from '@/components/forms/FormSubmitButton';
import type { SubmitFailure } from '@/components/forms/submit-failure';
import { UnsavedChangesGuard } from '@/components/forms/UnsavedChangesGuard';
import { useFormSubmission } from '@/components/forms/use-form-submission';
import { useZodForm } from '@/components/forms/use-zod-form';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader } from '@/components/ui/dialog';
import { DialogBody, DialogFooter } from '@/components/ui/dialog-layout';
import { LiveRegion } from '@/components/ui/live-region';
import { CustomerFormFields } from './CustomerFormFields';
import {
  CUSTOMER_FIELDS,
  type CustomerFormInput,
  type CustomerFormSchema,
  type CustomerFormValues,
} from './customer-form-schemas';

/** A state after an answer that did not settle the outcome (CUS-D1, CUS-D2). */
export interface FormNotice {
  /** Changes whenever a new notice must take focus. */
  key: string;
  content: ReactNode;
}

/**
 * Values to put into the form, such as fields that another change updated while the user
 * was editing others (P6-03). Applied once per `key`; other fields keep what was typed.
 */
export interface FormValueReplacement {
  key: string;
  values: Partial<CustomerFormInput>;
}

export interface CustomerFormDialogProps {
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  /** Fixed per opening, so that "today" does not move while the dialog is open. */
  schema: CustomerFormSchema;
  defaultValues: CustomerFormInput;
  /** Resolve with `undefined` on success, or with what to show. */
  onSubmit: (values: CustomerFormValues) => Promise<SubmitFailure | undefined>;
  /** Runs after the dialog was asked to close; the place for a toast or navigation. */
  onSuccess?: (() => void) | undefined;
  submitLabel: string;
  progressText: string;
  /** Replaces the request alert while it is set. */
  notice?: FormNotice | null | undefined;
  /** No submit control: the outcome must be checked first, or nothing is left to send. */
  submitHidden?: boolean | undefined;
  /** Beside the submit control, for example "Search customer". */
  footerAction?: ReactNode;
  /** Values must be sent unchanged, or not at all. */
  locked?: boolean | undefined;
  /** Another request of this dialog is running, such as a check. */
  working?: boolean | undefined;
  workingText?: string | undefined;
  /** Ask before typed input is discarded. */
  confirmDiscard?: boolean | undefined;
  /** Return `false` when a navigation takes focus instead. */
  shouldRestoreFocus?: (() => boolean) | undefined;
  replaceValues?: FormValueReplacement | null | undefined;
}

/**
 * The customer form in the shared form dialog (FormDialog): medium on wide screens, a
 * bottom sheet below 640px. Mount it per opening.
 */
export function CustomerFormDialog({
  onOpenChange,
  title,
  description,
  schema,
  defaultValues,
  onSubmit,
  onSuccess,
  submitLabel,
  progressText,
  notice,
  submitHidden = false,
  footerAction,
  locked = false,
  working = false,
  workingText,
  confirmDiscard = true,
  shouldRestoreFocus,
  replaceValues,
}: CustomerFormDialogProps) {
  const form = useZodForm(schema, { defaultValues });
  const { isDirty } = form.formState;
  const [confirmingDiscard, setConfirmingDiscard] = useState(false);
  const submission = useFormSubmission({
    form,
    onSubmit,
    onSuccess: () => {
      onOpenChange(false);
      onSuccess?.();
    },
  });
  const { submitting } = submission;
  const busy = submitting || working;
  const asksBeforeDiscard = isDirty && confirmDiscard;
  // The notice stands in for the request alert of the form.
  const shown = notice ? { ...submission, failure: null } : submission;

  const appliedReplacement = useRef<string | undefined>(undefined);
  useEffect(() => {
    if (!replaceValues || replaceValues.key === appliedReplacement.current) return;
    appliedReplacement.current = replaceValues.key;
    for (const field of CUSTOMER_FIELDS) {
      const value = replaceValues.values[field];
      if (value !== undefined) {
        form.setValue(field, value, { shouldDirty: true, shouldValidate: true });
      }
    }
  }, [replaceValues, form]);

  const noticeRef = useRef<HTMLDivElement>(null);
  const noticeKey = notice?.key;
  useEffect(() => {
    // The control that was used may be gone; the notice explains what happens next.
    if (noticeKey !== undefined) noticeRef.current?.focus();
  }, [noticeKey]);

  const requestClose = () => {
    if (submission.isBusy() || busy) return;
    if (asksBeforeDiscard) setConfirmingDiscard(true);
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
        <DialogContent
          size="md"
          busy={busy}
          {...(shouldRestoreFocus ? { shouldRestoreFocus } : {})}
        >
          <DialogHeader title={title} description={description} showClose={!busy} />
          <Form submission={shown} hideMessages className="min-h-0 flex-1 gap-0 short:flex-none">
            <DialogBody>
              {notice ? (
                <div ref={noticeRef} tabIndex={-1} className="focus:outline-none">
                  {notice.content}
                </div>
              ) : null}
              <FormMessages />
              <CustomerFormFields locked={locked} />
            </DialogBody>
            <DialogFooter>
              <Button disabled={busy} onClick={requestClose}>
                {submitHidden ? 'Close' : 'Cancel'}
              </Button>
              {footerAction}
              {submitHidden ? null : (
                <FormSubmitButton loadingText={progressText} disabled={working}>
                  {submitLabel}
                </FormSubmitButton>
              )}
            </DialogFooter>
          </Form>
          <LiveRegion>{submitting ? progressText : working ? (workingText ?? '') : ''}</LiveRegion>
        </DialogContent>
      </Dialog>
      {asksBeforeDiscard || busy ? <UnsavedChangesGuard when busy={busy} /> : null}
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

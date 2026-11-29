import { type ReactNode, type RefObject, useState } from 'react';
import type { DefaultValues, FieldValues, UseFormReturn } from 'react-hook-form';
import type { z } from 'zod';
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
import type { DialogSize } from '@/components/ui/dialog-variants';
import { LiveRegion } from '@/components/ui/live-region';
import { DiscardChangesDialog } from './DiscardChangesDialog';

export interface FormDialogProps<TInput extends FieldValues, TOutput> {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string | undefined;
  size?: DialogSize | undefined;
  schema: z.ZodType<TOutput, TInput>;
  /** Read when the dialog opens; each opening starts a fresh form. */
  defaultValues: DefaultValues<TInput>;
  /** Resolve with `undefined` on success, or with the refusal to show. */
  onSubmit: (values: TOutput) => Promise<SubmitFailure | undefined>;
  /** Runs after the dialog was asked to close; the place for a toast. */
  onSuccess?: ((values: TOutput) => void) | undefined;
  submitLabel: string;
  submitVariant?: 'primary' | 'destructive' | undefined;
  progressText?: string | undefined;
  dismissOnOutsideClick?: boolean | undefined;
  returnFocusRef?: RefObject<HTMLElement | null> | undefined;
  fallbackFocusRef?: RefObject<HTMLElement | null> | undefined;
  /** The fields. A function receives the form, for typed names or watched values. */
  children: ReactNode | ((form: UseFormReturn<TInput, unknown, TOutput>) => ReactNode);
}

export function FormDialog<TInput extends FieldValues, TOutput>({
  open,
  ...props
}: FormDialogProps<TInput, TOutput>) {
  return open ? <FormDialogSession {...props} /> : null;
}

function FormDialogSession<TInput extends FieldValues, TOutput>({
  onOpenChange,
  title,
  description,
  size = 'md',
  schema,
  defaultValues,
  onSubmit,
  onSuccess,
  submitLabel,
  submitVariant = 'primary',
  progressText = 'Working…',
  dismissOnOutsideClick = true,
  returnFocusRef,
  fallbackFocusRef,
  children,
}: Omit<FormDialogProps<TInput, TOutput>, 'open'>) {
  const form = useZodForm(schema, { defaultValues });
  // Read during render, so that React Hook Form tracks it.
  const { isDirty } = form.formState;
  const [confirmingDiscard, setConfirmingDiscard] = useState(false);
  const submission = useFormSubmission({
    form,
    onSubmit,
    onSuccess: (values) => {
      onOpenChange(false);
      onSuccess?.(values);
    },
  });
  const { submitting } = submission;

  const requestClose = () => {
    if (submission.isBusy()) return;
    if (isDirty) setConfirmingDiscard(true);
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
          size={size}
          busy={submitting}
          dismissOnOutsideClick={dismissOnOutsideClick}
          returnFocusRef={returnFocusRef}
          fallbackFocusRef={fallbackFocusRef}
          {...(description ? {} : { 'aria-describedby': undefined })}
        >
          <DialogHeader title={title} description={description} showClose={!submitting} />
          <Form
            submission={submission}
            hideMessages
            className="min-h-0 flex-1 gap-0 short:flex-none"
          >
            <DialogBody>
              <FormMessages />
              {typeof children === 'function' ? children(form) : children}
            </DialogBody>
            <DialogFooter>
              <Button disabled={submitting} onClick={requestClose}>
                Cancel
              </Button>
              <FormSubmitButton variant={submitVariant} loadingText={progressText}>
                {submitLabel}
              </FormSubmitButton>
            </DialogFooter>
          </Form>
          <LiveRegion>{submitting ? progressText : ''}</LiveRegion>
        </DialogContent>
      </Dialog>
      {isDirty || submitting ? <UnsavedChangesGuard when busy={submitting} /> : null}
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

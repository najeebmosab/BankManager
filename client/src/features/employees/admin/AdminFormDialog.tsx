import { RefreshCw } from 'lucide-react';
import { type ReactNode, useState } from 'react';
import type { DefaultValues, FieldValues, UseFormReturn } from 'react-hook-form';
import type { z } from 'zod';
import { DiscardChangesDialog } from '@/components/dialogs/DiscardChangesDialog';
import { Form } from '@/components/forms/Form';
import { FormMessages } from '@/components/forms/FormMessages';
import { FormSubmitButton } from '@/components/forms/FormSubmitButton';
import { UnsavedChangesGuard } from '@/components/forms/UnsavedChangesGuard';
import { useFormSubmission } from '@/components/forms/use-form-submission';
import { useZodForm } from '@/components/forms/use-zod-form';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader } from '@/components/ui/dialog';
import { DialogBody, DialogFooter } from '@/components/ui/dialog-layout';
import type { DialogSize } from '@/components/ui/dialog-variants';
import { LiveRegion } from '@/components/ui/live-region';
import type { AdminFailure } from './admin-failure';

export interface AdminFormView<TInput extends FieldValues, TOutput> {
  form: UseFormReturn<TInput, unknown, TOutput>;
  /** A refusal left nothing to send again: show the record, not the controls. */
  blocked: boolean;
}

export interface AdminFormDialogProps<TInput extends FieldValues, TOutput> {
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string | undefined;
  size?: DialogSize | undefined;
  schema: z.ZodType<TOutput, TInput>;
  defaultValues: DefaultValues<TInput>;
  /** Resolve with `undefined` on success, or with the refusal to show. */
  onSubmit: (values: TOutput) => Promise<AdminFailure | undefined>;
  /** Runs after the dialog was asked to close; the place for a toast. */
  onSuccess?: (() => void) | undefined;
  /** "Reload and verify" after a refusal that offers it; `blocked` when only Close is left. */
  onReload: (blocked: boolean) => void;
  submitLabel: string;
  /** For example while the role options are missing. */
  submitDisabled?: boolean | undefined;
  progressText?: string | undefined;
  /** Above the messages: who or what the dialog is about. */
  lead?: ReactNode;
  children: (view: AdminFormView<TInput, TOutput>) => ReactNode;
}

/**
 * The form dialog of the shared catalogue (FormDialog), with the administration states:
 * a blocking refusal leaves only Close, and some refusals offer a reload. Mount it per
 * opening.
 */
export function AdminFormDialog<TInput extends FieldValues, TOutput>({
  onOpenChange,
  title,
  description,
  size = 'md',
  schema,
  defaultValues,
  onSubmit,
  onSuccess,
  onReload,
  submitLabel,
  submitDisabled = false,
  progressText = 'Working…',
  lead,
  children,
}: AdminFormDialogProps<TInput, TOutput>) {
  const form = useZodForm(schema, { defaultValues });
  const { isDirty } = form.formState;
  const [confirmingDiscard, setConfirmingDiscard] = useState(false);
  const [outcome, setOutcome] = useState<{ blocked: boolean; reload: boolean }>({
    blocked: false,
    reload: false,
  });
  const submission = useFormSubmission({
    form,
    onSubmit: async (values) => {
      const refusal = await onSubmit(values);
      setOutcome({ blocked: refusal?.blocking ?? false, reload: refusal?.reload ?? false });
      return refusal?.failure;
    },
    onSuccess: () => {
      onOpenChange(false);
      onSuccess?.();
    },
  });
  const { submitting } = submission;
  const { blocked } = outcome;

  const requestClose = () => {
    if (submission.isBusy()) return;
    // Nothing typed can be saved any more once the dialog is blocked.
    if (isDirty && !blocked) setConfirmingDiscard(true);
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
          {...(description ? {} : { 'aria-describedby': undefined })}
        >
          <DialogHeader title={title} description={description} showClose={!submitting} />
          <Form
            submission={submission}
            hideMessages
            className="min-h-0 flex-1 gap-0 short:flex-none"
          >
            <DialogBody>
              {lead}
              <FormMessages />
              {outcome.reload ? (
                <Button
                  size="sm"
                  onClick={() => {
                    onReload(blocked);
                  }}
                >
                  <RefreshCw aria-hidden="true" />
                  Reload and verify
                </Button>
              ) : null}
              {children({ form, blocked })}
            </DialogBody>
            <DialogFooter>
              {blocked ? (
                <Button onClick={requestClose}>Close</Button>
              ) : (
                <>
                  <Button disabled={submitting} onClick={requestClose}>
                    Cancel
                  </Button>
                  <FormSubmitButton loadingText={progressText} disabled={submitDisabled}>
                    {submitLabel}
                  </FormSubmitButton>
                </>
              )}
            </DialogFooter>
          </Form>
          <LiveRegion>{submitting ? progressText : ''}</LiveRegion>
        </DialogContent>
      </Dialog>
      {(isDirty && !blocked) || submitting ? <UnsavedChangesGuard when busy={submitting} /> : null}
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

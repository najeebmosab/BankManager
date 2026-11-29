import type { ComponentProps } from 'react';
import { type FieldValues, FormProvider } from 'react-hook-form';
import { cn } from '@/lib/utils';
import { FormStatusContext } from './form-context';
import { FormMessages } from './FormMessages';
import type { FormSubmission } from './use-form-submission';

export type FormProps<TInput extends FieldValues, TOutput> = Omit<
  ComponentProps<'form'>,
  'onSubmit' | 'ref'
> & {
  /** From `useFormSubmission`. */
  submission: FormSubmission<TInput, TOutput>;
  /** Set when `<FormMessages />` is placed elsewhere, for example in a dialog body. */
  hideMessages?: boolean;
};

export function Form<TInput extends FieldValues, TOutput>({
  submission,
  hideMessages = false,
  className,
  children,
  ...props
}: FormProps<TInput, TOutput>) {
  const { form, submit, submitting, failure, fields, setFormElement } = submission;

  return (
    <FormProvider {...form}>
      <FormStatusContext value={{ submitting, failure, fields }}>
        <form
          noValidate
          ref={setFormElement}
          onSubmit={submit}
          className={cn('flex flex-col gap-4', className)}
          {...props}
        >
          {hideMessages ? null : <FormMessages />}
          {children}
        </form>
      </FormStatusContext>
    </FormProvider>
  );
}

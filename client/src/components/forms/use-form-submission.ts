import { type SyntheticEvent, useCallback, useEffect, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { type FieldValues, get, type Path, type UseFormReturn } from 'react-hook-form';
import { reportUnexpectedError } from '@/lib/error-reporting';
import { collectFields, errorMessageAt, type FieldTarget, focusControl } from './field-dom';
import { type FieldProblem, type SubmitFailure, UNEXPECTED_FAILURE } from './submit-failure';

export interface FormSubmissionOptions<TInput extends FieldValues, TOutput> {
  form: UseFormReturn<TInput, unknown, TOutput>;
  /** Resolve with `undefined` on success, or with the refusal to show. */
  onSubmit: (values: TOutput) => Promise<SubmitFailure | undefined>;
  /** Runs after success, when the form is already clean (safe to close or navigate). */
  onSuccess?: ((values: TOutput) => void) | undefined;
}

function isFieldPath<T extends FieldValues>(name: string, values: T): name is Path<T> {
  const value: unknown = get(values, name);
  return value !== undefined;
}

export function useFormSubmission<TInput extends FieldValues, TOutput>({
  form,
  onSubmit,
  onSuccess,
}: FormSubmissionOptions<TInput, TOutput>) {
  // A ref, so that a second activation is refused before React re-renders.
  const busyRef = useRef(false);
  const elementRef = useRef<HTMLFormElement | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [failure, setFailure] = useState<SubmitFailure | null>(null);
  const [fields, setFields] = useState<readonly FieldTarget[]>([]);
  // A new object per request, so that the same field can be focused again.
  const [focusRequest, setFocusRequest] = useState<{ controlId: string } | null>(null);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  // After the render, so the control is already marked invalid and described by its
  // error, and the error summary no longer moves it.
  useEffect(() => {
    if (focusRequest) focusControl(focusRequest.controlId);
  }, [focusRequest]);

  const setFormElement = useCallback((element: HTMLFormElement | null) => {
    elementRef.current = element;
  }, []);
  const isBusy = useCallback(() => busyRef.current, []);

  /** Puts a server refusal in the same places as validation errors. */
  const showRefusal = (refusal: SubmitFailure) => {
    const targets = collectFields(elementRef.current);
    const values = form.getValues();
    const placed = new Set<string>();
    const unplaced: FieldProblem[] = [];
    for (const problem of refusal.fieldErrors ?? []) {
      const shown = targets.some((target) => target.name === problem.field);
      if (shown && isFieldPath(problem.field, values)) {
        form.setError(problem.field, { type: 'server', message: problem.message });
        placed.add(problem.field);
      } else {
        unplaced.push(problem);
      }
    }
    const hasAlert = refusal.message !== undefined || refusal.title !== undefined;
    setFields(targets);
    if (hasAlert || unplaced.length > 0) setFailure({ ...refusal, fieldErrors: unplaced });
    else if (placed.size === 0) setFailure(UNEXPECTED_FAILURE);
    const first =
      targets.find((target) => placed.has(target.name)) ??
      targets.find((target) => target.name === refusal.focusField);
    if (first) setFocusRequest({ controlId: first.controlId });
  };

  const run = async (values: TOutput) => {
    const submitted = form.getValues();
    setFailure(null);
    setSubmitting(true);
    let refusal: SubmitFailure | undefined;
    try {
      refusal = await onSubmit(values);
    } catch (error) {
      reportUnexpectedError('form-submission', error);
      if (!mountedRef.current) return;
      setFailure(UNEXPECTED_FAILURE);
      setSubmitting(false);
      return;
    }
    // The form was left while the request ran: nothing may act on the current page.
    if (!mountedRef.current) return;
    if (refusal) {
      // Controls must be enabled again before one of them can take focus.
      flushSync(() => {
        setSubmitting(false);
      });
      showRefusal(refusal);
      return;
    }
    // Flushed so that an unsaved-changes guard sees a clean form before navigation.
    flushSync(() => {
      form.reset(submitted);
      setSubmitting(false);
    });
    onSuccess?.(values);
  };

  const showInvalid = (errors: unknown) => {
    const targets = collectFields(elementRef.current);
    const first = targets.find((target) => errorMessageAt(errors, target.name) !== undefined);
    setFields(targets);
    setFailure(first ? null : { message: 'Some values are not valid. Check the form.' });
    if (first) setFocusRequest({ controlId: first.controlId });
  };

  const submit = (event?: SyntheticEvent) => {
    event?.preventDefault();
    // A dialog form inside a page form must not submit the outer one.
    event?.stopPropagation();
    if (busyRef.current) return;
    busyRef.current = true;
    let invalid: { errors: unknown } | undefined;
    const handle = form.handleSubmit(run, (errors) => {
      invalid = { errors };
    });
    void handle()
      .then(() => {
        // React Hook Form publishes the errors after the invalid callback, so the
        // problems are shown only once the whole submission has settled.
        if (invalid && mountedRef.current) showInvalid(invalid.errors);
      })
      .catch((error: unknown) => {
        reportUnexpectedError('form-submission', error);
      })
      .finally(() => {
        busyRef.current = false;
      });
  };

  return { form, submit, submitting, failure, fields, isBusy, setFormElement };
}

export type FormSubmission<TInput extends FieldValues, TOutput> = ReturnType<
  typeof useFormSubmission<TInput, TOutput>
>;

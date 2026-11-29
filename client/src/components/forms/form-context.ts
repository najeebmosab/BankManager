import { createContext, useContext } from 'react';
import type { FieldTarget } from './field-dom';
import type { SubmitFailure } from './submit-failure';

export interface FormStatus {
  submitting: boolean;
  failure: SubmitFailure | null;
  fields: readonly FieldTarget[];
}

export const FormStatusContext = createContext<FormStatus>({
  submitting: false,
  failure: null,
  fields: [],
});

export function useFormStatus(): FormStatus {
  return useContext(FormStatusContext);
}

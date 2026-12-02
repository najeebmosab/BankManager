export interface FieldProblem {
  /** The form field name, for example `email` or `address.city`. */
  field: string;
  message: string;
}

/**
 * What a caller returns when a request was refused. Field problems appear at their
 * fields; the rest appears in an alert inside the form. Values are kept.
 */
export interface SubmitFailure {
  title?: string;
  message?: string;
  requestId?: string;
  fieldErrors?: readonly FieldProblem[];
  /** `warning` for a condition that passes with time, such as a rate limit. */
  tone?: 'danger' | 'warning';
  /** Focus this field when no field has a problem of its own. */
  focusField?: string;
}

/** Shown when the request threw: the outcome is not known, so nothing claims it failed. */
export const UNEXPECTED_FAILURE: SubmitFailure = {
  title: 'The request could not be completed',
  message: 'Something went wrong. Check the current record before trying again.',
};

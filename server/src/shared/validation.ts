/** Turns a failed schema check into `VALIDATION_ERROR` without echoing the input. */
import type { z } from 'zod';
import { AppError, type ErrorDetail } from './errors.js';

export type InputSource = 'body' | 'query';

/**
 * Fixed messages by issue kind. The library's own messages can repeat submitted text,
 * such as the name of an unknown field.
 */
function detailOf(issue: z.core.$ZodIssue, source: InputSource): ErrorDetail {
  // Paths come from the schema: an unknown field is reported on its parent.
  const field = issue.path.length === 0 ? source : issue.path.map(String).join('.');
  switch (issue.code) {
    case 'unrecognized_keys':
      return { field, message: 'Contains a field that is not allowed.' };
    case 'invalid_type':
      return { field, message: 'Is missing or has the wrong type.' };
    case 'too_big':
      return { field, message: 'Is too long.' };
    case 'too_small':
      return { field, message: 'Is required.' };
    default:
      return { field, message: 'Is not valid.' };
  }
}

export function parseInput<Schema extends z.ZodType>(
  schema: Schema,
  value: unknown,
  source: InputSource = 'body',
): z.output<Schema> {
  const result = schema.safeParse(value);
  if (result.success) return result.data;
  throw new AppError(
    400,
    'VALIDATION_ERROR',
    'The request is not valid.',
    result.error.issues.map((issue) => detailOf(issue, source)),
  );
}

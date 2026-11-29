import { Alert } from '@/components/ui/alert';
import type { SubmitFailure } from './submit-failure';

/** A refused or failed request, announced inside the form or dialog. */
export function FailureAlert({ failure }: { failure: SubmitFailure }) {
  const { title, message, requestId, fieldErrors = [] } = failure;

  return (
    <Alert tone="danger" title={title} live>
      {message ? <p>{message}</p> : null}
      {fieldErrors.length > 0 ? (
        <ul>
          {fieldErrors.map((problem) => (
            <li key={`${problem.field}:${problem.message}`}>{problem.message}</li>
          ))}
        </ul>
      ) : null}
      {requestId ? <p>Request ID {requestId}</p> : null}
    </Alert>
  );
}

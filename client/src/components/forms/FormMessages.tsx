import { useFormState } from 'react-hook-form';
import { ErrorSummary } from './ErrorSummary';
import { FailureAlert } from './FailureAlert';
import { errorMessageAt } from './field-dom';
import { useFormStatus } from './form-context';

/** The request alert and the error summary at the top of a form. */
export function FormMessages() {
  const { failure, fields } = useFormStatus();
  const { errors } = useFormState();
  const problems = fields.flatMap(({ name, controlId }) => {
    const message = errorMessageAt(errors, name);
    return message === undefined ? [] : [{ controlId, message }];
  });

  return (
    <>
      {failure ? <FailureAlert failure={failure} /> : null}
      <ErrorSummary problems={problems} />
    </>
  );
}

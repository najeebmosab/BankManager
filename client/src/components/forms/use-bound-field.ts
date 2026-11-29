import { type Control, type FieldPath, type FieldValues, useController } from 'react-hook-form';
import { useFormStatus } from './form-context';

export function useBoundField<T extends FieldValues>(
  name: FieldPath<T>,
  control: Control<T, unknown, unknown> | undefined,
) {
  const { field, fieldState } = useController<T, FieldPath<T>, unknown>(
    control ? { name, control } : { name },
  );
  const { submitting } = useFormStatus();
  const value: unknown = field.value;

  return {
    controlRef: field.ref,
    name: field.name,
    onChange: field.onChange,
    onBlur: field.onBlur,
    value,
    text: typeof value === 'string' ? value : '',
    error: fieldState.error?.message,
    /** Controls are locked while a request runs, so what was sent is what is shown. */
    submitting,
  };
}

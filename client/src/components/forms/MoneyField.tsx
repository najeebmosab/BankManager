import type { FieldValues } from 'react-hook-form';
import type { BoundFieldProps } from './field-types';
import { Field } from './Field';
import { MoneyInput } from './MoneyInput';
import { useBoundField } from './use-bound-field';

export function MoneyField<T extends FieldValues = FieldValues>({
  name,
  control,
  label,
  optional,
  hint,
  wide,
  className,
  disabled = false,
}: BoundFieldProps<T> & { disabled?: boolean }) {
  const {
    controlRef,
    name: fieldName,
    onChange,
    onBlur,
    text,
    error,
    submitting,
  } = useBoundField(name, control);

  return (
    <Field {...{ name, label, optional, hint, wide, className }} error={error}>
      {(attributes) => (
        <MoneyInput
          {...attributes}
          disabled={disabled}
          readOnly={submitting}
          ref={controlRef}
          name={fieldName}
          value={text}
          onChange={onChange}
          onBlur={onBlur}
        />
      )}
    </Field>
  );
}

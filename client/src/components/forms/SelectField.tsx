import type { FieldValues } from 'react-hook-form';
import type { BoundFieldProps } from './field-types';
import { Field } from './Field';
import { SelectInput, type SelectOption } from './SelectInput';
import { useBoundField } from './use-bound-field';

export function SelectField<T extends FieldValues = FieldValues>({
  name,
  control,
  label,
  optional,
  hint,
  wide,
  className,
  options,
  placeholder,
  disabled = false,
}: BoundFieldProps<T> & {
  options: readonly SelectOption[];
  placeholder?: string;
  disabled?: boolean;
}) {
  const { controlRef, onChange, onBlur, text, error, submitting } = useBoundField(name, control);

  return (
    <Field {...{ name, label, optional, hint, wide, className }} error={error}>
      {(attributes) => (
        <SelectInput
          {...attributes}
          ref={controlRef}
          options={options}
          placeholder={placeholder}
          disabled={disabled || submitting}
          value={text}
          onValueChange={onChange}
          onBlur={onBlur}
        />
      )}
    </Field>
  );
}

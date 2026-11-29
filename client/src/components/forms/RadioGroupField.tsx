import type { FieldValues } from 'react-hook-form';
import type { BoundFieldProps } from './field-types';
import { type RadioOption, RadioOptions } from './RadioOptions';
import { useBoundField } from './use-bound-field';

export function RadioGroupField<T extends FieldValues = FieldValues>({
  name,
  control,
  disabled = false,
  ...display
}: BoundFieldProps<T> & {
  options: readonly RadioOption[];
  variant?: 'list' | 'cards';
  disabled?: boolean;
}) {
  const { controlRef, onChange, onBlur, text, error, submitting } = useBoundField(name, control);

  return (
    <RadioOptions
      {...display}
      ref={controlRef}
      name={name}
      error={error}
      disabled={disabled || submitting}
      value={text}
      onValueChange={onChange}
      onBlur={onBlur}
    />
  );
}

import type { FieldValues } from 'react-hook-form';
import { cn } from '@/lib/utils';
import { CheckboxChoice } from './CheckboxChoice';
import type { BoundFieldProps } from './field-types';
import { useBoundField } from './use-bound-field';

export function CheckboxField<T extends FieldValues = FieldValues>({
  name,
  control,
  label,
  hint,
  wide,
  className,
  disabled = false,
}: Omit<BoundFieldProps<T>, 'optional'> & { disabled?: boolean }) {
  const { controlRef, onChange, onBlur, value, error, submitting } = useBoundField(name, control);

  return (
    <CheckboxChoice
      ref={controlRef}
      name={name}
      label={label}
      hint={hint}
      className={cn(wide && 'col-span-full', className)}
      error={error}
      disabled={disabled || submitting}
      checked={value === true}
      onCheckedChange={onChange}
      onBlur={onBlur}
    />
  );
}

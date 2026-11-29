import type { ComponentProps } from 'react';
import type { FieldValues } from 'react-hook-form';
import { Input } from '@/components/ui/input';
import type { BoundFieldProps } from './field-types';
import { Field } from './Field';
import { useBoundField } from './use-bound-field';

type InputOwnProps = Omit<
  ComponentProps<'input'>,
  'name' | 'value' | 'defaultValue' | 'onChange' | 'onBlur' | 'ref' | 'id' | 'className'
>;

/** Text, email, telephone, and date input bound to the form. Values are strings. */
export function TextField<T extends FieldValues = FieldValues>({
  name,
  control,
  label,
  optional,
  hint,
  wide,
  className,
  readOnly,
  autoComplete = 'off',
  ...inputProps
}: BoundFieldProps<T> & InputOwnProps) {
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
        <Input
          {...inputProps}
          {...attributes}
          autoComplete={autoComplete}
          readOnly={submitting || readOnly}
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

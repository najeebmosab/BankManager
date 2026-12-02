import type { FieldValues } from 'react-hook-form';
import type { BoundFieldProps } from './field-types';
import { Field } from './Field';
import { PasswordInput } from './PasswordInput';
import { useBoundField } from './use-bound-field';

export type PasswordFieldProps<T extends FieldValues> = Omit<BoundFieldProps<T>, 'label'> & {
  /** Plain text: the reveal button is named after it. */
  label: string;
  /** Tells a password manager which password this is. */
  autoComplete: 'current-password' | 'new-password';
};

/** `PasswordInput` bound to the form. The value is sent exactly as typed. */
export function PasswordField<T extends FieldValues = FieldValues>({
  name,
  control,
  label,
  optional,
  hint,
  wide,
  className,
  autoComplete,
}: PasswordFieldProps<T>) {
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
        <PasswordInput
          {...attributes}
          revealLabel={`Show ${label.toLowerCase()}`}
          autoComplete={autoComplete}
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

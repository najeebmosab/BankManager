import type { ComponentProps } from 'react';
import type { FieldValues } from 'react-hook-form';
import { Textarea } from '@/components/ui/textarea';
import type { BoundFieldProps } from './field-types';
import { Field } from './Field';
import { useBoundField } from './use-bound-field';

type TextareaOwnProps = Omit<
  ComponentProps<'textarea'>,
  'name' | 'value' | 'defaultValue' | 'onChange' | 'onBlur' | 'ref' | 'id' | 'className'
>;

export function TextAreaField<T extends FieldValues = FieldValues>({
  name,
  control,
  label,
  optional,
  hint,
  wide,
  className,
  readOnly,
  ...textareaProps
}: BoundFieldProps<T> & TextareaOwnProps) {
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
        <Textarea
          {...textareaProps}
          {...attributes}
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

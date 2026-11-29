import type { Ref } from 'react';
import { NativeSelect } from '@/components/ui/select';
import type { FieldControlProps } from './field-types';

export interface SelectOption {
  /** Must not be empty: the empty string means "nothing selected". */
  value: string;
  label: string;
  disabled?: boolean | undefined;
}

export type SelectInputProps = Partial<FieldControlProps> & {
  options: readonly SelectOption[];
  value: string;
  onValueChange: (value: string) => void;
  placeholder?: string | undefined;
  disabled?: boolean | undefined;
  onBlur?: (() => void) | undefined;
  ref?: Ref<HTMLSelectElement> | undefined;
  className?: string | undefined;
  'aria-label'?: string | undefined;
};

export function SelectInput({
  options,
  value,
  onValueChange,
  placeholder,
  disabled = false,
  ref,
  ...selectProps
}: SelectInputProps) {
  // A value that no option has (not loaded yet, or no longer listed) must show as
  // nothing: React would otherwise display the first option while keeping the value.
  const unmatched = value !== '' && !options.some((option) => option.value === value);

  return (
    <NativeSelect
      {...selectProps}
      {...(ref ? { ref } : {})}
      value={value}
      disabled={disabled}
      onChange={(event) => {
        onValueChange(event.target.value);
      }}
    >
      {/* Shown while nothing is selected; it cannot be chosen again. */}
      {value === '' || (placeholder !== undefined && !unmatched) ? (
        <option value="" data-placeholder="" disabled hidden>
          {placeholder ?? ''}
        </option>
      ) : null}
      {unmatched ? (
        <option value={value} data-placeholder="" disabled hidden>
          {placeholder ?? ''}
        </option>
      ) : null}
      {options.map((option) => (
        <option key={option.value} value={option.value} disabled={option.disabled ?? false}>
          {option.label}
        </option>
      ))}
    </NativeSelect>
  );
}

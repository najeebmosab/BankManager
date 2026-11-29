import { type Ref, useId } from 'react';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { cn } from '@/lib/utils';
import type { FieldDisplayProps } from './field-types';
import { FieldError } from './FieldError';

export interface RadioOption {
  value: string;
  label: string;
  hint?: string | undefined;
  disabled?: boolean | undefined;
}

export type RadioOptionsProps = FieldDisplayProps & {
  options: readonly RadioOption[];
  value: string;
  onValueChange: (value: string) => void;
  /** `cards` for two or three explained choices. */
  variant?: 'list' | 'cards' | undefined;
  error?: string | undefined;
  disabled?: boolean | undefined;
  /** The form field name, when bound to a form. */
  name?: string | undefined;
  onBlur?: (() => void) | undefined;
  ref?: Ref<HTMLDivElement> | undefined;
};

export function RadioOptions({
  label,
  optional = false,
  hint,
  wide = false,
  className,
  options,
  value,
  onValueChange,
  variant = 'list',
  error,
  disabled = false,
  name,
  onBlur,
  ref,
}: RadioOptionsProps) {
  const id = useId();
  const hintId = hint ? `${id}-hint` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  const describedBy = [hintId, errorId].filter(Boolean).join(' ');
  const cards = variant === 'cards';

  return (
    <fieldset
      data-field={name}
      className={cn('flex min-w-0 flex-col gap-1', wide && 'col-span-full', className)}
    >
      <legend id={`${id}-legend`} className="mb-1 font-medium">
        {label}
        {optional ? ' ' : null}
        {optional ? <span className="font-normal text-fg-muted">(optional)</span> : null}
      </legend>
      <RadioGroup
        {...(ref ? { ref } : {})}
        value={value}
        onValueChange={onValueChange}
        onBlur={onBlur}
        disabled={disabled}
        aria-labelledby={`${id}-legend`}
        aria-describedby={describedBy || undefined}
        aria-invalid={error ? true : undefined}
        className={cn(cards && 'grid grid-cols-[repeat(auto-fit,minmax(min(100%,13rem),1fr))]')}
      >
        {options.map((option, index) => {
          const optionId = `${id}-${String(index)}`;
          const unavailable = disabled || option.disabled === true;
          return (
            <label
              key={option.value}
              htmlFor={optionId}
              className={cn(
                'group flex min-h-6 items-start gap-3',
                unavailable ? 'cursor-not-allowed text-fg-muted' : 'cursor-pointer',
                cards && [
                  'rounded-control border border-control-border p-3',
                  'has-data-[state=checked]:border-primary-hover',
                  'has-data-[state=checked]:bg-primary-soft',
                  error && 'border-danger-text',
                ],
              )}
            >
              <RadioGroupItem
                id={optionId}
                value={option.value}
                disabled={unavailable}
                aria-labelledby={`${optionId}-label`}
                aria-describedby={option.hint ? `${optionId}-hint` : undefined}
              />
              <span className="flex min-w-0 flex-col">
                <span id={`${optionId}-label`} className={cn(cards && 'font-semibold')}>
                  {option.label}
                </span>
                {option.hint ? (
                  <span
                    id={`${optionId}-hint`}
                    className="text-xs text-fg-muted group-has-data-[state=checked]:text-fg-on-soft"
                  >
                    {option.hint}
                  </span>
                ) : null}
              </span>
            </label>
          );
        })}
      </RadioGroup>
      {hint ? (
        <p id={hintId} className="text-xs text-fg-muted">
          {hint}
        </p>
      ) : null}
      {error && errorId ? <FieldError id={errorId} message={error} /> : null}
    </fieldset>
  );
}

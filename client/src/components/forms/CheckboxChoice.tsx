import { type ReactNode, type Ref, useId } from 'react';
import { Checkbox } from '@/components/ui/checkbox';
import { cn } from '@/lib/utils';
import { FieldError } from './FieldError';

export interface CheckboxChoiceProps {
  label: ReactNode;
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  hint?: ReactNode;
  error?: string | undefined;
  disabled?: boolean | undefined;
  /** The form field name, when bound to a form. */
  name?: string | undefined;
  onBlur?: (() => void) | undefined;
  ref?: Ref<HTMLButtonElement> | undefined;
  className?: string | undefined;
}

export function CheckboxChoice({
  label,
  checked,
  onCheckedChange,
  hint,
  error,
  disabled = false,
  name,
  onBlur,
  ref,
  className,
}: CheckboxChoiceProps) {
  const id = useId();
  const hintId = hint ? `${id}-hint` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  const describedBy = [hintId, errorId].filter(Boolean).join(' ');

  return (
    <div data-field={name} className={cn('flex min-w-0 flex-col gap-1', className)}>
      <div className="flex min-h-6 items-start gap-3">
        <Checkbox
          {...(ref ? { ref } : {})}
          id={id}
          checked={checked}
          disabled={disabled}
          aria-describedby={describedBy || undefined}
          aria-invalid={error ? true : undefined}
          onBlur={onBlur}
          onCheckedChange={(state) => {
            onCheckedChange(state === true);
          }}
        />
        <div className="min-w-0">
          <label
            htmlFor={id}
            className={cn(
              'inline-block min-h-6',
              disabled ? 'cursor-not-allowed text-fg-muted' : 'cursor-pointer',
            )}
          >
            {label}
          </label>
          {hint ? (
            <p id={hintId} className="text-xs text-fg-muted">
              {hint}
            </p>
          ) : null}
        </div>
      </div>
      {error && errorId ? <FieldError id={errorId} message={error} /> : null}
    </div>
  );
}

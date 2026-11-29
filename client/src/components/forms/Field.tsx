import { type ReactNode, useId } from 'react';
import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';
import type { FieldControlProps, FieldDisplayProps } from './field-types';
import { FieldError } from './FieldError';

export type FieldProps = FieldDisplayProps & {
  /** The form field name; needed for the error summary and focus. */
  name?: string | undefined;
  id?: string | undefined;
  error?: string | undefined;
  /** Spread the attributes onto the control. */
  children: (control: FieldControlProps) => ReactNode;
};

/** Label above the control, then the hint and the error. */
export function Field({
  label,
  optional = false,
  hint,
  error,
  wide = false,
  className,
  name,
  id,
  children,
}: FieldProps) {
  const generated = useId();
  const controlId = id ?? generated;
  const hintId = hint ? `${controlId}-hint` : undefined;
  const errorId = error ? `${controlId}-error` : undefined;
  const describedBy = [hintId, errorId].filter(Boolean).join(' ');

  return (
    <div
      data-field={name}
      className={cn('flex min-w-0 flex-col gap-1', wide && 'col-span-full', className)}
    >
      <Label htmlFor={controlId}>
        {label}
        {optional ? ' ' : null}
        {optional ? <span className="font-normal text-fg-muted">(optional)</span> : null}
      </Label>
      {children({
        id: controlId,
        'aria-describedby': describedBy || undefined,
        'aria-invalid': error ? true : undefined,
      })}
      {hint ? (
        <p id={hintId} className="text-xs text-fg-muted">
          {hint}
        </p>
      ) : null}
      {error && errorId ? <FieldError id={errorId} message={error} /> : null}
    </div>
  );
}

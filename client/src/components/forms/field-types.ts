import type { ReactNode } from 'react';
import type { Control, FieldPath, FieldValues } from 'react-hook-form';

/** Attributes that connect a control to its label, hint, and error. */
export interface FieldControlProps {
  id: string;
  'aria-describedby': string | undefined;
  'aria-invalid': true | undefined;
}

export interface FieldDisplayProps {
  label: ReactNode;
  /** Adds "(optional)". Every other field is required. */
  optional?: boolean | undefined;
  hint?: ReactNode;
  /** Take the whole row of a `FormGrid`. */
  wide?: boolean | undefined;
  className?: string | undefined;
}

/** Props of a field bound to the surrounding form. */
export type BoundFieldProps<T extends FieldValues> = FieldDisplayProps & {
  name: FieldPath<T>;
  /** Pass for type-checked names; otherwise the form context is used. */
  control?: Control<T, unknown, unknown> | undefined;
};

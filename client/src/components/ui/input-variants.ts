/** Shared look of text-like controls (component catalog, "FormField"). */
export const controlClasses = [
  'w-full min-w-0 rounded-control border border-control-border bg-surface px-3 text-fg',
  'touch:text-lg placeholder:text-fg-muted',
  'enabled:[&:not([readonly])]:hover:border-fg-muted',
  'disabled:border-border disabled:bg-neutral-soft disabled:text-fg-secondary',
  '[&[readonly]]:border-border [&[readonly]]:bg-neutral-soft [&[readonly]]:text-fg-secondary',
  // `!` keeps the invalid boundary over the hover and read-only colors.
  'aria-invalid:border-danger-text! aria-invalid:ring-1 aria-invalid:ring-danger-text',
].join(' ');

export const inputHeightClasses = 'h-10 touch:h-11';

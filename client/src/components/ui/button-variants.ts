import { cva, type VariantProps } from 'class-variance-authority';

/** Approved button variants and sizes (component catalog, "Button" and "IconButton"). */
export const buttonVariants = cva(
  [
    'inline-flex items-center justify-center gap-2 rounded-control border border-transparent',
    'text-center font-medium no-underline',
    'transition-[background-color,translate] duration-(--duration-feedback) ease-standard',
    'enabled:not-aria-busy:active:translate-y-px',
    'disabled:border-border disabled:bg-neutral-soft disabled:text-fg-muted',
    // A busy button stays recognisable as the action in progress.
    'aria-busy:cursor-progress aria-busy:border-transparent aria-busy:bg-primary-soft',
    'aria-busy:text-primary-soft-text',
    '[&_.lucide]:size-4',
  ],
  {
    variants: {
      variant: {
        primary: [
          'bg-primary text-fg-inverse enabled:not-aria-busy:hover:bg-primary-hover',
          'enabled:not-aria-busy:active:bg-primary-active',
        ],
        secondary:
          'border-control-border bg-surface text-fg enabled:not-aria-busy:hover:bg-neutral-soft',
        ghost: [
          'bg-transparent text-primary-text enabled:not-aria-busy:hover:bg-primary-soft',
          'enabled:not-aria-busy:hover:text-primary-soft-text',
        ],
        destructive: 'bg-danger text-fg-inverse enabled:not-aria-busy:hover:bg-danger-text',
      },
      size: {
        md: 'min-h-10 px-4 py-1 touch:min-h-11',
        sm: 'min-h-8 px-3 text-sm touch:min-h-11',
      },
      block: { true: 'w-full', false: '' },
    },
    defaultVariants: { variant: 'secondary', size: 'md', block: false },
  },
);

export type ButtonVariants = VariantProps<typeof buttonVariants>;

export const iconButtonVariants = cva(
  [
    'relative inline-grid shrink-0 place-items-center rounded-control border-0 bg-transparent p-0',
    'text-current enabled:hover:bg-neutral-soft',
    'disabled:text-fg-muted disabled:opacity-60',
  ],
  {
    variants: {
      size: { md: 'size-10 touch:size-11', sm: 'size-8 touch:size-11 [&_.lucide]:size-4' },
    },
    defaultVariants: { size: 'md' },
  },
);

export type IconButtonVariants = VariantProps<typeof iconButtonVariants>;

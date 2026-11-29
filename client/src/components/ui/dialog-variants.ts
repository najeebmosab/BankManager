import { cva, type VariantProps } from 'class-variance-authority';

export const dialogOverlayClasses =
  'fixed inset-0 z-(--z-dialog) flex animate-fade items-end justify-center bg-scrim sm:items-center sm:p-6';

/**
 * Approved sizes: 400, 560, and 800px from 640px. Below that, `sm` and `md` are bottom
 * sheets and `lg` is full screen. At a height of 420px or less the whole dialog scrolls.
 */
export const dialogContentVariants = cva(
  [
    'flex min-h-0 w-full flex-col bg-surface text-fg elevation-lg focus:outline-none',
    'animate-sheet sm:max-h-[calc(100dvh-3rem)] sm:animate-dialog sm:rounded-dialog',
    'short:overflow-y-auto',
  ],
  {
    variants: {
      size: {
        sm: 'max-h-[calc(100dvh-1rem)] rounded-t-dialog sm:max-w-(--layout-dialog-sm)',
        md: 'max-h-[calc(100dvh-1rem)] rounded-t-dialog sm:max-w-(--layout-dialog-md)',
        lg: 'h-dvh sm:h-auto sm:max-w-(--layout-dialog-lg)',
      },
    },
    defaultVariants: { size: 'md' },
  },
);

export type DialogSize = NonNullable<VariantProps<typeof dialogContentVariants>['size']>;

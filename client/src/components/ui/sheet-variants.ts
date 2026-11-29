import { cva, type VariantProps } from 'class-variance-authority';

export const sheetVariants = cva(
  'fixed z-(--z-overlay) flex flex-col overflow-y-auto bg-surface text-fg elevation-lg focus:outline-none',
  {
    variants: {
      side: {
        left: 'inset-y-0 left-0 w-(--layout-drawer-width) max-w-full animate-drawer',
        bottom: 'inset-x-0 bottom-0 max-h-[calc(100dvh-1rem)] animate-sheet rounded-t-dialog',
      },
    },
    defaultVariants: { side: 'left' },
  },
);

export type SheetSide = NonNullable<VariantProps<typeof sheetVariants>['side']>;

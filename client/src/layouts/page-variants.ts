import { cva } from 'class-variance-authority';

/** Centered page container with the approved maximum widths. */
export const pageVariants = cva('@container/page mx-auto w-full', {
  variants: {
    width: {
      default: 'max-w-(--layout-content-max)',
      wide: 'max-w-(--layout-content-max-wide)',
      form: 'max-w-[calc(var(--layout-form-max)+var(--space-16))]',
    },
  },
  defaultVariants: { width: 'default' },
});

import { cva } from 'class-variance-authority';

/** Navigation row on the dark surface; the current item has the lilac bar. */
export const navItemVariants = cva(
  [
    'relative flex min-h-10 w-full items-center gap-3 rounded-control touch:min-h-11',
    'border-0 bg-transparent whitespace-nowrap text-sidebar-text no-underline',
    'transition-colors duration-(--duration-feedback) ease-standard',
    'hover:bg-sidebar-hover hover:text-sidebar-text-active',
    'aria-[current=page]:bg-sidebar-hover aria-[current=page]:font-medium',
    'aria-[current=page]:text-sidebar-text-active',
    'aria-[current=page]:before:absolute aria-[current=page]:before:inset-y-2',
    'aria-[current=page]:before:left-0 aria-[current=page]:before:w-[3px]',
    'aria-[current=page]:before:rounded-full aria-[current=page]:before:bg-sidebar-accent',
  ],
  {
    variants: {
      /** When the row shows only its icon. */
      rail: {
        never: 'px-3',
        tablet: 'px-3 max-lg:justify-center max-lg:px-0',
        always: 'justify-center px-0',
      },
    },
    defaultVariants: { rail: 'never' },
  },
);

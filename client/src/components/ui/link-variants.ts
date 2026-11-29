import { cva } from 'class-variance-authority';

export const linkVariants = cva('text-primary-text', {
  variants: {
    variant: {
      inline: [
        'inline-flex min-h-6 items-center gap-1 underline underline-offset-[0.2em]',
        'hover:text-primary-active',
      ],
      // Inside a hovered `group/row` table row the text keeps its contrast on the tint.
      row: [
        'font-medium no-underline hover:underline',
        'touch:inline-flex touch:min-h-6 touch:items-center',
        'group-hover/row:text-fg-on-soft group-hover/row:underline',
      ],
    },
  },
  defaultVariants: { variant: 'inline' },
});

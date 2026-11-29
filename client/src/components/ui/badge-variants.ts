import { cva, type VariantProps } from 'class-variance-authority';

export const badgeVariants = cva(
  [
    'inline-flex items-center gap-1 rounded-full px-2 py-0.5',
    'text-xs font-medium whitespace-nowrap [&_.lucide]:size-3.5',
  ],
  {
    variants: {
      tone: {
        success: 'bg-success-soft text-success-text',
        warning: 'bg-warning-soft text-warning-strong',
        danger: 'bg-danger-soft text-danger-text',
        info: 'bg-info-soft text-info-text',
        neutral: 'bg-neutral-soft text-neutral-text',
        primary: 'bg-primary-soft text-primary-soft-text',
      },
    },
    defaultVariants: { tone: 'neutral' },
  },
);

export type BadgeTone = NonNullable<VariantProps<typeof badgeVariants>['tone']>;

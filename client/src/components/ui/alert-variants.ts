import { cva, type VariantProps } from 'class-variance-authority';

export const alertVariants = cva('flex gap-3 rounded-control border px-4 py-3', {
  variants: {
    tone: {
      info: 'border-info-border bg-info-soft text-info-text',
      success: 'border-success-border bg-success-soft text-success-strong',
      warning: 'border-warning-border bg-warning-soft text-warning-strong',
      danger: 'border-danger-border bg-danger-soft text-danger-strong',
    },
  },
  defaultVariants: { tone: 'info' },
});

export type AlertTone = NonNullable<VariantProps<typeof alertVariants>['tone']>;

import type { LucideIcon } from 'lucide-react';
import type { ComponentProps } from 'react';
import { cn } from '@/lib/utils';
import { badgeVariants, type BadgeTone } from './badge-variants';

export type BadgeProps = ComponentProps<'span'> & { tone?: BadgeTone; icon?: LucideIcon };

export function Badge({ tone, icon: Icon, className, children, ...props }: BadgeProps) {
  return (
    <span className={cn(badgeVariants({ tone }), className)} {...props}>
      {Icon ? <Icon aria-hidden="true" /> : null}
      <span>{children}</span>
    </span>
  );
}

import { Check } from 'lucide-react';
import { Checkbox as CheckboxPrimitive } from 'radix-ui';
import type { ComponentProps } from 'react';
import { cn } from '@/lib/utils';

export function Checkbox({ className, ...props }: ComponentProps<typeof CheckboxPrimitive.Root>) {
  return (
    <CheckboxPrimitive.Root
      data-control=""
      className={cn(
        'mt-px grid size-4.5 shrink-0 place-items-center rounded-xs border border-control-border',
        'bg-surface p-0 text-fg-inverse enabled:data-[state=unchecked]:hover:border-fg-muted',
        'data-[state=checked]:border-primary-hover data-[state=checked]:bg-primary-hover',
        'disabled:opacity-60 aria-invalid:border-danger-text!',
        className,
      )}
      {...props}
    >
      <CheckboxPrimitive.Indicator>
        <Check aria-hidden="true" className="size-3.5" />
      </CheckboxPrimitive.Indicator>
    </CheckboxPrimitive.Root>
  );
}

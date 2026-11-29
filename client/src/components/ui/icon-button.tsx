import type { ComponentProps } from 'react';
import { cn } from '@/lib/utils';
import { iconButtonVariants, type IconButtonVariants } from './button-variants';
import { Tooltip } from './tooltip';

export type IconButtonProps = Omit<ComponentProps<'button'>, 'aria-label'> &
  IconButtonVariants & {
    /** Accessible name and tooltip text. */
    label: string;
    /** Turn the tooltip off, for example on the control a dialog focuses first. */
    tooltip?: boolean;
    tooltipSide?: 'top' | 'right' | 'bottom' | 'left';
  };

/**
 * Not for the main action of a page or a destructive action. A button that opens a
 * popup (`aria-haspopup`, set by Radix triggers) has no tooltip, as in the design.
 */
export function IconButton({
  label,
  size,
  tooltip = true,
  tooltipSide = 'top',
  className,
  type = 'button',
  ...props
}: IconButtonProps) {
  const button = (
    <button
      type={type}
      aria-label={label}
      className={cn(iconButtonVariants({ size }), className)}
      {...props}
    />
  );

  if (!tooltip || props['aria-haspopup']) return button;

  return (
    <Tooltip content={label} side={tooltipSide} align="end">
      {button}
    </Tooltip>
  );
}

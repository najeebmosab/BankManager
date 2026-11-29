import { Alert, type AlertProps } from '@/components/ui/alert';

/**
 * A condition that concerns the whole page; place it above the page header. It is
 * announced (`status`, or `alert` for the danger tone) and cannot be dismissed.
 */
export function Banner({ live = true, ...props }: AlertProps) {
  return <Alert live={live} {...props} />;
}

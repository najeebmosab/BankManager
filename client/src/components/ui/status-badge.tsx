import { Badge } from './badge';
import { type StatusSelection, statusStyle } from './status-badge-map';

export type StatusBadgeProps = StatusSelection & { className?: string | undefined };

/** Icon plus word, never colour alone. Not interactive. */
export function StatusBadge({ className, ...selection }: StatusBadgeProps) {
  const { tone, icon, label } = statusStyle(selection);
  return (
    <Badge tone={tone} icon={icon} className={className ?? ''}>
      {label}
    </Badge>
  );
}

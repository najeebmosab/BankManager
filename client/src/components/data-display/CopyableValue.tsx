import { Copy } from 'lucide-react';
import { useState } from 'react';
import { IconButton } from '@/components/ui/icon-button';
import { LiveRegion } from '@/components/ui/live-region';
import { useOptionalToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';

export interface CopyableValueProps {
  value: string;
  /** What is copied, for the button name: "account number" gives "Copy account number". */
  label: string;
  className?: string;
}

/**
 * An identifier with a copy button. The result is shown as a toast, or announced to
 * screen readers when there is no `ToastProvider`.
 */
export function CopyableValue({ value, label, className }: CopyableValueProps) {
  const toasts = useOptionalToast();
  const [announcement, setAnnouncement] = useState('');

  const report = (message: string, tone: 'info' | 'danger') => {
    if (toasts) toasts.toast({ message, tone });
    else setAnnouncement(message);
  };

  const copy = async () => {
    setAnnouncement('');
    try {
      await navigator.clipboard.writeText(value);
      report('Copied to the clipboard', 'info');
    } catch {
      report('Could not copy to the clipboard', 'danger');
    }
  };

  return (
    <span className={cn('inline-flex max-w-full items-center gap-1', className)}>
      <span className="min-w-0 tracking-[0.01em] wrap-anywhere tabular-nums">{value}</span>
      <IconButton label={`Copy ${label}`} size="sm" onClick={() => void copy()}>
        <Copy aria-hidden="true" />
      </IconButton>
      {toasts ? null : <LiveRegion>{announcement}</LiveRegion>}
    </span>
  );
}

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
  /**
   * Lets a long value wrap as running text, with the button directly after its last
   * characters, for example a request ID on a phone.
   */
  flow?: boolean;
  className?: string;
}

const WORD_JOINER = '\u2060';
const VALUE = 'tracking-[0.01em] wrap-anywhere tabular-nums';

/**
 * An identifier with a copy button. The result is shown as a toast, or announced to
 * screen readers when there is no `ToastProvider`.
 */
export function CopyableValue({ value, label, flow = false, className }: CopyableValueProps) {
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

  const button = (
    <IconButton
      label={`Copy ${label}`}
      size="sm"
      className={flow ? 'ml-1 align-middle' : undefined}
      onClick={() => void copy()}
    >
      <Copy aria-hidden="true" />
    </IconButton>
  );
  const status = toasts ? null : <LiveRegion>{announcement}</LiveRegion>;

  if (flow) {
    return (
      <span className={className}>
        <span className={VALUE}>{value}</span>
        {/* A word joiner: no line break between the value and its button. */}
        <span aria-hidden="true" className="select-none">
          {WORD_JOINER}
        </span>
        {button}
        {status}
      </span>
    );
  }

  return (
    <span className={cn('inline-flex max-w-full items-center gap-1', className)}>
      <span className={cn('min-w-0', VALUE)}>{value}</span>
      {button}
      {status}
    </span>
  );
}

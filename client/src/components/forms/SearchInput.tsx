import { Search } from 'lucide-react';
import { useEffect, useEffectEvent, useState } from 'react';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import { SEARCH_DELAY_MS, SEARCH_MAX_LENGTH } from './search';

export interface SearchInputProps {
  /** Accessible name, for example "Search accounts by number". */
  label: string;
  /** The applied query. Changing it (for example "Clear all") replaces the text. */
  value: string;
  /** Called after typing pauses, or at once on Enter. The caller owns any URL state. */
  onSearch: (query: string) => void;
  placeholder?: string | undefined;
  delayMs?: number | undefined;
  disabled?: boolean | undefined;
  className?: string | undefined;
}

export function SearchInput({
  label,
  value,
  onSearch,
  placeholder = label,
  delayMs = SEARCH_DELAY_MS,
  disabled = false,
  className,
}: SearchInputProps) {
  const [state, setState] = useState({ text: value, sent: value, seen: value });

  // Adjusted during render: an echo of the sent query must not overwrite newer typing.
  if (value !== state.seen) {
    setState(
      value === state.sent ? { ...state, seen: value } : { text: value, sent: value, seen: value },
    );
  }

  const send = (query: string) => {
    setState((current) => ({ ...current, sent: query }));
    onSearch(query);
  };
  const sendLater = useEffectEvent(send);

  const { text, sent } = state;
  useEffect(() => {
    if (text === sent) return undefined;
    const timer = window.setTimeout(() => {
      sendLater(text);
    }, delayMs);
    return () => {
      window.clearTimeout(timer);
    };
  }, [text, sent, delayMs]);

  return (
    // A row that holds it sets its flex basis: a basis here would become a height in a
    // column.
    <div className={cn('relative min-w-0 md:max-w-104', className)}>
      <Search
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-fg-muted"
      />
      <Input
        type="search"
        aria-label={label}
        placeholder={placeholder}
        autoComplete="off"
        maxLength={SEARCH_MAX_LENGTH}
        disabled={disabled}
        className="pl-10"
        value={text}
        onChange={(event) => {
          const next = event.target.value;
          setState((current) => ({ ...current, text: next }));
        }}
        onKeyDown={(event) => {
          if (event.key !== 'Enter') return;
          event.preventDefault();
          if (text !== sent) send(text);
        }}
      />
    </div>
  );
}

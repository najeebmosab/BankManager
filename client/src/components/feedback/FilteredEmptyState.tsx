import { SearchX } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { EmptyState } from './EmptyState';

export interface FilteredEmptyStateProps {
  onClear: () => void;
  title?: string;
  description?: string;
}

/** Records exist, but none match the current search and filters. */
export function FilteredEmptyState({
  onClear,
  title = 'No matching results',
  description = 'Nothing matches the current search and filters. Change or clear them to see more.',
}: FilteredEmptyStateProps) {
  return (
    <EmptyState
      icon={SearchX}
      title={title}
      description={description}
      actions={<Button onClick={onClear}>Clear search and filters</Button>}
    />
  );
}

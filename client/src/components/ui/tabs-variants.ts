import { cn } from '@/lib/utils';

export const tabListClass = 'flex flex-wrap gap-x-1';

export const tabClass = cn(
  'inline-flex min-h-11 items-center gap-1 border-b-2 border-transparent px-3',
  'font-medium text-fg-secondary no-underline',
  'aria-[current=page]:border-primary-hover aria-[current=page]:text-primary-soft-text',
  'data-[state=active]:border-primary-hover data-[state=active]:text-primary-soft-text',
);

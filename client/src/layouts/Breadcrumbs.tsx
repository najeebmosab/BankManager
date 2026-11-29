import { TextLink } from '@/components/ui/link';
import { cn } from '@/lib/utils';
import type { Crumb } from './route-handle';

export interface BreadcrumbsProps {
  /** Section, record, subview. The last entry is the current page. */
  items: readonly Crumb[];
}

/** Shown from 768px; below that, detail pages use the header back link. */
export function Breadcrumbs({ items }: BreadcrumbsProps) {
  if (items.length === 0) return null;

  return (
    <nav aria-label="Breadcrumb" className="hidden min-w-0 md:block">
      <ol className="flex items-center gap-2 whitespace-nowrap">
        {items.map((item, index) => {
          const current = index === items.length - 1;
          return (
            <li
              key={`${index}-${item.label}`}
              className={cn('flex items-center gap-2 text-fg-secondary', current && 'min-w-0')}
            >
              {index > 0 ? (
                <span aria-hidden="true" className="text-fg-muted">
                  /
                </span>
              ) : null}
              {!current && item.to !== undefined ? (
                <TextLink to={item.to} className="text-fg-secondary">
                  {item.label}
                </TextLink>
              ) : (
                <span
                  aria-current={current ? 'page' : undefined}
                  className={cn(current && 'truncate font-medium text-fg')}
                >
                  {item.label}
                </span>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

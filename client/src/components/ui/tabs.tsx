import { Tabs as Primitive } from 'radix-ui';
import type { ComponentProps } from 'react';
import { Link } from 'react-router';
import { formatCount } from '@/lib/money';
import type { PermissionKey } from '@/lib/permissions';
import { cn } from '@/lib/utils';
import { usePermittedItems } from './dropdown-menu-items';
import { tabClass, tabListClass } from './tabs-variants';

export interface LinkTab {
  to: string;
  label: string;
  /** The caller decides, because a tab may depend on the query string. */
  current: boolean;
  count?: number;
  permissions?: readonly PermissionKey[];
}

function TabCount({ count }: { count: number }) {
  return (
    <span className="rounded-full bg-neutral-soft px-2 text-xs text-neutral-text">
      {formatCount(count)}
    </span>
  );
}

/** Tabs that change the address. Tabs the person may not open are not shown. */
export function LinkTabs({
  label,
  items,
  className,
}: {
  label: string;
  items: readonly LinkTab[];
  className?: string;
}) {
  const permitted = usePermittedItems(items);
  if (permitted.length === 0) return null;

  return (
    <nav aria-label={label} className={cn('border-b border-border', className)}>
      <ul className={tabListClass}>
        {permitted.map((tab) => (
          <li key={tab.to}>
            <Link to={tab.to} aria-current={tab.current ? 'page' : undefined} className={tabClass}>
              {tab.label} {tab.count === undefined ? null : <TabCount count={tab.count} />}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

/** ARIA tabs for switching content without navigation (arrows, Home, End). */
export function Tabs(props: ComponentProps<typeof Primitive.Root>) {
  return <Primitive.Root {...props} />;
}

export function TabsList({ className, ...props }: ComponentProps<typeof Primitive.List>) {
  return (
    <Primitive.List className={cn(tabListClass, 'border-b border-border', className)} {...props} />
  );
}

export function TabsTrigger({
  className,
  children,
  count,
  ...props
}: ComponentProps<typeof Primitive.Trigger> & { count?: number }) {
  return (
    <Primitive.Trigger className={cn(tabClass, 'bg-transparent', className)} {...props}>
      {children} {count === undefined ? null : <TabCount count={count} />}
    </Primitive.Trigger>
  );
}

export function TabsContent({ className, ...props }: ComponentProps<typeof Primitive.Content>) {
  return <Primitive.Content className={cn('pt-4', className)} {...props} />;
}

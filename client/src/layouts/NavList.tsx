import { useId } from 'react';
import { NavLink } from 'react-router';
import { Tooltip } from '@/components/ui/tooltip';
import { useCan } from '@/lib/permissions';
import { cn } from '@/lib/utils';
import { navItemVariants } from './nav-variants';
import { type NavItem, visibleNavigation } from './navigation';

export interface NavListProps {
  /**
   * `sidebar` is an icon rail from 768px to 1023px, and from 1024px when `collapsed`.
   * `drawer` always shows labels.
   */
  variant: 'sidebar' | 'drawer';
  collapsed?: boolean;
  /** Names the landmark; give each list a different name when a page shows several. */
  label?: string;
}

/** The grouped navigation, limited to what the granted permissions allow. */
export function NavList({ variant, collapsed = false, label = 'Main' }: NavListProps) {
  const can = useCan();
  const id = useId();
  const sidebar = variant === 'sidebar';
  const hiddenInRail = sidebar && cn('max-lg:sr-only', collapsed && 'lg:sr-only');
  const rail = !sidebar ? 'never' : collapsed ? 'always' : 'tablet';

  const link = ({ label, to, icon: Icon }: NavItem) => (
    <NavLink to={to} end={to === '/'} className={navItemVariants({ rail })}>
      <Icon aria-hidden="true" />
      <span className={cn('truncate', hiddenInRail)}>{label}</span>
    </NavLink>
  );

  return (
    <nav
      aria-label={label}
      // It scrolls on short viewports instead of clipping items.
      className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-3 [@media(height<=40rem)]:gap-2"
    >
      {visibleNavigation(can).map((group, index) => (
        <div
          key={group.label}
          // The tablet rail separates the groups with a line; the collapsed desktop
          // sidebar keeps only the gap, as the prototype does.
          className={cn(
            sidebar &&
              'max-lg:not-first:border-t max-lg:not-first:border-sidebar-hover max-lg:not-first:pt-3',
          )}
        >
          <p
            id={`${id}-${index}`}
            className={cn(
              'mb-1 px-3 text-2xs font-semibold tracking-wide',
              'text-sidebar-muted uppercase',
              hiddenInRail,
            )}
          >
            {group.label}
          </p>
          <ul aria-labelledby={`${id}-${index}`}>
            {group.items.map((item) => (
              <li key={item.to}>
                {sidebar ? (
                  // Always mounted, so toggling never remounts a link; hidden by CSS
                  // while the labels are visible.
                  <Tooltip
                    content={item.label}
                    side="right"
                    {...(collapsed ? {} : { className: 'lg:hidden' })}
                  >
                    {link(item)}
                  </Tooltip>
                ) : (
                  link(item)
                )}
              </li>
            ))}
          </ul>
        </div>
      ))}
    </nav>
  );
}

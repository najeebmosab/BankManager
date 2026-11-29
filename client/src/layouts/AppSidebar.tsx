import { PanelLeftClose, PanelLeftOpen } from 'lucide-react';
import { Tooltip } from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';
import { Brand } from './Brand';
import { navItemVariants } from './nav-variants';
import { NavList } from './NavList';

export interface AppSidebarProps {
  bankName: string;
  /** The desktop choice. From 768px to 1023px the sidebar is always a rail. */
  collapsed: boolean;
  onToggle: () => void;
}

/** The 248px sidebar or 72px icon rail, from 768px. */
export function AppSidebar({ bankName, collapsed, onToggle }: AppSidebarProps) {
  const label = collapsed ? 'Expand sidebar' : 'Collapse sidebar';
  const Icon = collapsed ? PanelLeftOpen : PanelLeftClose;

  return (
    // The column keeps the dark surface down long pages, below the sticky sidebar.
    <div className="hidden bg-sidebar md:block">
      <aside
        aria-label="Primary"
        data-surface="dark"
        data-collapsed={collapsed}
        className="sticky top-0 z-(--z-sidebar) flex h-dvh flex-col text-sidebar-text-active"
      >
        <div
          className={cn(
            'flex h-(--layout-header-height) shrink-0 items-center gap-3 border-b',
            'border-sidebar-hover px-5 max-lg:justify-center max-lg:px-0',
            collapsed && 'lg:justify-center lg:px-0',
          )}
        >
          <Brand name={bankName} nameClassName={cn('max-lg:sr-only', collapsed && 'lg:sr-only')} />
        </div>
        <NavList variant="sidebar" collapsed={collapsed} />
        <div className="hidden shrink-0 p-3 lg:block">
          <Tooltip content={label} side="right" {...(collapsed ? {} : { className: 'lg:hidden' })}>
            <button
              type="button"
              aria-expanded={!collapsed}
              onClick={onToggle}
              className={navItemVariants({ rail: collapsed ? 'always' : 'never' })}
            >
              <Icon aria-hidden="true" />
              <span className={cn('truncate', collapsed && 'sr-only')}>{label}</span>
            </button>
          </Tooltip>
        </div>
      </aside>
    </div>
  );
}

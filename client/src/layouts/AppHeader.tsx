import { Menu } from 'lucide-react';
import type { ReactNode } from 'react';
import { IconButton } from '@/components/ui/icon-button';
import { Brand } from './Brand';
import { Breadcrumbs } from './Breadcrumbs';
import type { Crumb } from './route-handle';

export interface AppHeaderProps {
  bankName: string;
  crumbs: readonly Crumb[];
  drawerOpen: boolean;
  drawerId: string;
  onOpenDrawer: () => void;
  /** The user menu. Page actions never go here. */
  children: ReactNode;
}

export function AppHeader({
  bankName,
  crumbs,
  drawerOpen,
  drawerId,
  onOpenDrawer,
  children,
}: AppHeaderProps) {
  return (
    <header className="sticky top-0 z-(--z-header) flex h-(--layout-header-height) items-center gap-3 border-b border-border bg-surface px-4 md:px-6 lg:px-8">
      {/* Touch screens cannot hover the rail, so it has this button up to 1023px. */}
      <IconButton
        label="Open navigation"
        aria-haspopup="dialog"
        aria-expanded={drawerOpen}
        aria-controls={drawerOpen ? drawerId : undefined}
        onClick={onOpenDrawer}
        className="lg:hidden"
      >
        <Menu aria-hidden="true" />
      </IconButton>
      <div className="flex min-w-0 items-center gap-2 md:hidden">
        <Brand name={bankName} />
      </div>
      <Breadcrumbs items={crumbs} />
      <div className="ml-auto shrink-0">{children}</div>
    </header>
  );
}

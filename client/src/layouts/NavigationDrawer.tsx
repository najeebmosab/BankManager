import { X } from 'lucide-react';
import { useEffect, useEffectEvent } from 'react';
import { IconButton } from '@/components/ui/icon-button';
import { Sheet, SheetClose, SheetContent, SheetTitle } from '@/components/ui/sheet';
import { Brand } from './Brand';
import { NavList } from './NavList';

/** From this width the full sidebar is shown and the menu button is gone. */
const FULL_SIDEBAR_QUERY = '(min-width: 64rem)';

export interface NavigationDrawerProps {
  open: boolean;
  onClose: () => void;
  bankName: string;
  /** Return `false` when the page changed, so focus stays on its heading. */
  shouldRestoreFocus?: (() => boolean) | undefined;
  id?: string;
}

/** The labelled navigation as a modal drawer: 280px, at most the viewport minus 48px. */
export function NavigationDrawer({
  open,
  onClose,
  bankName,
  shouldRestoreFocus,
  id,
}: NavigationDrawerProps) {
  const closeWhenWide = useEffectEvent((wide: boolean) => {
    if (wide) onClose();
  });

  useEffect(() => {
    if (!open || typeof window.matchMedia !== 'function') return undefined;
    const query = window.matchMedia(FULL_SIDEBAR_QUERY);
    const onChange = (event: MediaQueryListEvent) => {
      closeWhenWide(event.matches);
    };
    query.addEventListener('change', onChange);
    return () => {
      query.removeEventListener('change', onChange);
    };
  }, [open]);

  return (
    <Sheet
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
    >
      <SheetContent
        {...(id === undefined ? {} : { id })}
        side="left"
        data-surface="dark"
        aria-describedby={undefined}
        shouldRestoreFocus={shouldRestoreFocus}
        className="w-[min(var(--layout-drawer-width),calc(100vw-3rem))] overflow-hidden bg-sidebar text-sidebar-text-active"
      >
        <SheetTitle className="sr-only">Navigation</SheetTitle>
        <div className="flex shrink-0 items-center gap-2 pt-3 pr-3 pl-4">
          <Brand name={bankName} />
          <SheetClose asChild>
            <IconButton
              label="Close navigation"
              tooltip={false}
              data-autofocus=""
              className="ml-auto text-sidebar-text enabled:hover:bg-sidebar-hover"
            >
              <X aria-hidden="true" />
            </IconButton>
          </SheetClose>
        </div>
        <NavList variant="drawer" />
      </SheetContent>
    </Sheet>
  );
}

import { Ellipsis } from 'lucide-react';
import { DropdownMenu as Primitive } from 'radix-ui';
import { type ComponentProps, type ReactElement, type ReactNode, useContext } from 'react';
import { Link } from 'react-router';
import { cn } from '@/lib/utils';
import { type MenuItem, usePermittedItems } from './dropdown-menu-items';
import { IconButton } from './icon-button';
import { usePopupContainer, useTriggerElement } from './popup-container';
import { MenuPopupContext } from './popup-context';

const ignore = () => {};

/**
 * Non-modal, as in the approved prototype: a press outside closes the menu and reaches
 * its target. The page is never hidden from assistive technology while a menu is open.
 */
export function DropdownMenu({ modal = false, ...props }: ComponentProps<typeof Primitive.Root>) {
  const popup = usePopupContainer('menu');
  return (
    <MenuPopupContext value={popup}>
      <Primitive.Root modal={modal} {...props} />
    </MenuPopupContext>
  );
}

export function DropdownMenuTrigger({ ref, ...props }: ComponentProps<typeof Primitive.Trigger>) {
  const popup = useContext(MenuPopupContext);
  const triggerRef = useTriggerElement(ref, popup?.remember ?? ignore);
  return <Primitive.Trigger ref={triggerRef} {...props} />;
}

export function DropdownMenuContent({
  className,
  align = 'end',
  sideOffset = 4,
  ...props
}: ComponentProps<typeof Primitive.Content>) {
  const popup = useContext(MenuPopupContext);
  return (
    <Primitive.Portal container={popup?.container}>
      <Primitive.Content
        align={align}
        sideOffset={sideOffset}
        collisionPadding={16}
        className={cn(
          // Above dialogs, because a menu may be opened inside one.
          'z-(--z-toast) max-h-(--radix-dropdown-menu-content-available-height) min-w-52',
          'max-w-[calc(100vw-2rem)] animate-menu overflow-y-auto rounded-control border',
          'border-border bg-surface p-1 text-left text-fg elevation-md',
          className,
        )}
        {...props}
      />
    </Primitive.Portal>
  );
}

export function DropdownMenuItem({
  className,
  destructive = false,
  ...props
}: ComponentProps<typeof Primitive.Item> & { destructive?: boolean }) {
  return (
    <Primitive.Item
      className={cn(
        'flex min-h-10 w-full cursor-pointer items-center gap-2 rounded-sm px-3 no-underline',
        'select-none touch:min-h-11 [&_.lucide]:size-4',
        'data-disabled:cursor-not-allowed data-disabled:text-fg-muted',
        destructive
          ? 'text-danger-text data-highlighted:bg-danger-soft data-highlighted:text-danger-strong'
          : 'data-highlighted:bg-primary-soft data-highlighted:text-primary-soft-text',
        className,
      )}
      {...props}
    />
  );
}

/** Non-interactive block above the items, for example the signed-in person. */
export function DropdownMenuHeader({
  className,
  ...props
}: ComponentProps<typeof Primitive.Label>) {
  return (
    <Primitive.Label
      className={cn('mb-1 flex flex-col border-b border-border px-3 pt-2 pb-3', className)}
      {...props}
    />
  );
}

export interface ActionMenuProps {
  /** Names the default trigger, for example "Actions for Dana Levi". */
  label: string;
  items: readonly MenuItem[];
  /** Custom trigger element; it must name itself. Defaults to an ellipsis icon button. */
  trigger?: ReactElement;
  header?: ReactNode;
  align?: 'start' | 'end';
  side?: 'top' | 'bottom';
}

/**
 * Row actions and other menus. Items without the permission are left out, and with no
 * permitted item there is no trigger at all. Never the only way to open a record.
 */
export function ActionMenu({
  label,
  items,
  trigger,
  header,
  align = 'end',
  side = 'bottom',
}: ActionMenuProps) {
  const permitted = usePermittedItems(items);
  if (permitted.length === 0) return null;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        {trigger ?? (
          <IconButton label={label}>
            <Ellipsis aria-hidden="true" />
          </IconButton>
        )}
      </DropdownMenuTrigger>
      <DropdownMenuContent align={align} side={side}>
        {header ? <DropdownMenuHeader>{header}</DropdownMenuHeader> : null}
        {permitted.map((item) => {
          const Icon = item.icon;
          const content = (
            <>
              {Icon ? <Icon aria-hidden="true" /> : null}
              <span>{item.label}</span>
            </>
          );
          const shared = {
            destructive: item.destructive ?? false,
            disabled: item.disabled ?? false,
          };
          return item.to === undefined || shared.disabled ? (
            <DropdownMenuItem key={item.id} {...shared} onSelect={item.onSelect}>
              {content}
            </DropdownMenuItem>
          ) : (
            <DropdownMenuItem key={item.id} {...shared} asChild>
              <Link to={item.to}>{content}</Link>
            </DropdownMenuItem>
          );
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

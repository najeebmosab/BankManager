import { ChevronDown, KeyRound, LogOut, UserRound } from 'lucide-react';
import { useRef } from 'react';
import { Link, useLocation } from 'react-router';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuHeader,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { PROFILE_PATH } from './navigation';
import type { ShellSession } from './shell-session';

export interface UserMenuProps {
  user: Omit<ShellSession, 'bankName'>;
  onSignOut: () => void;
}

/** Changing the password is a dialog over the profile page, so both open that page. */
const PAGE_ITEMS = [
  { label: 'My profile', icon: UserRound, to: PROFILE_PATH },
  { label: 'Change password', icon: KeyRound, to: PROFILE_PATH },
] as const;

export function UserMenu({ user, onSignOut }: UserMenuProps) {
  const { pathname } = useLocation();
  const leaving = useRef(false);
  const name = `${user.firstName} ${user.lastName}`;
  const initials = `${user.firstName.charAt(0)}${user.lastName.charAt(0)}`.toUpperCase();

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          // Starts with the visible initials (label in name).
          aria-label={`${initials}, ${name} ${user.roleName}, account menu`}
          className="flex min-h-11 items-center gap-2 rounded-control border-0 bg-transparent px-2 py-1 hover:bg-surface-hover"
        >
          <span
            aria-hidden="true"
            className="grid size-8 shrink-0 place-items-center rounded-full bg-primary-soft text-xs font-semibold text-primary-soft-text"
          >
            {initials}
          </span>{' '}
          <span className="hidden flex-col text-left leading-(--font-leading-xs) sm:flex">
            <strong className="font-semibold">{name}</strong>{' '}
            <span className="text-xs/(--font-leading-xs) text-fg-muted">{user.roleName}</span>
          </span>
          <ChevronDown aria-hidden="true" className="size-4" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        onCloseAutoFocus={(event) => {
          // On the way to another page, focus belongs to its heading, not the trigger.
          if (leaving.current) event.preventDefault();
          leaving.current = false;
        }}
      >
        <DropdownMenuHeader className="wrap-anywhere">
          <strong className="font-semibold">{name}</strong>
          <span className="text-xs text-fg-muted">{user.email}</span>
          <span className="text-xs text-fg-muted">{user.roleName}</span>
        </DropdownMenuHeader>
        {PAGE_ITEMS.map(({ label, icon: Icon, to }) => (
          <DropdownMenuItem
            key={label}
            asChild
            onSelect={() => {
              leaving.current = pathname !== to;
            }}
          >
            <Link to={to}>
              <Icon aria-hidden="true" />
              <span>{label}</span>
            </Link>
          </DropdownMenuItem>
        ))}
        <DropdownMenuItem onSelect={onSignOut}>
          <LogOut aria-hidden="true" />
          <span>Sign out</span>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

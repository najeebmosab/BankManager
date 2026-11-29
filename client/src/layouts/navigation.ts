/**
 * Approved navigation (docs/design/information-architecture/navigation.md). Visibility
 * comes from permission keys only, never from role names. This is presentation, not a
 * security control.
 */
import {
  ArrowLeftRight,
  Briefcase,
  ChartColumn,
  LayoutDashboard,
  type LucideIcon,
  ScrollText,
  Settings,
  ShieldCheck,
  Users,
  Wallet,
} from 'lucide-react';
import { type PermissionKey, useCan } from '@/lib/permissions';

export interface NavItem {
  label: string;
  to: string;
  icon: LucideIcon;
  permission: PermissionKey;
}

export interface NavGroup {
  label: string;
  items: readonly NavItem[];
}

export const PROFILE_PATH = '/profile';

export const NAVIGATION: readonly NavGroup[] = [
  {
    label: 'Workspace',
    items: [
      { label: 'Overview', to: '/', icon: LayoutDashboard, permission: 'dashboard.view' },
      { label: 'Customers', to: '/customers', icon: Users, permission: 'customers.view' },
      { label: 'Accounts', to: '/accounts', icon: Wallet, permission: 'accounts.view' },
      {
        label: 'Transactions',
        to: '/transactions',
        icon: ArrowLeftRight,
        permission: 'transactions.view',
      },
    ],
  },
  {
    label: 'Administration',
    items: [
      { label: 'Employees', to: '/employees', icon: Briefcase, permission: 'employees.view' },
      { label: 'Roles & Permissions', to: '/roles', icon: ShieldCheck, permission: 'roles.view' },
    ],
  },
  {
    label: 'System',
    items: [
      { label: 'Reports', to: '/reports', icon: ChartColumn, permission: 'reports.view' },
      { label: 'Audit Logs', to: '/audit-logs', icon: ScrollText, permission: 'auditLogs.view' },
      { label: 'Settings', to: '/settings', icon: Settings, permission: 'settings.manage' },
    ],
  },
];

type Can = (permission: PermissionKey) => boolean;

/** Items the person may open; a group with none is left out. */
export function visibleNavigation(can: Can): NavGroup[] {
  return NAVIGATION.map((group) => ({
    ...group,
    items: group.items.filter((item) => can(item.permission)),
  })).filter((group) => group.items.length > 0);
}

/** The first permitted item, otherwise the profile. */
export function landingPath(can: Can): string {
  return visibleNavigation(can)[0]?.items[0]?.to ?? PROFILE_PATH;
}

export function useLandingPath(): string {
  return landingPath(useCan());
}

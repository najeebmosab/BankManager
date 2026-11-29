import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { TextLink } from '@/components/ui/link';
import { NavigationDrawer } from '@/layouts/NavigationDrawer';
import { NavList } from '@/layouts/NavList';
import { UserMenu } from '@/layouts/UserMenu';
import { PERMISSION_KEYS, PermissionContext, type PermissionKey } from '@/lib/permissions';
import { Demo } from '../Demo';

const ALL: ReadonlySet<PermissionKey> = new Set(PERMISSION_KEYS);
const FEW: ReadonlySet<PermissionKey> = new Set([
  'customers.view',
  'accounts.view',
  'reports.view',
]);
const NAVIGATION_EXAMPLES = [
  { id: 'all', label: 'Example navigation, every permission', granted: ALL },
  { id: 'few', label: 'Example navigation, few permissions', granted: FEW },
] as const;

/** `?permissions=` is honoured by the development shell only. */
const PREVIEWS = [
  { label: 'Every permission', to: '/?permissions=all' },
  {
    label: 'Workspace only (empty groups disappear)',
    to: '/?permissions=dashboard.view,customers.view,accounts.view,transactions.view',
  },
  {
    label: 'No Overview (lands on the first permitted page)',
    to: '/?permissions=accounts.view,reports.view',
  },
  { label: 'No permission (lands on the profile)', to: '/?permissions=' },
  { label: 'Refused page (403)', to: '/settings?permissions=customers.view' },
  { label: 'Detail page', to: '/customers/example?permissions=all' },
  { label: 'Unknown address (404)', to: '/no-such-page?permissions=all' },
] as const;

export default function ApplicationShellSection() {
  const [signOuts, setSignOuts] = useState(0);
  const [drawerOpen, setDrawerOpen] = useState(false);

  return (
    <>
      <Demo title="Shell previews">
        <ul className="flex flex-col gap-1">
          {PREVIEWS.map((preview) => (
            <li key={preview.to}>
              <TextLink to={preview.to}>{preview.label}</TextLink>
            </li>
          ))}
        </ul>
      </Demo>
      <Demo title="Navigation by permission">
        <div className="flex flex-wrap items-start gap-4">
          {NAVIGATION_EXAMPLES.map(({ id, label, granted }) => (
            <PermissionContext key={id} value={granted}>
              <div
                data-surface="dark"
                className="flex w-(--layout-sidebar-expanded) flex-col rounded-card bg-sidebar text-sidebar-text-active"
              >
                <NavList variant="drawer" label={label} />
              </div>
            </PermissionContext>
          ))}
        </div>
      </Demo>
      <Demo title="Navigation drawer">
        <div>
          <Button
            aria-haspopup="dialog"
            onClick={() => {
              setDrawerOpen(true);
            }}
          >
            Open navigation drawer
          </Button>
        </div>
        <p className="text-xs text-fg-muted">It closes itself when the window grows past 1024px.</p>
        <PermissionContext value={ALL}>
          <NavigationDrawer
            open={drawerOpen}
            bankName="BankManager Demo"
            onClose={() => {
              setDrawerOpen(false);
            }}
          />
        </PermissionContext>
      </Demo>
      <Demo title="User menu">
        <div>
          <UserMenu
            user={{
              firstName: 'Sample',
              lastName: 'Employee',
              email: 'sample.employee@bank.example',
              roleName: 'Example role',
            }}
            onSignOut={() => {
              setSignOuts((count) => count + 1);
            }}
          />
        </div>
        <p role="status" className="text-sm text-fg-muted">
          Sign out chosen {signOuts} times (simulated).
        </p>
      </Demo>
    </>
  );
}

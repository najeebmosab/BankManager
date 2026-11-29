import { Eye, Info, KeyRound, Pencil, RefreshCw, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Demo } from '@/showcase/Demo';
import { Button } from '@/components/ui/button';
import { ActionMenu } from '@/components/ui/dropdown-menu';
import type { MenuItem } from '@/components/ui/dropdown-menu-items';
import { IconButton } from '@/components/ui/icon-button';
import { BackLink, RowLink, TextLink } from '@/components/ui/link';
import { LiveRegion } from '@/components/ui/live-region';
import { PermissionGate } from '@/components/ui/permission-gate';
import { LinkTabs, Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Tooltip } from '@/components/ui/tooltip';
import { PermissionContext, type PermissionKey } from '@/lib/permissions';

const GRANTED: ReadonlySet<PermissionKey> = new Set(['employees.view', 'employees.update']);

export default function ActionsSection() {
  const [last, setLast] = useState('');
  const items: MenuItem[] = [
    { id: 'view', label: 'View employee', icon: Eye, to: '/showcase/actions' },
    {
      id: 'edit',
      label: 'Edit details',
      icon: Pencil,
      permissions: ['employees.update'],
      onSelect: () => {
        setLast('Edit details chosen (simulated)');
      },
    },
    {
      id: 'role',
      label: 'Change role (not permitted, hidden)',
      icon: KeyRound,
      permissions: ['employees.assignRole'],
      onSelect: () => {
        setLast('Change role chosen (simulated)');
      },
    },
    {
      id: 'deactivate',
      label: 'Deactivate',
      icon: Trash2,
      destructive: true,
      onSelect: () => {
        setLast('Deactivate chosen (simulated)');
      },
    },
  ];

  return (
    <PermissionContext value={GRANTED}>
      <Demo title="Icon buttons and tooltip">
        <div className="flex flex-wrap items-center gap-2">
          <IconButton label="Refresh">
            <RefreshCw aria-hidden="true" />
          </IconButton>
          <IconButton label="Edit" size="sm">
            <Pencil aria-hidden="true" />
          </IconButton>
          <IconButton label="Unavailable" disabled>
            <Info aria-hidden="true" />
          </IconButton>
          <Tooltip content="Dates are shown in Asia/Jerusalem time.">
            <Button>Button with tooltip</Button>
          </Tooltip>
        </div>
      </Demo>
      <Demo title="Links">
        <BackLink to="/showcase/actions">Back to customers</BackLink>
        <p>
          <TextLink to="/showcase/actions">Open the account history</TextLink>
        </p>
        <div className="group/row rounded-control p-2 hover:bg-primary-soft">
          <RowLink to="/showcase/actions">Dana Example</RowLink>
        </div>
      </Demo>
      <Demo title="Menus">
        <div className="flex flex-wrap items-center gap-4">
          <ActionMenu label="Actions for Dana Example" items={items} align="start" />
          <ActionMenu
            label="Open menu"
            items={items}
            trigger={<Button>Menu with header</Button>}
            header={
              <>
                <strong>Dana Example</strong>
                <span className="text-xs text-fg-muted">dana@example.test</span>
              </>
            }
            align="start"
          />
        </div>
        <LiveRegion visuallyHidden={false} className="text-sm text-fg-secondary">
          {last}
        </LiveRegion>
        <PermissionGate permissions={['employees.create']}>
          <Button>Hidden without employees.create</Button>
        </PermissionGate>
        <PermissionGate permissions={['employees.update']}>
          <p className="text-sm">Shown because employees.update is granted.</p>
        </PermissionGate>
      </Demo>
      <Demo title="Link tabs">
        <LinkTabs
          label="Customer sections"
          items={[
            { to: '/showcase/actions', label: 'Details', current: true },
            { to: '/showcase/actions?tab=accounts', label: 'Accounts', current: false, count: 3 },
            { to: '/showcase/actions?tab=history', label: 'History', current: false, count: 1204 },
          ]}
        />
      </Demo>
      <Demo title="Content tabs">
        <Tabs defaultValue="table">
          <TabsList aria-label="Result views">
            <TabsTrigger value="table">Table</TabsTrigger>
            <TabsTrigger value="summary" count={12}>
              Summary
            </TabsTrigger>
          </TabsList>
          <TabsContent value="table">Synthetic table view.</TabsContent>
          <TabsContent value="summary">Synthetic summary view.</TabsContent>
        </Tabs>
      </Demo>
    </PermissionContext>
  );
}

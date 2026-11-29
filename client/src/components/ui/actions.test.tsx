import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Dialog } from 'radix-ui';
import type { ReactNode } from 'react';
import { MemoryRouter } from 'react-router';
import { describe, expect, it, vi } from 'vitest';
import { PermissionContext, type PermissionKey } from '@/lib/permissions';
import { ActionMenu } from './dropdown-menu';
import type { MenuItem } from './dropdown-menu-items';
import { IconButton } from './icon-button';
import { BackLink } from './link';
import { PermissionGate } from './permission-gate';
import { LinkTabs, Tabs, TabsContent, TabsList, TabsTrigger } from './tabs';
import { TooltipProvider } from './tooltip';

// Floating content is measured with ResizeObserver, which jsdom does not provide.
class ResizeObserverStub {
  observe = vi.fn();
  unobserve = vi.fn();
  disconnect = vi.fn();
}
vi.stubGlobal('ResizeObserver', ResizeObserverStub);

function renderWith(ui: ReactNode, granted: PermissionKey[] = []) {
  return render(
    <MemoryRouter>
      <PermissionContext value={new Set(granted)}>{ui}</PermissionContext>
    </MemoryRouter>,
  );
}

describe('IconButton', () => {
  it('is named, shows a tooltip on keyboard focus without a provider, and runs its action', async () => {
    const onClick = vi.fn();
    render(<IconButton label="Refresh" onClick={onClick} />);
    const button = screen.getByRole('button', { name: 'Refresh' });

    await userEvent.tab();
    expect(button).toHaveFocus();
    expect(await screen.findByRole('tooltip')).toHaveTextContent('Refresh');
    await userEvent.keyboard('{Escape}');
    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();
    await userEvent.keyboard('{Enter}');

    expect(button).toHaveAttribute('type', 'button');
    expect(onClick).toHaveBeenCalledOnce();
  });

  it('works under an app provider and can turn the tooltip off', async () => {
    render(
      <TooltipProvider>
        <IconButton label="Close" tooltip={false} />
      </TooltipProvider>,
    );

    await userEvent.tab();

    expect(screen.queryByRole('tooltip')).not.toBeInTheDocument();
  });

  it('works as a Radix asChild trigger and receives focus back', async () => {
    render(
      <Dialog.Root>
        <Dialog.Trigger asChild>
          <IconButton label="Open details" />
        </Dialog.Trigger>
        <Dialog.Portal>
          <Dialog.Content aria-describedby={undefined}>
            <Dialog.Title>Details</Dialog.Title>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>,
    );
    const trigger = screen.getByRole('button', { name: 'Open details' });

    await userEvent.click(trigger);
    expect(screen.getByRole('dialog', { name: 'Details' })).toBeInTheDocument();
    await userEvent.keyboard('{Escape}');

    expect(trigger).toHaveFocus();
  });
});

describe('ActionMenu', () => {
  const onEdit = vi.fn();
  const items: MenuItem[] = [
    { id: 'edit', label: 'Edit', permissions: ['employees.update'], onSelect: onEdit },
    {
      id: 'deactivate',
      label: 'Deactivate',
      destructive: true,
      permissions: ['employees.manageStatus'],
      onSelect: vi.fn(),
    },
    { id: 'view', label: 'View', permissions: ['employees.view'], to: '/employees/1' },
  ];

  it('has no trigger when nothing is permitted', () => {
    renderWith(<ActionMenu label="Actions for Dana" items={items} />);

    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('lists only permitted items, works by keyboard, and returns focus', async () => {
    renderWith(<ActionMenu label="Actions for Dana" items={items} />, [
      'employees.update',
      'employees.view',
    ]);
    const trigger = screen.getByRole('button', { name: 'Actions for Dana' });
    expect(trigger).toHaveAttribute('aria-expanded', 'false');

    trigger.focus();
    await userEvent.keyboard('{Enter}');

    expect(screen.getAllByRole('menuitem')).toHaveLength(2);
    expect(screen.queryByRole('menuitem', { name: 'Deactivate' })).not.toBeInTheDocument();
    expect(screen.getByRole('menuitem', { name: 'View' })).toHaveAttribute('href', '/employees/1');
    expect(screen.getByRole('menuitem', { name: 'Edit' })).toHaveFocus();
    await userEvent.keyboard('{End}');
    expect(screen.getByRole('menuitem', { name: 'View' })).toHaveFocus();
    await userEvent.keyboard('{Home}{Enter}');

    expect(onEdit).toHaveBeenCalledOnce();
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
  });
});

describe('PermissionGate', () => {
  const gate = (
    <PermissionGate permissions={['accounts.view', 'accounts.close']}>
      <p>Close account</p>
    </PermissionGate>
  );

  it('renders nothing unless every permission is granted', () => {
    const { container } = renderWith(gate, ['accounts.view']);

    expect(container).toBeEmptyDOMElement();
  });

  it('renders its content with the permissions', () => {
    renderWith(gate, ['accounts.view', 'accounts.close']);

    expect(screen.getByText('Close account')).toBeInTheDocument();
  });
});

describe('links and tabs', () => {
  it('renders a back link to the parent', () => {
    renderWith(<BackLink to="/customers">Customers</BackLink>);

    expect(screen.getByRole('link', { name: 'Customers' })).toHaveAttribute('href', '/customers');
  });

  it('marks the current link tab and hides tabs without permission', () => {
    renderWith(
      <LinkTabs
        label="Reports"
        items={[
          { to: '/a', label: 'Activity', current: true, count: 1200 },
          { to: '/b', label: 'Audit', current: false, permissions: ['auditLogs.view'] },
        ]}
      />,
    );

    expect(screen.getByRole('navigation', { name: 'Reports' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Activity 1,200' })).toHaveAttribute(
      'aria-current',
      'page',
    );
    expect(screen.queryByRole('link', { name: 'Audit' })).not.toBeInTheDocument();
  });

  it('switches content tabs with the arrow keys', async () => {
    render(
      <Tabs defaultValue="one">
        <TabsList aria-label="Views">
          <TabsTrigger value="one">One</TabsTrigger>
          <TabsTrigger value="two">Two</TabsTrigger>
        </TabsList>
        <TabsContent value="one">First panel</TabsContent>
        <TabsContent value="two">Second panel</TabsContent>
      </Tabs>,
    );

    await userEvent.tab();
    await userEvent.keyboard('{ArrowRight}');

    expect(screen.getByRole('tab', { name: 'Two' })).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('tabpanel')).toHaveTextContent('Second panel');
  });
});

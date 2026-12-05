import { render, screen } from '@testing-library/react';
import { createMemoryRouter } from 'react-router';
import { RouterProvider } from 'react-router/dom';
import { describe, expect, it } from 'vitest';
import { PermissionContext } from '@/lib/permissions';
import { SECTION_PAGES } from './app-pages';
import type { RouteHandle } from './route-handle';
import { useShellRoute } from './use-shell-route';

function Probe() {
  const route = useShellRoute();
  return (
    <>
      <h1>{route.title}</h1>
      <ol>
        {route.crumbs.map((crumb) => (
          <li key={crumb.label}>
            {crumb.label}
            {crumb.to ? ` -> ${crumb.to}` : ''}
          </li>
        ))}
      </ol>
    </>
  );
}

const rolesHandle = SECTION_PAGES.find(({ path }) => path === '/roles')?.handle;

function renderAt(entry: string, handle: RouteHandle, path = '/roles') {
  const router = createMemoryRouter([{ path, element: <Probe />, handle }], {
    initialEntries: [entry],
  });
  render(
    <PermissionContext.Provider value={new Set(['roles.view', 'reports.view'])}>
      <RouterProvider router={router} />
    </PermissionContext.Provider>,
  );
}

describe('shell route views (ROL-03 breadcrumb)', () => {
  it('declares the permission matrix as a view of Roles & Permissions', () => {
    expect(rolesHandle?.views).toEqual([
      { param: 'role', title: 'Role details' },
      { param: 'view', value: 'matrix', title: 'Permission matrix' },
    ]);
  });

  it('links the section crumb back to the page when the view is shown', () => {
    if (!rolesHandle) throw new Error('The roles page is missing.');
    renderAt('/roles?view=matrix', rolesHandle);

    expect(screen.getByRole('heading', { name: 'Permission matrix' })).toBeInTheDocument();
    expect(screen.getAllByRole('listitem').map((item) => item.textContent)).toEqual([
      'Roles & Permissions -> /roles',
      'Permission matrix',
    ]);
  });

  it('lets a role details view win over the matrix, as the page does', () => {
    if (!rolesHandle) throw new Error('The roles page is missing.');
    renderAt('/roles?role=0123456789abcdef01234567&view=matrix', rolesHandle);

    expect(screen.getByRole('heading', { name: 'Role details' })).toBeInTheDocument();
    expect(screen.getAllByRole('listitem').map((item) => item.textContent)).toEqual([
      'Roles & Permissions -> /roles',
      'Role details',
    ]);
  });

  it('keeps the plain crumb for the page itself and for an unknown view', () => {
    if (!rolesHandle) throw new Error('The roles page is missing.');
    renderAt('/roles?view=other', rolesHandle);

    expect(screen.getByRole('heading', { name: 'Roles & Permissions' })).toBeInTheDocument();
    expect(screen.getAllByRole('listitem').map((item) => item.textContent)).toEqual([
      'Roles & Permissions',
    ]);
  });
});

const reportsHandle = SECTION_PAGES.find(({ path }) => path === '/reports')?.handle;

describe('shell route views (RPT-01 to 04 breadcrumb)', () => {
  it.each([
    ['/reports', 'Financial report', 'Financial'],
    ['/reports?report=other', 'Financial report', 'Financial'],
    ['/reports?report=customers&from=2026-11-01', 'Customer statistics', 'Customers'],
    ['/reports?report=accounts', 'Account statistics', 'Accounts'],
    ['/reports?report=employees', 'Employee activity', 'Employee activity'],
  ])('shows %s as "Reports / %s"', (entry, title, crumb) => {
    if (!reportsHandle) throw new Error('The reports page is missing.');
    renderAt(entry, reportsHandle, '/reports');

    expect(screen.getByRole('heading', { name: title })).toBeInTheDocument();
    expect(screen.getAllByRole('listitem').map((item) => item.textContent)).toEqual([
      'Reports -> /reports',
      crumb,
    ]);
  });
});

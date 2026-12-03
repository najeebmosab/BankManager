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

function renderAt(entry: string, handle: RouteHandle) {
  const router = createMemoryRouter([{ path: '/roles', element: <Probe />, handle }], {
    initialEntries: [entry],
  });
  render(
    <PermissionContext.Provider value={new Set(['roles.view'])}>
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

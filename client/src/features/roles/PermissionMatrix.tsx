import { Check } from 'lucide-react';
import type { ReactNode } from 'react';
import { bodyCellClasses, headerCellClasses } from '@/components/data-table/data-table-classes';
import { ErrorState } from '@/components/feedback/ErrorState';
import { LoadingSkeleton } from '@/components/feedback/LoadingSkeleton';
import { Alert } from '@/components/ui/alert';
import { Card } from '@/components/ui/card';
import { TextLink } from '@/components/ui/link';
import { PageHeader } from '@/layouts/PageHeader';
import { ApiError } from '@/lib/api-error';
import { ALL_ROLES_PAGE_SIZE, useAllRoles, usePermissionCatalog } from './role-api';
import { groupByModule, type Permission, type Role } from './role-model';

export interface PermissionMatrixProps {
  tabs: ReactNode;
  createButton: ReactNode;
}

/** Labelled images: visually hidden text would escape the scroll region. */
function Mark({ granted }: { granted: boolean }) {
  return granted ? (
    <span role="img" aria-label="Granted" className="inline-flex text-fg">
      <Check aria-hidden="true" className="size-4" />
    </span>
  ) : (
    <span role="img" aria-label="Not granted" className="text-fg-muted">
      —
    </span>
  );
}

function ModuleTable({
  module,
  permissions,
  roles,
}: {
  module: string;
  permissions: readonly Permission[];
  roles: readonly Role[];
}) {
  const label = `${module} permissions by role`;
  return (
    <Card title={module} flush>
      {/* Each table scrolls inside its own focusable region; the page does not. */}
      {/* `relative` keeps the screen-reader caption from widening the page; the container
          lets the shared cells tighten their gutters on narrow cards, as in the data table. */}
      <div
        role="region"
        aria-label={label}
        tabIndex={0}
        className="@container/table relative overflow-x-auto rounded-[inherit]"
      >
        {/* The shared table cells of the approved design (Stage 03B), as in the reference. */}
        <table className="w-full border-collapse">
          <caption className="sr-only">{label}</caption>
          <thead>
            <tr>
              <th scope="col" className={headerCellClasses()}>
                Permission
              </th>
              {roles.map((role) => (
                <th key={role.id} scope="col" className={headerCellClasses()}>
                  <TextLink to={`/roles?role=${encodeURIComponent(role.id)}`}>{role.name}</TextLink>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {permissions.map((permission) => (
              <tr key={permission.key} className="last:*:border-b-0">
                <th scope="row" className={bodyCellClasses()}>
                  {permission.name}
                </th>
                {roles.map((role) => (
                  <td key={role.id} className={bodyCellClasses()}>
                    <Mark granted={role.permissionKeys.some((key) => key === permission.key)} />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
}

/** ROL-03 at /roles?view=matrix: read-only. */
export function PermissionMatrix({ tabs, createButton }: PermissionMatrixProps) {
  const roles = useAllRoles();
  const catalog = usePermissionCatalog();
  const failed = roles.isError ? roles.error : catalog.isError ? catalog.error : null;

  const content = () => {
    if (failed) {
      return (
        <Card>
          <ErrorState
            title="The permission matrix could not be loaded"
            requestId={failed instanceof ApiError ? failed.requestId : undefined}
            retrying={roles.isFetching || catalog.isFetching}
            onRetry={() => {
              if (roles.isError) void roles.refetch();
              if (catalog.isError) void catalog.refetch();
            }}
          />
        </Card>
      );
    }
    if (!roles.data || !catalog.data) return <LoadingSkeleton count={10} />;
    const shown = roles.data;
    return (
      <>
        {shown.length >= ALL_ROLES_PAGE_SIZE ? (
          <Alert tone="warning">
            <p>Only the first {ALL_ROLES_PAGE_SIZE} roles by name are shown.</p>
          </Alert>
        ) : null}
        {groupByModule(catalog.data).map(({ module, permissions }) => (
          <ModuleTable key={module} module={module} permissions={permissions} roles={shown} />
        ))}
      </>
    );
  };

  return (
    <>
      <PageHeader
        title="Permission matrix"
        subtitle="Read-only comparison of every role. Edit a role to change it."
        actions={createButton}
      />
      {tabs}
      {content()}
    </>
  );
}

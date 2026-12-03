import { Pencil, SearchX, Trash2 } from 'lucide-react';
import { Link } from 'react-router';
import { DescriptionList } from '@/components/data-display/DescriptionList';
import { EmptyState } from '@/components/feedback/EmptyState';
import { ErrorState } from '@/components/feedback/ErrorState';
import { LoadingSkeleton } from '@/components/feedback/LoadingSkeleton';
import { Alert } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { TextLink } from '@/components/ui/link';
import { PageHeader } from '@/layouts/PageHeader';
import { ApiError } from '@/lib/api-error';
import { formatDateTime } from '@/lib/dates';
import { formatCount } from '@/lib/money';
import { PERMISSION_KEYS, useCan } from '@/lib/permissions';
import { usePermissionCatalog, useRole } from './role-api';
import { allowsRole, employeesText, groupByModule, type Permission, type Role } from './role-model';
import type { RoleDialogActions } from './RolesPage';
import { ProtectedBadge } from './ProtectedBadge';

const BACK = { to: '/roles', label: 'Roles' };
const DELETE_REASON_ID = 'role-delete-reason';

export interface RoleDetailsProps {
  /** `null` for an address whose identifier is malformed. */
  roleId: string | null;
  actions: RoleDialogActions;
}

/** ROL-02 at /roles?role=:id. */
export function RoleDetails({ roleId, actions }: RoleDetailsProps) {
  return roleId === null ? <NotFound /> : <LoadedRole roleId={roleId} actions={actions} />;
}

function NotFound() {
  return (
    <>
      <PageHeader title="Role" back={BACK} />
      <Card>
        <EmptyState
          icon={SearchX}
          announce
          title="Role not found"
          description="It may have been deleted."
          actions={
            <Button asChild variant="primary">
              <Link to="/roles">Back to roles</Link>
            </Button>
          }
        />
      </Card>
    </>
  );
}

function LoadedRole({ roleId, actions }: { roleId: string; actions: RoleDialogActions }) {
  const role = useRole(roleId);
  const catalog = usePermissionCatalog();

  if (role.isError && role.error instanceof ApiError && role.error.code === 'ROLE_NOT_FOUND') {
    return <NotFound />;
  }
  const failed = role.isError ? role.error : catalog.isError ? catalog.error : null;
  if (failed) {
    return (
      <>
        <PageHeader title="Role" back={BACK} />
        <Card>
          <ErrorState
            title="The role could not be loaded"
            requestId={failed instanceof ApiError ? failed.requestId : undefined}
            retrying={role.isFetching || catalog.isFetching}
            onRetry={() => {
              if (role.isError) void role.refetch();
              if (catalog.isError) void catalog.refetch();
            }}
          />
        </Card>
      </>
    );
  }
  if (!role.data || !catalog.data) {
    return (
      <>
        <PageHeader title="Role" back={BACK} />
        <LoadingSkeleton shape="details" count={6} />
      </>
    );
  }
  return <RoleView role={role.data} catalog={catalog.data} actions={actions} />;
}

function RoleView({
  role,
  catalog,
  actions,
}: {
  role: Role;
  catalog: readonly Permission[];
  actions: RoleDialogActions;
}) {
  const can = useCan();
  const assigned = role.assignedEmployeeCount;
  const canEdit = allowsRole(role, 'update');
  const canDelete = allowsRole(role, 'delete');
  // The server leaves out `delete` for an assigned role; the button stays, with the reason.
  // Only for a role within the actor's authority (`update` allowed): otherwise the role is
  // read-only for this actor, whatever its assignments.
  const deleteUnavailable =
    !canDelete && canEdit && can('roles.delete') && !role.isSystemRole && assigned > 0;

  const notice = role.isSystemRole ? (
    <Alert title="Protected role">
      <p>It always holds every permission and cannot be renamed, changed, or deleted.</p>
    </Alert>
  ) : deleteUnavailable ? (
    <div id={DELETE_REASON_ID}>
      <Alert title="Delete is unavailable">
        <p>
          {employeesText(assigned)} {assigned === 1 ? 'holds' : 'hold'} this role. Assign another
          role first.
        </p>
      </Alert>
    </div>
  ) : !canEdit && !canDelete ? (
    // From the server's `allowedActions` only: the reason may be the actor's permissions or
    // this role's, so none is guessed.
    <Alert title="View only">
      <p>
        No changes to this role are available to your account. What you can change depends on your
        permissions and on the permissions this role holds.
      </p>
    </Alert>
  ) : null;

  return (
    <>
      <PageHeader
        title={role.name}
        back={BACK}
        badges={role.isSystemRole ? <ProtectedBadge /> : null}
        subtitle={role.description || undefined}
        actions={
          canEdit || canDelete || deleteUnavailable ? (
            <>
              {canDelete || deleteUnavailable ? (
                <Button
                  disabled={deleteUnavailable}
                  aria-describedby={deleteUnavailable ? DELETE_REASON_ID : undefined}
                  onClick={() => {
                    actions.remove(role);
                  }}
                >
                  <Trash2 aria-hidden="true" />
                  Delete role
                </Button>
              ) : null}
              {canEdit ? (
                <Button
                  variant="primary"
                  onClick={() => {
                    actions.edit(role);
                  }}
                >
                  <Pencil aria-hidden="true" />
                  Edit role
                </Button>
              ) : null}
            </>
          ) : null
        }
      />
      {notice}
      <Card title="Summary">
        <DescriptionList
          items={[
            { label: 'Assigned employees', value: formatCount(assigned) },
            {
              label: 'Permissions',
              value: `${String(role.permissionKeys.length)} of ${String(PERMISSION_KEYS.length)}`,
            },
            { label: 'Created', value: formatDateTime(role.createdAt) },
            { label: 'Last updated', value: formatDateTime(role.updatedAt) },
          ]}
        />
        {assigned > 0 && can('employees.view') ? (
          <p>
            <TextLink to={`/employees?roleId=${encodeURIComponent(role.id)}`}>
              View assigned employees
            </TextLink>
          </p>
        ) : null}
      </Card>
      <Card title="Permissions" caption="Granted permissions, grouped by module.">
        <div className="grid gap-6 md:grid-cols-2 xl:grid-cols-3">
          {groupByModule(catalog).map(({ module, permissions }) => {
            const held = permissions.filter((permission) =>
              role.permissionKeys.some((key) => key === permission.key),
            );
            return (
              <section key={module} className="min-w-0 space-y-2">
                <h3 className="flex flex-wrap items-center gap-2">
                  <span>{module}</span>
                  <Badge>
                    {held.length} of {permissions.length}
                  </Badge>
                </h3>
                {held.length > 0 ? (
                  <ul className="space-y-2">
                    {held.map((permission) => (
                      <li key={permission.key} className="flex flex-col">
                        <span>{permission.name}</span>
                        <span className="text-xs text-fg-muted">{permission.description}</span>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-fg-muted">No permissions in this module.</p>
                )}
              </section>
            );
          })}
        </div>
      </Card>
    </>
  );
}

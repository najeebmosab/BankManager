import { Plus } from 'lucide-react';
import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { useQueryClient } from '@tanstack/react-query';
import { Button } from '@/components/ui/button';
import { LinkTabs } from '@/components/ui/tabs';
import { refreshAdministration } from '@/features/employees/employee-api';
import { OBJECT_ID_PATTERN } from '@/features/employees/employee-model';
import { useCan } from '@/lib/permissions';
import { DeleteRoleDialog } from './DeleteRoleDialog';
import { PermissionMatrix } from './PermissionMatrix';
import { RoleDetails } from './RoleDetails';
import { RoleFormDialog } from './RoleFormDialog';
import { RoleList } from './RoleList';
import type { Role } from './role-model';

type OpenDialog =
  { kind: 'create' } | { kind: 'edit'; role: Role } | { kind: 'delete'; role: Role };

export interface RoleDialogActions {
  edit: (role: Role) => void;
  remove: (role: Role) => void;
}

/** ROL-01 at /roles, ROL-02 at /roles?role=:id, ROL-03 at /roles?view=matrix. */
export function RolesPage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const can = useCan();
  const [dialog, setDialog] = useState<OpenDialog | null>(null);
  const roleParam = params.get('role');
  const matrix = params.get('view') === 'matrix';

  const actions: RoleDialogActions = {
    edit: (role) => {
      setDialog({ kind: 'edit', role });
    },
    remove: (role) => {
      setDialog({ kind: 'delete', role });
    },
  };
  const closeDialog = (open: boolean) => {
    if (!open) setDialog(null);
  };
  const verify = () => {
    setDialog(null);
    void refreshAdministration(queryClient);
  };

  const createButton = can('roles.create') ? (
    <Button
      variant="primary"
      onClick={() => {
        setDialog({ kind: 'create' });
      }}
    >
      <Plus aria-hidden="true" />
      Create role
    </Button>
  ) : null;

  const tabs = (
    <LinkTabs
      label="Role views"
      items={[
        { to: '/roles', label: 'Roles', current: !matrix },
        { to: '/roles?view=matrix', label: 'Permission matrix', current: matrix },
      ]}
    />
  );

  const content =
    roleParam !== null ? (
      <RoleDetails
        key={roleParam}
        // A malformed identifier is shown as not found, without a request.
        roleId={OBJECT_ID_PATTERN.test(roleParam) ? roleParam : null}
        actions={actions}
      />
    ) : matrix ? (
      <PermissionMatrix tabs={tabs} createButton={createButton} />
    ) : (
      <RoleList tabs={tabs} createButton={createButton} actions={actions} />
    );

  return (
    <>
      {content}
      {dialog?.kind === 'create' ? (
        <RoleFormDialog onOpenChange={closeDialog} onVerify={verify} />
      ) : null}
      {dialog?.kind === 'edit' ? (
        <RoleFormDialog role={dialog.role} onOpenChange={closeDialog} onVerify={verify} />
      ) : null}
      {dialog?.kind === 'delete' ? (
        <DeleteRoleDialog
          role={dialog.role}
          onOpenChange={closeDialog}
          onVerify={verify}
          onDeleted={() => {
            // The details of a deleted role no longer exist.
            if (roleParam !== null) void navigate('/roles', { replace: true });
          }}
        />
      ) : null}
    </>
  );
}

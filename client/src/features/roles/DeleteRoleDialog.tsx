import { adminFailureOf } from '@/features/employees/admin/admin-failure';
import { AdminConfirmDialog } from '@/features/employees/admin/AdminConfirmDialog';
import { useToast } from '@/hooks/use-toast';
import { useRoleChange } from './role-api';
import { employeesText, type Role } from './role-model';
import { ProtectedBadge } from './ProtectedBadge';

export interface DeleteRoleDialogProps {
  role: Role;
  onOpenChange: (open: boolean) => void;
  onVerify: () => void;
  onDeleted: () => void;
}

/** ROL-D3: an unassigned, unprotected role. Opening it changes nothing. */
export function DeleteRoleDialog({
  role,
  onOpenChange,
  onVerify,
  onDeleted,
}: DeleteRoleDialogProps) {
  const change = useRoleChange();
  const { toast } = useToast();
  const permissions = role.permissionKeys.length;

  return (
    <AdminConfirmDialog
      onOpenChange={onOpenChange}
      title="Delete role?"
      description="A deleted role cannot be restored."
      subject={{
        title: role.name,
        meta: `${String(permissions)} ${permissions === 1 ? 'permission' : 'permissions'} · ${employeesText(role.assignedEmployeeCount)}`,
        status: role.isSystemRole ? <ProtectedBadge /> : undefined,
      }}
      confirmLabel="Delete role"
      destructive
      progressText="Deleting…"
      onConfirm={async () => {
        try {
          await change.mutateAsync({ kind: 'delete', id: role.id });
          return undefined;
        } catch (error) {
          return adminFailureOf(error);
        }
      }}
      onSuccess={() => {
        toast({ message: 'Role deleted' });
        onDeleted();
      }}
      onReload={onVerify}
    />
  );
}

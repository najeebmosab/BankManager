import { RefreshCw } from 'lucide-react';
import { useMemo } from 'react';
import { SubjectSummary } from '@/components/data-display/SubjectSummary';
import { SelectField } from '@/components/forms/SelectField';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { useToast } from '@/hooks/use-toast';
import { adminFailureOf } from './admin/admin-failure';
import { AdminFormDialog } from './admin/AdminFormDialog';
import { useAssignableRoles, useEmployeeChange } from './employee-api';
import { type AssignRoleInput, assignRoleSchema } from './employee-form-schemas';
import type { Employee } from './employee-model';
import { employeeSubject } from './employee-subject';

export interface AssignRoleDialogProps {
  employee: Employee;
  onOpenChange: (open: boolean) => void;
  onVerify: () => void;
}

/** EMP-D3: replaces the one role of another employee. */
export function AssignRoleDialog({ employee, onOpenChange, onVerify }: AssignRoleDialogProps) {
  const roles = useAssignableRoles();
  const change = useEmployeeChange();
  const { toast } = useToast();
  const schema = useMemo(() => assignRoleSchema(employee.role.id), [employee.role.id]);
  const options = (roles.data ?? [])
    .filter((role) => role.id !== employee.role.id)
    .map((role) => ({ value: role.id, label: role.name }));
  const rolesMissing = roles.data === undefined || options.length === 0;

  return (
    <AdminFormDialog
      onOpenChange={onOpenChange}
      title="Assign role"
      size="sm"
      schema={schema}
      defaultValues={{ roleId: '' }}
      submitLabel="Assign role"
      progressText="Assigning role…"
      submitDisabled={rolesMissing}
      lead={<SubjectSummary {...employeeSubject(employee)} />}
      onSubmit={async ({ roleId }) => {
        try {
          await change.mutateAsync({ kind: 'role', id: employee.id, roleId });
          return undefined;
        } catch (error) {
          return adminFailureOf(error);
        }
      }}
      onSuccess={() => {
        toast({ message: 'Role assigned' });
      }}
      onReload={(blocked) => {
        if (blocked) onVerify();
        else void roles.refetch();
      }}
    >
      {({ blocked }) =>
        // Blocking refusals replace the form and leave only Close.
        blocked ? null : (
          <>
            {roles.isError ? (
              <Alert
                tone="danger"
                live
                title="Roles could not be loaded"
                actions={
                  <Button
                    size="sm"
                    loading={roles.isFetching}
                    loadingText="Trying again…"
                    onClick={() => void roles.refetch()}
                  >
                    <RefreshCw aria-hidden="true" />
                    Try again
                  </Button>
                }
              />
            ) : null}
            <SelectField<AssignRoleInput>
              name="roleId"
              label="New role"
              options={options}
              disabled={rolesMissing}
              placeholder={
                roles.isPending
                  ? 'Loading roles…'
                  : roles.data !== undefined && options.length === 0
                    ? 'No other role can be assigned'
                    : 'Choose a role'
              }
              hint={`Current role: ${employee.role.name}. Only roles you are allowed to assign are listed. An employee has exactly one role.`}
            />
            <Alert>
              <p>
                The new permissions apply from the employee’s next request. They are not signed out.
              </p>
            </Alert>
          </>
        )
      }
    </AdminFormDialog>
  );
}

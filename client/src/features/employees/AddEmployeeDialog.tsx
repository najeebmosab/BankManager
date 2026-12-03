import { RefreshCw } from 'lucide-react';
import { useRef } from 'react';
import { FormGrid } from '@/components/forms/FormGrid';
import { SelectField } from '@/components/forms/SelectField';
import { TextField } from '@/components/forms/TextField';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { useToast } from '@/hooks/use-toast';
import { adminFailureOf } from './admin/admin-failure';
import { AdminFormDialog } from './admin/AdminFormDialog';
import { useAssignableRoles, useEmployeeChange } from './employee-api';
import { type AddEmployeeInput, addEmployeeSchema, PHONE_HINT } from './employee-form-schemas';
import type { Employee } from './employee-model';

export interface AddEmployeeDialogProps {
  onOpenChange: (open: boolean) => void;
  /** After 201: show the activation status (EMP-02). */
  onCreated: (employee: Employee) => void;
  /** "Reload and verify" when the outcome is not known. */
  onVerify: () => void;
}

const EMPTY: AddEmployeeInput = { firstName: '', lastName: '', email: '', phone: '', roleId: '' };

/** EMP-D1. Needs `employees.create` and `employees.assignRole`; the server decides. */
export function AddEmployeeDialog({ onOpenChange, onCreated, onVerify }: AddEmployeeDialogProps) {
  const roles = useAssignableRoles();
  const change = useEmployeeChange();
  const { toast } = useToast();
  const created = useRef<Employee | null>(null);
  const options = (roles.data ?? []).map((role) => ({ value: role.id, label: role.name }));
  const rolesMissing = roles.data === undefined || options.length === 0;

  return (
    <AdminFormDialog
      onOpenChange={onOpenChange}
      title="Add employee"
      description="All fields are required."
      schema={addEmployeeSchema}
      defaultValues={EMPTY}
      submitLabel="Add employee"
      progressText="Adding employee…"
      submitDisabled={rolesMissing}
      onSubmit={async (values) => {
        try {
          created.current = await change.mutateAsync({ kind: 'create', body: values });
          return undefined;
        } catch (error) {
          return adminFailureOf(error, {
            overrides: {
              // Not blocking here: another role can be chosen.
              PRIVILEGE_ESCALATION_DENIED: {
                title: 'You cannot assign this role',
                message:
                  'It holds permissions that your role does not, or it is protected. Choose another role.',
                blocking: false,
              },
            },
          });
        }
      }}
      onSuccess={() => {
        toast({ message: 'Employee added. Activation is pending.' });
        if (created.current) onCreated(created.current);
      }}
      onReload={(blocked) => {
        if (blocked) onVerify();
        else void roles.refetch();
      }}
    >
      {({ blocked }) =>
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
              >
                <p>An employee cannot be added without a role.</p>
              </Alert>
            ) : null}
            <FormGrid>
              <TextField<AddEmployeeInput> name="firstName" label="First name" maxLength={50} />
              <TextField<AddEmployeeInput> name="lastName" label="Last name" maxLength={50} />
              <TextField<AddEmployeeInput>
                name="email"
                label="Sign-in email"
                type="email"
                maxLength={254}
                spellCheck={false}
                hint="Used to sign in and recover the password. It cannot be changed later."
              />
              <TextField<AddEmployeeInput>
                name="phone"
                label="Phone"
                type="tel"
                hint={PHONE_HINT}
              />
              <SelectField<AddEmployeeInput>
                name="roleId"
                label="Role"
                options={options}
                disabled={rolesMissing}
                placeholder={
                  roles.isPending
                    ? 'Loading roles…'
                    : roles.data?.length === 0
                      ? 'No role can be assigned'
                      : 'Choose a role'
                }
                hint="Only roles you are allowed to assign are listed."
              />
            </FormGrid>
            <Alert>
              <p>
                An activation link is issued to the sign-in email, and the employee sets their own
                password. You do not create or see a password.
              </p>
            </Alert>
          </>
        )
      }
    </AdminFormDialog>
  );
}

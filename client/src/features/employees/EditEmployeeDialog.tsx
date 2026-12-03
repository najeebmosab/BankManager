import { SubjectSummary } from '@/components/data-display/SubjectSummary';
import { FormGrid } from '@/components/forms/FormGrid';
import { TextField } from '@/components/forms/TextField';
import { Field } from '@/components/forms/Field';
import { Input } from '@/components/ui/input';
import { useToast } from '@/hooks/use-toast';
import { adminFailureOf } from './admin/admin-failure';
import { AdminFormDialog } from './admin/AdminFormDialog';
import { useEmployeeChange } from './employee-api';
import {
  changedFields,
  type EditEmployeeInput,
  editEmployeeSchema,
  PHONE_HINT,
} from './employee-form-schemas';
import type { Employee } from './employee-model';
import { employeeSubject } from './employee-subject';

export interface EditEmployeeDialogProps {
  employee: Employee;
  onOpenChange: (open: boolean) => void;
  onVerify: () => void;
}

/** EMP-D2: name and phone only. The email is shown read-only and never sent (OI-27). */
export function EditEmployeeDialog({ employee, onOpenChange, onVerify }: EditEmployeeDialogProps) {
  const change = useEmployeeChange();
  const { toast } = useToast();
  const before = {
    firstName: employee.firstName,
    lastName: employee.lastName,
    phone: employee.phone,
  };

  return (
    <AdminFormDialog
      onOpenChange={onOpenChange}
      title="Edit employee"
      schema={editEmployeeSchema}
      defaultValues={before}
      submitLabel="Save changes"
      progressText="Saving…"
      lead={<SubjectSummary {...employeeSubject(employee)} />}
      onSubmit={async (values) => {
        const body = changedFields(before, values);
        if (Object.keys(body).length === 0) {
          return {
            failure: { message: 'Nothing has changed. Change a field, or cancel.' },
            blocking: false,
            reload: false,
          };
        }
        try {
          await change.mutateAsync({ kind: 'update', id: employee.id, body });
          return undefined;
        } catch (error) {
          return adminFailureOf(error);
        }
      }}
      onSuccess={() => {
        toast({ message: 'Employee updated' });
      }}
      onReload={onVerify}
    >
      {({ blocked }) => (
        <FormGrid>
          <TextField<EditEmployeeInput>
            name="firstName"
            label="First name"
            maxLength={50}
            readOnly={blocked}
          />
          <TextField<EditEmployeeInput>
            name="lastName"
            label="Last name"
            maxLength={50}
            readOnly={blocked}
          />
          <TextField<EditEmployeeInput>
            name="phone"
            label="Phone"
            type="tel"
            hint={PHONE_HINT}
            readOnly={blocked}
          />
          {/* Not a form field: nothing reads it, so it can never be sent. */}
          <Field label="Sign-in email" hint="The sign-in email cannot be changed.">
            {(attributes) => <Input {...attributes} type="email" value={employee.email} readOnly />}
          </Field>
        </FormGrid>
      )}
    </AdminFormDialog>
  );
}

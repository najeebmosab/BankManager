import { Alert } from '@/components/ui/alert';
import { useToast } from '@/hooks/use-toast';
import { adminFailureOf } from './admin/admin-failure';
import { AdminConfirmDialog } from './admin/AdminConfirmDialog';
import { useEmployeeChange } from './employee-api';
import type { Employee } from './employee-model';
import { employeeSubject } from './employee-subject';

export interface EmployeeStatusDialogProps {
  employee: Employee;
  onOpenChange: (open: boolean) => void;
  onVerify: () => void;
}

/** EMP-D4 for an active employee, EMP-D5 for an inactive one. Opening it changes nothing. */
export function EmployeeStatusDialog({
  employee,
  onOpenChange,
  onVerify,
}: EmployeeStatusDialogProps) {
  const change = useEmployeeChange();
  const { toast } = useToast();
  const deactivate = employee.status === 'active';
  const status = deactivate ? 'inactive' : 'active';

  return (
    <AdminConfirmDialog
      onOpenChange={onOpenChange}
      title={deactivate ? 'Deactivate employee?' : 'Activate employee?'}
      description={
        deactivate
          ? 'The employee will no longer be able to sign in.'
          : 'The employee status becomes active.'
      }
      subject={employeeSubject(employee)}
      confirmLabel={deactivate ? 'Deactivate' : 'Activate'}
      destructive={deactivate}
      progressText={deactivate ? 'Deactivating…' : 'Activating…'}
      onConfirm={async () => {
        try {
          await change.mutateAsync({ kind: 'status', id: employee.id, status });
          return undefined;
        } catch (error) {
          return adminFailureOf(error);
        }
      }}
      onSuccess={() => {
        toast({ message: deactivate ? 'Employee deactivated' : 'Employee activated' });
      }}
      onReload={onVerify}
    >
      {deactivate ? (
        <ul className="list-disc space-y-2 pl-5">
          <li>All of their sessions end immediately.</li>
          <li>Pending activation or password links stop working.</li>
          <li>The record and its history are kept. The employee can be activated again.</li>
        </ul>
      ) : employee.activationPending ? (
        <Alert tone="warning" title="This employee never set a password">
          <p>
            Activating does not send a link. The employee requests one with “Forgot password” and
            sets a password before signing in.
          </p>
        </Alert>
      ) : (
        <p>No earlier session is restored. The employee signs in again.</p>
      )}
    </AdminConfirmDialog>
  );
}

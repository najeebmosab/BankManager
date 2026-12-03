import { StatusBadge } from '@/components/ui/status-badge';
import type { Employee } from './employee-model';

/** Status, and "Awaiting activation" while no password was set (EMP-01). */
export function EmployeeStatusBadges({
  employee,
}: {
  employee: Pick<Employee, 'status' | 'activationPending'>;
}) {
  return (
    <span className="inline-flex flex-wrap gap-1">
      <StatusBadge kind="employee" status={employee.status} />
      {employee.activationPending ? <StatusBadge kind="employee" status="pending" /> : null}
    </span>
  );
}

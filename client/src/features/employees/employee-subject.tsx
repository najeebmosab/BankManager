import type { SubjectSummaryProps } from '@/components/data-display/SubjectSummary';
import { type Employee, fullName } from './employee-model';
import { EmployeeStatusBadges } from './EmployeeStatusBadges';

/** Who a dialog is about: name, then number and role, then status. */
export function employeeSubject(employee: Employee): SubjectSummaryProps {
  return {
    title: fullName(employee),
    meta: `${employee.employeeNumber} · ${employee.role.name}`,
    status: <EmployeeStatusBadges employee={employee} />,
  };
}

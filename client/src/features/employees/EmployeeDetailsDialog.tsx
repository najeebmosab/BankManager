import { Pencil, SearchX, ShieldCheck, UserCheck, UserX } from 'lucide-react';
import { Link, useLocation } from 'react-router';
import { DescriptionList } from '@/components/data-display/DescriptionList';
import { SubjectSummary } from '@/components/data-display/SubjectSummary';
import { EmptyState } from '@/components/feedback/EmptyState';
import { ErrorState } from '@/components/feedback/ErrorState';
import { LoadingSkeleton } from '@/components/feedback/LoadingSkeleton';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader } from '@/components/ui/dialog';
import { DialogBody, DialogFooter } from '@/components/ui/dialog-layout';
import { TextLink } from '@/components/ui/link';
import { PROFILE_PATH } from '@/layouts/navigation';
import { ApiError } from '@/lib/api-error';
import { formatDateTime } from '@/lib/dates';
import { useEmployee } from './employee-api';
import { allows, type Employee } from './employee-model';
import { employeeSubject } from './employee-subject';
import { type EmployeeDialogKind, activationState } from './employee-view-state';

export interface EmployeeDetailsDialogProps {
  employeeId: string;
  /** The list row, shown until the record arrives. */
  initial?: Employee | undefined;
  selfId: string;
  onOpenChange: (open: boolean) => void;
  /** Replaces this dialog with the chosen one. */
  onAction: (kind: Exclude<EmployeeDialogKind, 'details'>, employee: Employee) => void;
}

/** EMP-D0: one employee and the actions the server allows on them. */
export function EmployeeDetailsDialog({
  employeeId,
  initial,
  selfId,
  onOpenChange,
  onAction,
}: EmployeeDetailsDialogProps) {
  const query = useEmployee(employeeId, initial);
  const { search } = useLocation();
  const employee = query.data;
  const close = () => {
    onOpenChange(false);
  };

  const body = () => {
    if (employee)
      return <Details employee={employee} self={employee.id === selfId} search={search} />;
    if (query.isError) {
      const { error } = query;
      if (error instanceof ApiError && error.code === 'EMPLOYEE_NOT_FOUND') {
        return (
          <EmptyState
            icon={SearchX}
            headingLevel={3}
            announce
            title="Employee not found"
            description="The record does not exist. Return to the list and choose again."
          />
        );
      }
      return (
        <ErrorState
          headingLevel={3}
          title="The employee could not be loaded"
          requestId={error instanceof ApiError ? error.requestId : undefined}
          retrying={query.isFetching}
          onRetry={() => void query.refetch()}
        />
      );
    }
    return <LoadingSkeleton shape="details" count={6} />;
  };

  const self = employee?.id === selfId;
  const can = (action: 'update' | 'assignRole' | 'changeStatus') =>
    employee !== undefined &&
    allows(employee, action) &&
    // The own record never offers role or status actions (BR-EMP-04).
    (action === 'update' || !self);

  return (
    <Dialog
      open
      onOpenChange={(next) => {
        if (!next) close();
      }}
    >
      <DialogContent size="md" aria-describedby={undefined}>
        <DialogHeader title="Employee details" />
        <DialogBody>{body()}</DialogBody>
        <DialogFooter>
          <Button onClick={close}>Close</Button>
          {employee && can('changeStatus') ? (
            <Button
              onClick={() => {
                onAction('status', employee);
              }}
            >
              {employee.status === 'active' ? (
                <>
                  <UserX aria-hidden="true" />
                  Deactivate
                </>
              ) : (
                <>
                  <UserCheck aria-hidden="true" />
                  Activate
                </>
              )}
            </Button>
          ) : null}
          {employee && can('assignRole') ? (
            <Button
              onClick={() => {
                onAction('role', employee);
              }}
            >
              <ShieldCheck aria-hidden="true" />
              Change role
            </Button>
          ) : null}
          {employee && can('update') ? (
            <Button
              variant="primary"
              onClick={() => {
                onAction('edit', employee);
              }}
            >
              <Pencil aria-hidden="true" />
              Edit
            </Button>
          ) : null}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function Details({
  employee,
  self,
  search,
}: {
  employee: Employee;
  self: boolean;
  search: string;
}) {
  // Only the server's `allowedActions` decide this; the client does not guess the reason,
  // which may be the actor's permissions or the employee's role.
  const readOnly = employee.allowedActions.length === 0;

  return (
    <>
      <SubjectSummary {...employeeSubject(employee)} />
      {self ? (
        <Alert
          title="This is your account"
          actions={
            <Button asChild size="sm">
              <Link to={PROFILE_PATH}>Open My profile</Link>
            </Button>
          }
        >
          <p>
            Your own role and status cannot be changed here. Your name and phone can also be edited
            in My profile.
          </p>
        </Alert>
      ) : readOnly ? (
        <Alert title="View only">
          <p>
            No changes to this employee are available to your account. What you can change depends
            on your permissions and on the employee's role.
          </p>
        </Alert>
      ) : null}
      <DescriptionList
        items={[
          { label: 'First name', value: employee.firstName },
          { label: 'Last name', value: employee.lastName },
          { label: 'Sign-in email', value: employee.email },
          { label: 'Phone', value: employee.phone },
          { label: 'Role', value: employee.role.name },
          {
            label: 'Last sign-in',
            value: employee.lastLoginAt ? formatDateTime(employee.lastLoginAt) : 'Never',
          },
          { label: 'Created', value: formatDateTime(employee.createdAt) },
          { label: 'Last updated', value: formatDateTime(employee.updatedAt) },
        ]}
      />
      {employee.activationPending ? (
        <p>
          <TextLink to={{ search }} state={activationState(employee.id)}>
            View activation status
          </TextLink>
        </p>
      ) : null}
    </>
  );
}

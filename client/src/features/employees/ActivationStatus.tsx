import { Check, SearchX } from 'lucide-react';
import { Link } from 'react-router';
import { DescriptionList } from '@/components/data-display/DescriptionList';
import { SubjectSummary } from '@/components/data-display/SubjectSummary';
import { EmptyState } from '@/components/feedback/EmptyState';
import { ErrorState } from '@/components/feedback/ErrorState';
import { LoadingSkeleton } from '@/components/feedback/LoadingSkeleton';
import { Alert } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { PageHeader } from '@/layouts/PageHeader';
import { ApiError } from '@/lib/api-error';
import { formatDateTime } from '@/lib/dates';
import { cn } from '@/lib/utils';
import { useEmployee } from './employee-api';
import type { Employee } from './employee-model';
import { employeeSubject } from './employee-subject';
import { detailsState } from './employee-view-state';

const STEPS = ['Employee added', 'Password set by employee', 'Can sign in'] as const;

/** Progress as an ordered list; the current step carries `aria-current`. */
function ActivationSteps({ done }: { done: number }) {
  return (
    <ol aria-label="Activation progress" className="flex flex-wrap gap-x-6 gap-y-3">
      {STEPS.map((step, index) => {
        const complete = index < done;
        const current = index === done;
        return (
          <li
            key={step}
            aria-current={current ? 'step' : undefined}
            className="flex items-center gap-2"
          >
            <span
              aria-hidden="true"
              className={cn(
                'grid size-6 place-items-center rounded-full text-xs font-medium',
                complete
                  ? 'bg-success-soft text-success-text'
                  : current
                    ? 'bg-primary-soft text-primary-soft-text'
                    : 'bg-neutral-soft text-neutral-text',
              )}
            >
              {complete ? <Check className="size-3.5" /> : index + 1}
            </span>
            <span className={current ? 'font-medium' : 'text-fg-secondary'}>
              {step}
              {complete ? <span className="sr-only"> (done)</span> : null}
            </span>
          </li>
        );
      })}
    </ol>
  );
}

function Explanation({ employee }: { employee: Employee }) {
  if (employee.status === 'inactive') {
    return employee.activationPending ? (
      <Alert tone="warning" title="Deactivated before activation">
        <p>
          This employee cannot sign in and pending links no longer work. After reactivation, the
          employee requests a new link with “Forgot password”.
        </p>
      </Alert>
    ) : (
      <Alert tone="warning" title="This employee is inactive">
        <p>The employee cannot sign in until the account is activated again.</p>
      </Alert>
    );
  }
  if (!employee.activationPending) {
    return (
      <Alert tone="success" title="Account activated">
        <p>The employee has set a password and can sign in.</p>
      </Alert>
    );
  }
  return (
    <Alert title="Waiting for the employee to activate the account">
      <p>
        An activation link was issued for the sign-in email. Delivery is not confirmed here. The
        link expires; the employee sets their own password and nobody else sees it.
      </p>
      <p>
        If the link has expired or did not arrive, the employee requests a new one with “Forgot
        password” on the sign-in page.
      </p>
    </Alert>
  );
}

export interface ActivationStatusProps {
  employeeId: string;
  /** The list's address, to return to. */
  search: string;
}

/** EMP-02, shown on /employees after an employee was added. No resend control (OI-02). */
export function ActivationStatus({ employeeId, search }: ActivationStatusProps) {
  const query = useEmployee(employeeId);
  const employee = query.data;
  const back = (
    <Button asChild>
      <Link to={{ search }}>Back to employees</Link>
    </Button>
  );

  const content = () => {
    if (employee) {
      const done = employee.activationPending ? 1 : 3;
      return (
        <>
          <Card>
            <SubjectSummary {...employeeSubject(employee)} />
            <ActivationSteps done={done} />
            <Explanation employee={employee} />
            <DescriptionList
              items={[
                { label: 'Sign-in email', value: employee.email },
                { label: 'Role', value: employee.role.name },
                { label: 'Added', value: formatDateTime(employee.createdAt) },
              ]}
            />
          </Card>
          <div className="flex flex-wrap justify-end gap-2 max-xs:*:grow">
            {back}
            <Button asChild variant="primary">
              <Link to={{ search }} state={detailsState(employee.id)}>
                View employee
              </Link>
            </Button>
          </div>
        </>
      );
    }
    if (query.isError) {
      const { error } = query;
      return (
        <Card>
          {error instanceof ApiError && error.code === 'EMPLOYEE_NOT_FOUND' ? (
            <EmptyState
              icon={SearchX}
              announce
              title="Employee not found"
              description="The record does not exist. Return to the list."
              actions={back}
            />
          ) : (
            <ErrorState
              title="The activation status could not be loaded"
              requestId={error instanceof ApiError ? error.requestId : undefined}
              retrying={query.isFetching}
              onRetry={() => void query.refetch()}
              actions={back}
            />
          )}
        </Card>
      );
    }
    return <LoadingSkeleton shape="details" count={4} />;
  };

  return (
    <div className="mx-auto flex w-full max-w-(--layout-form-max) flex-col gap-6">
      <PageHeader
        title="Activation status"
        back={{ to: `/employees${search}`, label: 'Employees' }}
      />
      {content()}
    </div>
  );
}
